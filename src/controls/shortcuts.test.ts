import { describe, expect, it } from 'vitest'
import { KINDS } from '../sim/architecture'
import { shortcutGroups, shortcutOf, usesCommandKey, type KeyPress, type ShortcutContext } from './shortcuts'

const WIDE: ShortcutContext = { mac: true, wide: true, overlay: null, pointerHeld: false, framePicked: null, layer: 'outside' }

function press(code: string, change: Partial<KeyPress> = {}): KeyPress {
  return { code, key: '', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, repeat: false, target: document.body, ...change }
}

// 무슨 일인가(이름만). 받지 않으면 null
function actionOf(code: string, change: Partial<KeyPress> = {}, context: Partial<ShortcutContext> = {}): string | null {
  return shortcutOf(press(code, change), { ...WIDE, ...context })?.type ?? null
}

function field(type: string): HTMLInputElement {
  const element = document.createElement('input')
  element.type = type
  return element
}

const VIEW_KEYS: ReadonlyArray<[string, Partial<KeyPress>, string]> = [
  ['Space', {}, 'toggleRunning'],
  ['KeyR', {}, 'reset'],
  ['BracketRight', {}, 'speedUp'],
  ['BracketLeft', {}, 'speedDown'],
  ['KeyF', {}, 'fitView'],
  ['KeyG', {}, 'toggleGraph'],
  ['KeyI', {}, 'toggleLearn'],
  ['Slash', { shiftKey: true }, 'toggleShortcuts'],
]
const NEW_EDIT_KEYS: ReadonlyArray<[string, Partial<KeyPress>, string]> = [
  ['Digit1', { key: '1' }, 'placeKind'],
  ['Numpad3', { key: '3' }, 'placeKind'],
  ['KeyA', { metaKey: true }, 'selectAll'],
  ['KeyD', { metaKey: true }, 'duplicate'],
]
const NEW_KEYS = [...VIEW_KEYS, ...NEW_EDIT_KEYS]
const EARLIER_KEYS: ReadonlyArray<[string, Partial<KeyPress>, string]> = [
  ['Escape', { key: 'Escape' }, 'unselect'],
  ['Delete', { key: 'Delete' }, 'deleteSelected'],
  ['Backspace', { key: 'Backspace' }, 'deleteSelected'],
  ['KeyZ', { key: 'z', metaKey: true }, 'undo'],
  ['KeyZ', { key: 'Z', metaKey: true, shiftKey: true }, 'redo'],
]

describe('SPEC-009 단축키의 표 — 어떤 키가 무슨 일인가', () => {
  it.each([...NEW_KEYS, ...EARLIER_KEYS])('%s %o 는 %s', (code, change, action) => {
    expect(actionOf(code, change)).toBe(action)
  })

  it('AC-25 자판의 자리로 가린다: 한글 입력 상태의 글자여도 같은 일이다', () => {
    expect(actionOf('KeyR', { key: 'ㄱ' })).toBe('reset')
    expect(actionOf('KeyF', { key: 'ㄹ' })).toBe('fitView')
    expect(actionOf('KeyG', { key: 'ㅎ' })).toBe('toggleGraph')
    // 글자가 r 이어도 다른 자리면 아니다
    expect(actionOf('KeyP', { key: 'r' })).toBeNull()
  })

  it('AC-25 ⌘ · Ctrl · Alt 를 같이 누르면 새 키를 받지 않는다(⌘R 은 새로 고침). Shift 도 "?" 에서만 같이 누른다', () => {
    for (const [code, change] of [...VIEW_KEYS, ['Digit1', { key: '1' }] as const]) {
      for (const modifier of ['metaKey', 'ctrlKey', 'altKey'] as const) {
        expect(actionOf(code, { ...change, [modifier]: true }), `${modifier} + ${code}`).toBeNull()
      }
      expect(actionOf(code, { ...change, shiftKey: !change.shiftKey }), `Shift 를 바꾼 ${code}`).toBeNull()
    }
  })

  it('숫자 1~8 은 놓기 줄의 차례다. 9·0 은 아니고, Num Lock 이 꺼진 숫자 패드는 화살표다', () => {
    const kinds = ['1', '2', '3', '4', '5', '6', '7', '8'].map((key) => shortcutOf(press(`Digit${key}`, { key }), WIDE))
    expect(kinds).toEqual(KINDS.map((kind) => ({ type: 'placeKind', kind })))
    expect(['0', '9'].map((key) => actionOf(`Digit${key}`, { key }))).toEqual([null, null])
    expect(actionOf('Numpad4', { key: 'ArrowLeft' })).toBe('nudge')
    expect(actionOf('Numpad7', { key: 'Home' })).toBeNull()
  })

  it('모두 고르기·복제는 맥에서 ⌘, 그 밖에서 Ctrl 이다', () => {
    for (const code of ['KeyA', 'KeyD']) {
      expect(actionOf(code, { ctrlKey: true }, { mac: true })).toBeNull()
      expect(actionOf(code, { metaKey: true }, { mac: false })).toBeNull()
      expect(actionOf(code, { ctrlKey: true }, { mac: false })).not.toBeNull()
      expect(actionOf(code)).toBeNull()
    }
  })

  it('AC-7 새 키는 누르고 있어도 한 번이다. 되돌리기는 되풀이한다', () => {
    for (const [code, change] of NEW_KEYS) expect(actionOf(code, { ...change, repeat: true }), code).toBe('held')
    expect(actionOf('KeyZ', { key: 'z', metaKey: true, repeat: true })).toBe('undo')
  })
})

describe('SPEC-009 단축키의 표 — 블록 밖에서 누른 화살표', () => {
  const ARROW = { key: 'ArrowRight' }

  it('AC-37 화살표마다 한 칸(20px)이고, 누르고 있으면 되풀이한다. Shift 는 같이 눌러도 되고 ⌘ · Ctrl · Alt 는 안 된다', () => {
    const nudges = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].map((key) => shortcutOf(press(key, { key }), WIDE))
    expect(nudges).toEqual([
      { type: 'nudge', dx: 20, dy: 0 },
      { type: 'nudge', dx: -20, dy: 0 },
      { type: 'nudge', dx: 0, dy: 20 },
      { type: 'nudge', dx: 0, dy: -20 },
    ])
    expect(actionOf('ArrowRight', { ...ARROW, repeat: true })).toBe('nudge')
    expect(actionOf('ArrowRight', { ...ARROW, shiftKey: true })).toBe('nudge')
    for (const modifier of ['metaKey', 'ctrlKey', 'altKey'] as const) expect(actionOf('ArrowRight', { ...ARROW, [modifier]: true })).toBeNull()
  })

  it('AC-37 칸·단추·블록에 포커스가 있거나, 메뉴·창이 떠 있거나, 손동작 중이거나, 좁은 화면이면 받지 않는다', () => {
    const block = document.createElement('div')
    block.tabIndex = 0
    for (const target of [field('text'), field('range'), field('radio'), document.createElement('select'), document.createElement('button'), block]) {
      expect(actionOf('ArrowRight', { ...ARROW, target }), target.outerHTML).toBeNull()
    }
    for (const overlay of ['nameMenu', 'cost', 'traffic', 'whatsNew', 'shortcuts', 'learn'] as const) expect(actionOf('ArrowRight', ARROW, { overlay })).toBeNull()
    expect(actionOf('ArrowRight', ARROW, { pointerHeld: true })).toBeNull()
    expect(actionOf('ArrowRight', ARROW, { wide: false })).toBeNull()
  })
})

describe('SPEC-009 단축키의 표 — 지금 받는가', () => {
  it('AC-26 글자 칸·숫자 칸에 포커스가 있으면 새 키는 모두 칸의 것이다', () => {
    for (const type of ['text', 'number']) {
      for (const [code, change] of NEW_KEYS) expect(actionOf(code, { ...change, target: field(type) }), code).toBeNull()
    }
  })

  it('AC-26 단추·고르는 칸에 포커스가 있으면 Space 는 그것의 것이고 나머지는 앱이 받는다', () => {
    for (const target of [document.createElement('button'), document.createElement('select'), field('radio')]) {
      expect(actionOf('Space', { target })).toBeNull()
      expect(actionOf('KeyR', { target })).toBe('reset')
    }
  })

  it('AC-27 좁은 화면에서는 보기 묶음만 받는다', () => {
    for (const [code, change, action] of VIEW_KEYS) expect(actionOf(code, change, { wide: false })).toBe(action)
    for (const [code, change] of [...NEW_EDIT_KEYS, ...EARLIER_KEYS]) expect(actionOf(code, change, { wide: false }), code).toBeNull()
  })

  it('AC-32 · SPEC-013 "새로운 기능" 창이 떠 있으면 하나도 받지 않고, 이름 메뉴나 비용 내역이 열려 있으면 앞 스펙의 키만 받는다', () => {
    for (const [code, change] of NEW_KEYS) {
      expect(actionOf(code, change, { overlay: 'whatsNew' }), code).toBeNull()
      for (const overlay of ['nameMenu', 'cost', 'traffic'] as const) expect(actionOf(code, change, { overlay }), code).toBeNull()
    }
    for (const [code, change, action] of EARLIER_KEYS) {
      expect(actionOf(code, change, { overlay: 'whatsNew' }), code).toBeNull()
      for (const overlay of ['nameMenu', 'cost', 'traffic'] as const) expect(actionOf(code, change, { overlay })).toBe(action)
    }
  })

  it('단축키 목록이 떠 있으면 "?" 만, 알아보기 창이 떠 있으면 I 만 받는다(같은 키로 닫게)', () => {
    for (const [overlay, action] of [['shortcuts', 'toggleShortcuts'], ['learn', 'toggleLearn']] as const) {
      const received = [...NEW_KEYS, ...EARLIER_KEYS].map(([code, change]) => actionOf(code, change, { overlay }))
      expect(received.filter((received) => received !== null)).toEqual([action])
    }
  })

  it('SPEC-011 AC-22 고르는 칸에 포커스가 있으면 I 는 칸의 것이다(글자로 항목 찾기). 창이 떠 있어도 같다', () => {
    const target = document.createElement('select')
    expect(actionOf('KeyI', { target })).toBeNull()
    expect(actionOf('KeyI', { target }, { overlay: 'learn' })).toBeNull()
    expect(actionOf('KeyI', { target: document.createElement('button') }, { overlay: 'learn' })).toBe('toggleLearn')
  })

  it('포인터를 누른 손동작 중에는 되돌리기와 숫자를 받지 않는다', () => {
    const context = { pointerHeld: true }
    expect(actionOf('KeyZ', { key: 'z', metaKey: true }, context)).toBeNull()
    expect(actionOf('Digit3', { key: '3' }, context)).toBeNull()
    expect(actionOf('Escape', { key: 'Escape' }, context)).toBe('unselect')
    expect(actionOf('Space', {}, context)).toBe('toggleRunning')
  })
})

describe('SPEC-009 단축키의 표 — 목록에 보이는 줄', () => {
  it('AC-28 고치기·보기 묶음에 스펙의 표의 줄이 있고, 같은 이름의 줄이 둘이 아니다', () => {
    const groups = shortcutGroups({ mac: true, wide: true })
    expect(groups.map(({ title, rows }) => [title, rows.map(({ label }) => label)])).toEqual([
      [
        '고치기',
        [
          '이어 놓기(요소 하나를 고른 채)',
          '끼워 넣기(연결을 고른 채)',
          '가운데에 놓기(고른 것이 없을 때)',
          '네모로 고르기',
          '더하고 빼기',
          '모두 고르기',
          '복제',
          '지우기',
          '옮기기',
          '고른 것 풀기 · 클러스터에서 나오기',
          '되돌리기 · 다시 하기',
        ],
      ],
      ['보기', ['멈춤 · 이어 가기', '처음부터', '빠르기 올리기 · 내리기', '전체 보기', '그래프 접기 · 펼치기', '클러스터 안으로 들어가기 · 나오기', '알아보기', '단축키 보기']],
    ])
    for (const { rows } of groups) expect(new Set(rows.map(({ label }) => label)).size).toBe(rows.length)
  })

  it('AC-30 맥은 ⌘, 그 밖은 Ctrl 로 적고, 좁은 화면은 보기 묶음만이다', () => {
    const keysOf = (mac: boolean, label: string) =>
      shortcutGroups({ mac, wide: true })
        .flatMap(({ rows }) => rows)
        .find((row) => row.label === label)?.keys
    expect(keysOf(true, '복제')).toEqual([['⌘', 'D']])
    expect(keysOf(false, '복제')).toEqual([['Ctrl', 'D']])
    expect(keysOf(true, '되돌리기 · 다시 하기')).toEqual([['⌘', 'Z'], ['⇧', '⌘', 'Z']])
    expect(keysOf(false, '되돌리기 · 다시 하기')).toEqual([['Ctrl', 'Z'], ['Ctrl', 'Shift', 'Z']])
    expect(JSON.stringify(shortcutGroups({ mac: false, wide: true }))).not.toMatch(/[⌘⇧]/)
    expect(shortcutGroups({ mac: true, wide: false }).map(({ title }) => title)).toEqual(['보기'])
  })

  it('맥·아이패드는 ⌘, 윈도우·리눅스는 Ctrl 을 쓴다', () => {
    expect(['MacIntel', 'iPad', 'iPhone'].map(usesCommandKey)).toEqual([true, true, true])
    expect(['Win32', 'Linux x86_64', ''].map(usesCommandKey)).toEqual([false, false, false])
  })
})

describe('SPEC-010 캔버스의 틀 — 클러스터를 고른 동안의 키', () => {
  const framePicked = { framePicked: 'cluster' } as const

  it('AC-19 Delete·Backspace·⌘D·화살표·숫자 키를 받지 않는다', () => {
    const keys: ReadonlyArray<[string, Partial<KeyPress>]> = [
      ['Delete', { key: 'Delete' }],
      ['Backspace', { key: 'Backspace' }],
      ['KeyD', { metaKey: true }],
      ['ArrowLeft', { key: 'ArrowLeft' }],
      ['Digit3', { key: '3' }],
      ['Numpad3', { key: '3' }],
    ]
    for (const [code, change] of keys) {
      expect(actionOf(code, change), code).not.toBeNull()
      expect(actionOf(code, change, framePicked), code).toBeNull()
    }
  })

  it('AC-17 Esc·⌘A·되돌리기와 보는 키는 그대로 받는다', () => {
    expect(actionOf('Escape', { key: 'Escape' }, framePicked)).toBe('unselect')
    expect(actionOf('KeyA', { metaKey: true }, framePicked)).toBe('selectAll')
    expect(actionOf('KeyZ', { key: 'z', metaKey: true }, framePicked)).toBe('undo')
    for (const [code, change, action] of VIEW_KEYS) expect(actionOf(code, change, framePicked)).toBe(action)
  })
})

describe('SPEC-017 들어가고 나오기 — 층마다 받는 키', () => {
  const inside = { layer: 'inside' } as const

  it('AC-1 E 는 바깥에서도 안에서도 층을 바꾸고, Esc 는 바깥에서 풀고 안에서 나온다. 한글 입력 상태여도 같다', () => {
    expect(actionOf('KeyE')).toBe('toggleLayer')
    expect(actionOf('KeyE', { key: 'ㄷ' }, inside)).toBe('toggleLayer')
    expect(actionOf('Escape', { key: 'Escape' })).toBe('unselect')
    expect(actionOf('Escape', { key: 'Escape' }, inside)).toBe('leaveCluster')
  })

  it('안에서는 놓기 · 모두 고르기 · 복제 · 지우기 · 옮기기를 받지 않고, 되돌리기와 보는 키는 받는다', () => {
    for (const [code, change] of [...NEW_EDIT_KEYS, ['Delete', { key: 'Delete' }], ['Backspace', { key: 'Backspace' }], ['ArrowLeft', { key: 'ArrowLeft' }]] as const) {
      expect(actionOf(code, change), code).not.toBeNull()
      expect(actionOf(code, change, inside), code).toBeNull()
    }
    expect(actionOf('KeyZ', { key: 'z', metaKey: true }, inside)).toBe('undo')
    expect(actionOf('KeyZ', { key: 'Z', metaKey: true, shiftKey: true }, inside)).toBe('redo')
    for (const [code, change, action] of VIEW_KEYS) expect(actionOf(code, change, inside)).toBe(action)
  })

  it('무엇이든 떠 있으면 층을 바꾸지 않는다. 이름 메뉴 · 비용 내역 · 트래픽 판이 열린 채의 Esc 도 같다', () => {
    for (const overlay of ['nameMenu', 'cost', 'traffic', 'whatsNew', 'shortcuts', 'learn'] as const) {
      expect(actionOf('KeyE', {}, { overlay }), overlay).toBeNull()
      expect(actionOf('KeyE', {}, { ...inside, overlay }), overlay).toBeNull()
      expect(actionOf('Escape', { key: 'Escape' }, { ...inside, overlay }), overlay).toBeNull()
    }
  })

  it('글자 칸과 고르는 칸(글자로 "EKS" 찾기)에서 E 는 칸의 것이다', () => {
    for (const target of [field('text'), field('number'), document.createElement('select')]) expect(actionOf('KeyE', { target })).toBeNull()
  })

  it('좁은 화면에서는 받지 않고 목록에도 없다', () => {
    expect(actionOf('KeyE', {}, { wide: false })).toBeNull()
    const labels = shortcutGroups({ mac: true, wide: false }).flatMap(({ rows }) => rows.map(({ label }) => label))
    expect(labels.filter((label) => label.includes('클러스터'))).toEqual([])
  })
})

describe('SPEC-018 리전을 고르고 고치기 — 리전을 고른 동안의 키', () => {
  const regionPicked = { framePicked: 'region' } as const

  it('Delete·Backspace·⌘D·화살표는 받지 않고, 숫자 키는 그 리전에 놓는 것이라 받는다', () => {
    for (const [code, change] of [['Delete', { key: 'Delete' }], ['Backspace', { key: 'Backspace' }], ['KeyD', { metaKey: true }], ['ArrowLeft', { key: 'ArrowLeft' }]] as const) {
      expect(actionOf(code, change, regionPicked), code).toBeNull()
    }
    expect(actionOf('Digit3', { key: '3' }, regionPicked)).not.toBeNull()
  })
})
