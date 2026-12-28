// 단축키의 표 하나 (SPEC-009 "단축키"). 앱의 document 키 처리기(App)는 shortcutOf 로 "지금 이 키가 무슨 일인가"를 묻고,
// 단축키 목록 창은 shortcutGroups 로 같은 표를 그린다(표와 창이 어긋나지 않게).
// 줄 하나가 이름·키의 글자와 함께 받는 규칙까지 갖는다: 어떤 키인가(match), 포커스가 있는 칸의 것인가(ownedBy), 무엇이 떠 있어도 받는가(during).
// match 가 없는 줄은 여기서 받지 않는다: 누르기·끌기는 캔버스가 받고, 숫자는 한 줄만 갖는다. 블록에 포커스가 있을 때의 화살표는 블록(ElementNode)이 받는다
import { KINDS, type Kind } from '../sim/architecture'
import { nudgeOf, type Nudge } from '../edit/moves'
import { learnWords } from '../language/words/learn'
import { shortcutsWords } from '../language/words/shortcuts'
import { historyKeyOf } from './historyKeys'
import type { ShortcutGroup, ShortcutRow } from './ShortcutList'
import { isTextField, isTypingTarget, takesArrows, takesSpace } from './typingTarget'

export type ShortcutAction =
  | { readonly type: 'placeKind'; readonly kind: Kind } // 숫자 1~7: 고른 요소 뒤에 이어 놓기, 고른 연결에 끼워 넣기(SPEC-015), 고른 것이 없거나 리전을 골랐으면 제 틀의 곁에 놓기
  | ({ readonly type: 'nudge' } & Nudge) // 화살표: 고른 것을 한 칸 옮기기
  | { readonly type: SimpleAction }

type SimpleAction =
  | 'selectAll'
  | 'duplicate'
  | 'deleteSelected'
  | 'unselect'
  | 'undo'
  | 'redo'
  | 'toggleRunning'
  | 'reset'
  | 'speedUp'
  | 'speedDown'
  | 'fitView'
  | 'toggleGraph'
  | 'toggleLayer' // 클러스터 안으로 들어가고 나온다(SPEC-017)
  | 'leaveCluster' // Esc: 안에서만
  | 'toggleLearn' // 알아보기 창을 열고, 떠 있으면 닫는다(SPEC-011)
  | 'toggleShortcuts' // "?": 단축키 목록을 열고, 떠 있으면 닫는다
  | 'held' // 새 키를 누르고 있어 되풀이된 것. 하는 일은 없고 브라우저의 것(Space 의 스크롤)만 막는다

// 위 줄이나 조각의 단추로 펼치는 것(이름 메뉴, 비용 내역, 트래픽 판)과 앱 위에 뜨는 창("새로운 기능", 단축키 목록, 알아보기)
export type OpenedPart = 'nameMenu' | 'cost' | 'traffic'
export type DialogKind = 'whatsNew' | 'shortcuts' | 'learn'

// 지금 있는 곳(SPEC-017): 바깥의 구성도인가 클러스터 안인가
export type Layer = 'outside' | 'inside'

// 앱 위에 떠 있는 것
export type Overlay = OpenedPart | DialogKind

// 고를 수 있는 틀: 클러스터(SPEC-010)와 리전(SPEC-018)
export type PickedFrame = 'cluster' | 'region'

export type ShortcutContext = {
  readonly mac: boolean // ⌘ 를 쓰는 컴퓨터인가. 아니면 Ctrl
  readonly wide: boolean // 고칠 수 있는 넓은 화면인가. 좁으면 보기 묶음만
  readonly overlay: Overlay | null
  readonly pointerHeld: boolean // 포인터를 누른 손동작 중인가
  readonly framePicked: PickedFrame | null // 고른 틀
  readonly layer: Layer
}

export type KeyPress = Pick<KeyboardEvent, 'code' | 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'repeat' | 'target'>

type Rule = {
  match(press: KeyPress, mac: boolean): ShortcutAction | null
  ownedBy(target: EventTarget | null): boolean // 포커스가 여기 있으면 키는 그 칸·단추의 것이다
  during: readonly Overlay[] // 이것이 떠 있어도 받는다
  repeats: boolean // 누르고 있으면 되풀이하는가
  whileHeld: boolean // 포인터를 누른 손동작 중에도 받는가
  onFrame: readonly PickedFrame[] // 어느 틀을 고른 동안에도 받는가. 요소를 복제하고 옮기고 지우는 키는 받지 않는다: 리전도 Delete 로 지워지지 않는다(SPEC-018). 숫자 키는 리전만(그 리전에 놓는다)
  layers: readonly Layer[] // 어디에서 받는가. 안에서는 놓지 않으므로 고치는 키는 바깥의 것이다(SPEC-017)
}

type Shortcut = {
  readonly label: () => string // 목록을 그릴 때의 언어로(SPEC-021)
  readonly keys: (mac: boolean) => ShortcutRow['keys']
  readonly rule?: Rule
  readonly insideRule?: Rule // 클러스터 안에서는 이것이 대신 받는다(SPEC-017)
  readonly wideOnly?: boolean // 보기 묶음 가운데 넓은 화면에만 있는 것
}

const ANY_FRAME: readonly PickedFrame[] = ['cluster', 'region']
const OUTSIDE: readonly Layer[] = ['outside']
const BOTH: readonly Layer[] = ['outside', 'inside']

// 앞 스펙의 키(Esc · Delete · 되돌리기). 이름 메뉴나 비용 내역, 트래픽 판이 열려 있어도 받는다: 그 안에서 누른 Esc · Delete 는 거기서 멈춰 여기까지 오지 않고,
// 되돌리기는 그대로 된다(SPEC-004)
const EARLIER: Pick<Rule, 'during' | 'repeats' | 'whileHeld' | 'onFrame' | 'layers'> = { during: ['nameMenu', 'cost', 'traffic'], repeats: true, whileHeld: true, onFrame: ANY_FRAME, layers: OUTSIDE }

// SPEC-009 의 키: 글자 칸·숫자 칸에서는 칸의 것, 무엇이든 떠 있으면 받지 않고, 누르고 있어도 한 번이다
function newKey(match: Rule['match'], change: Partial<Rule> = {}): Rule {
  return { match, ownedBy: isTextField, during: [], repeats: false, whileHeld: true, onFrame: ANY_FRAME, layers: BOTH, ...change }
}

// 자판의 자리(code)로 가린다: 한글 입력 상태의 "ㄱ"도 R 자리다. 다른 키를 같이 누르면 그 키가 아니다(⌘R 은 브라우저의 새로 고침)
function plain(codes: Readonly<Record<string, SimpleAction>>, shift = false): Rule['match'] {
  return ({ code, metaKey, ctrlKey, altKey, shiftKey }) => {
    if (metaKey || ctrlKey || altKey || shiftKey !== shift || !Object.hasOwn(codes, code)) return null
    return { type: codes[code] }
  }
}

// ⌘ + 자리(맥이 아니면 Ctrl)
function command(at: string, type: SimpleAction): Rule['match'] {
  return ({ code, metaKey, ctrlKey, altKey, shiftKey }, mac) => {
    if (code !== at || altKey || shiftKey || metaKey !== mac || ctrlKey === mac) return null
    return { type }
  }
}

// 숫자 줄과 숫자 패드. 차례는 놓기 줄 그대로(KINDS). 숫자 패드는 Num Lock 이 꺼져 있으면 화살표·Home 이라 받지 않는다
function digit({ code, key, metaKey, ctrlKey, altKey, shiftKey }: KeyPress): ShortcutAction | null {
  if (metaKey || ctrlKey || altKey || shiftKey) return null
  const match = /^(Digit|Numpad)([1-9])$/.exec(code)
  if (match === null || (match[1] === 'Numpad' && key !== match[2])) return null
  const index = Number(match[2]) - 1
  return index < KINDS.length ? { type: 'placeKind', kind: KINDS[index] } : null
}

// Shift 는 같이 눌러도 된다: 네모로 고른 직후에는 아직 누르고 있을 수 있다. ⌘← · Alt← 는 브라우저의 뒤로 가기
function arrow({ key, metaKey, ctrlKey, altKey }: KeyPress): ShortcutAction | null {
  const nudge = metaKey || ctrlKey || altKey ? null : nudgeOf(key)
  return nudge && { type: 'nudge', ...nudge }
}

function keyNamed(names: readonly string[], type: SimpleAction): Rule['match'] {
  return ({ key }) => (names.includes(key) ? { type } : null)
}

function history(press: KeyPress): ShortcutAction | null {
  const type = historyKeyOf(press)
  return type && { type }
}

const commandKey = (mac: boolean): string => (mac ? '⌘' : 'Ctrl')
const DIGITS = `1~${KINDS.length}`

const EDIT: readonly Shortcut[] = [
  // 끄는 중에 놓으면 끌던 것이 두 단계로 갈리고 고른 것이 바뀌어 손동작 중에는 받지 않는다(되돌리기와 같다)
  { label: () => shortcutsWords().connectNext, keys: () => [[DIGITS]], rule: newKey(digit, { whileHeld: false, onFrame: ['region'], layers: OUTSIDE }) },
  { label: () => shortcutsWords().insert, keys: () => [[DIGITS]] },
  { label: () => shortcutsWords().place, keys: () => [[DIGITS]] },
  { label: () => shortcutsWords().selectBox, keys: () => [['Shift', shortcutsWords().drag]] },
  { label: () => shortcutsWords().toggleSelect, keys: () => [['Shift', shortcutsWords().click]] },
  { label: () => shortcutsWords().selectAll, keys: (mac) => [[commandKey(mac), 'A']], rule: newKey(command('KeyA', 'selectAll'), { layers: OUTSIDE }) },
  { label: () => shortcutsWords().duplicate, keys: (mac) => [[commandKey(mac), 'D']], rule: newKey(command('KeyD', 'duplicate'), { onFrame: [], layers: OUTSIDE }) },
  {
    label: () => shortcutsWords().remove,
    keys: () => [['Delete'], ['Backspace']],
    rule: { ...EARLIER, match: keyNamed(['Delete', 'Backspace'], 'deleteSelected'), ownedBy: isTypingTarget, onFrame: [] },
  },
  {
    label: () => shortcutsWords().move,
    keys: () => [['←', '↑', '↓', '→']],
    // 끄는 중에 옮기면 끌던 것과 한 묶음이 되어 손동작 중에는 받지 않는다
    rule: { match: arrow, ownedBy: takesArrows, during: [], repeats: true, whileHeld: false, onFrame: [], layers: OUTSIDE },
  },
  // 설정 패널 칸의 Esc 는 칸에서 멈춰 여기까지 오지 않는다(친 글자만 버린다)
  // 클러스터 안에서는 나온다(SPEC-017). 무엇이든 떠 있으면 그것이 먼저라 받지 않는다
  {
    label: () => shortcutsWords().unselect,
    keys: () => [['Esc']],
    rule: { ...EARLIER, match: keyNamed(['Escape'], 'unselect'), ownedBy: () => false },
    insideRule: newKey(keyNamed(['Escape'], 'leaveCluster'), { ownedBy: () => false }),
  },
  {
    label: () => shortcutsWords().history,
    keys: (mac) => [[commandKey(mac), 'Z'], mac ? ['⇧', '⌘', 'Z'] : ['Ctrl', 'Shift', 'Z']],
    rule: { ...EARLIER, match: history, ownedBy: isTextField, whileHeld: false, layers: BOTH },
  },
]

const VIEW: readonly Shortcut[] = [
  { label: () => shortcutsWords().running, keys: () => [['Space']], rule: newKey(plain({ Space: 'toggleRunning' }), { ownedBy: takesSpace }) },
  { label: () => shortcutsWords().restart, keys: () => [['R']], rule: newKey(plain({ KeyR: 'reset' })) },
  { label: () => shortcutsWords().speed, keys: () => [[']'], ['[']], rule: newKey(plain({ BracketRight: 'speedUp', BracketLeft: 'speedDown' })) },
  { label: () => shortcutsWords().fitView, keys: () => [['F']], rule: newKey(plain({ KeyF: 'fitView' })) },
  { label: () => shortcutsWords().graph, keys: () => [['G']], rule: newKey(plain({ KeyG: 'toggleGraph' })) },
  // 고르는 칸에서는 글자로 항목("EKS")을 찾는 키라 칸의 것이다
  { label: () => shortcutsWords().layer, keys: () => [['E']], rule: newKey(plain({ KeyE: 'toggleLayer' }), { ownedBy: isTypingTarget }), wideOnly: true },
  // 창이 떠 있을 때도 받아 같은 키로 닫는다. 좁은 창의 항목을 고르는 칸에서는 글자로 항목을 찾는 키라 고르는 칸의 것이다
  { label: () => learnWords().title, keys: () => [['I']], rule: newKey(plain({ KeyI: 'toggleLearn' }), { ownedBy: isTypingTarget, during: ['learn'] }) },
  // 단축키 목록이 떠 있을 때도 받아 같은 키로 닫는다
  { label: () => shortcutsWords().shortcuts, keys: () => [['?']], rule: newKey(plain({ Slash: 'toggleShortcuts' }, true), { during: ['shortcuts'] }) },
]

const viewOf = (wide: boolean): readonly Shortcut[] => VIEW.filter(({ wideOnly = false }) => wide || !wideOnly)
const shortcutsOf = (wide: boolean): readonly Shortcut[] => [...(wide ? EDIT : []), ...viewOf(wide)]

// 지금 이 키가 하는 일. 단축키가 아니거나 지금 받지 않는 것이면 null
export function shortcutOf(press: KeyPress, { mac, wide, overlay, pointerHeld, framePicked, layer }: ShortcutContext): ShortcutAction | null {
  for (const { rule: outsideRule, insideRule } of shortcutsOf(wide)) {
    const rule = (layer === 'inside' && insideRule) || outsideRule
    const action = rule?.layers.includes(layer) ? rule.match(press, mac) : null
    if (!rule || !action) continue
    if (rule.ownedBy(press.target) || (overlay !== null && !rule.during.includes(overlay)) || (pointerHeld && !rule.whileHeld) || (framePicked !== null && !rule.onFrame.includes(framePicked))) return null
    return press.repeat && !rule.repeats ? { type: 'held' } : action
  }
  return null
}

// 단축키 목록에 보일 묶음. 좁은 화면은 보기 묶음만
export function shortcutGroups({ mac, wide }: Pick<ShortcutContext, 'mac' | 'wide'>): readonly ShortcutGroup[] {
  const groupOf = (title: string, shortcuts: readonly Shortcut[]): ShortcutGroup => ({
    title,
    rows: shortcuts.map(({ label, keys }) => ({ label: label(), keys: keys(mac) })),
  })
  return [...(wide ? [groupOf(shortcutsWords().edit, EDIT)] : []), groupOf(shortcutsWords().view, viewOf(wide))]
}

// ⌘ 를 쓰는 컴퓨터인가(navigator.platform). 자판을 이은 아이패드·아이폰도 ⌘ 다
export function usesCommandKey(platform: string): boolean {
  return /^(Mac|iPhone|iPad|iPod)/.test(platform)
}
