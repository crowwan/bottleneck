// 고치는 일의 입구 (SPEC-003). src/edit 는 React·React Flow·브라우저를 모르는 순수 TypeScript 다
//
// 쓰는 법
//   let editor = createEditor(BASELINE_ARCHITECTURE)
//   const result = edit(editor, { type: 'addElement', kind: 'compute', x: 120, y: 40 })
//   if (result.ok) { editor = result.editor; select(result.created.elementId) }   // 실패면 result.reason
//   loop.setArchitecture(editor.present)                                             // 계산에는 present 를 넘긴다
//   editor = undo(editor) / redo(editor);  canUndo(editor) / canRedo(editor)          // 단추를 끄고 켤 때
//   끌기 한 번: 끄는 동안 editInBatch 여러 번(묶음을 열고, 기록에 안 쌓임) → endBatch(한 단계, 값이 그대로면 단계 없음)
//   묶음은 그 손동작의 것이다: 묶음이 열린 채 edit(한 단계 고치기)·undo·redo 가 오면 묶음을 먼저 닫는다
//
// 파일
//   commands.ts  명령의 타입(EditCommand)과 적용(applyCommand), ＋ 판의 종류 목록(connectableKinds)
//   ids.ts       새 id 를 받는 법(한 번 쓴 id 는 다시 쓰지 않는다)
//   values.ts    설정값 하나의 검사와 받는 범위(숫자 칸 알림)
//   editor.ts    되돌리기 기록 + 세는 값을 묶은 편집 상태
import type { Architecture } from '../sim/architecture'
import { DEFAULT_NAME_LANGUAGE, type NameLanguage } from '../sim/names'
import { applyCommand, type CommandResult, type Created, type EditCommand } from './commands'
import { firstUnusedNumber } from './ids'

export const HISTORY_LIMIT = 50 // 기억하는 되돌리기 단계

// 편집 상태. 기록은 아키텍처 값의 목록이다(값이 바뀌지 않는 구조라 통째로 기억한다)
export type Editor = {
  readonly present: Architecture
  readonly past: readonly Architecture[] // 오래된 것부터, HISTORY_LIMIT 개까지
  readonly future: readonly Architecture[] // 다시 하기. 가까운 것부터
  readonly batchStart: Architecture | null // 열린 묶음이 시작된 때의 값. 없으면 null
  readonly nextId: number // 다음에 줄 id 번호(ids.ts). 되돌려도 줄지 않는다
}

export type EditResult =
  | { readonly ok: true; readonly editor: Editor; readonly created: Created }
  | Extract<CommandResult, { readonly ok: false }>

export function createEditor(architecture: Architecture): Editor {
  return { present: architecture, past: [], future: [], batchStart: null, nextId: firstUnusedNumber(architecture) }
}

// 명령을 적용하고 한 단계로 기록한다. 열린 묶음은 먼저 닫는다(화살표 키로 옮기던 블록에서 Delete 를 눌러도 두 단계).
// 받지 않은 명령은 기록을 바꾸지 않고 이유를 돌려준다
export function edit(editor: Editor, command: EditCommand, language: NameLanguage = DEFAULT_NAME_LANGUAGE): EditResult {
  return applyAndRecord(endBatch(editor), command, language)
}

// 묶음 안에서 명령을 적용한다(끄는 동안·화살표 키를 잇달아). 묶음이 없으면 연다. 기록에는 endBatch 에서 한 단계로 쌓인다. 요소를 옮기고 값을 바꾸는 것뿐이라 새 이름이 생기지 않는다
export function editInBatch(editor: Editor, command: EditCommand): EditResult {
  return applyAndRecord(beginBatch(editor), command, DEFAULT_NAME_LANGUAGE)
}

// 받지 않은 명령이면 편집 상태(닫거나 연 묶음 포함)를 바꾸지 않는다
function applyAndRecord(editor: Editor, command: EditCommand, language: NameLanguage): EditResult {
  const result = applyCommand(editor.present, command, editor.nextId, language)
  if (!result.ok) return result
  return { ok: true, editor: record(editor, result.architecture, result.nextId), created: result.created }
}

// 값이 그대로면 단계를 만들지 않는다. 묶음이 열려 있으면 present 만 바꾼다(묶음 끝에 한 단계)
function record(editor: Editor, next: Architecture, nextId: number): Editor {
  if (sameValue(next, editor.present)) return editor
  if (editor.batchStart !== null) return { ...editor, present: next, nextId }
  return { ...editor, present: next, past: remember(editor.past, editor.present), future: [], nextId }
}

function remember(past: readonly Architecture[], architecture: Architecture): readonly Architecture[] {
  return [...past, architecture].slice(-HISTORY_LIMIT)
}

// 묶음 시작. 이미 열려 있으면 그대로
function beginBatch(editor: Editor): Editor {
  return editor.batchStart === null ? { ...editor, batchStart: editor.present } : editor
}

// 묶음 끝. 시작 때와 값이 다르면 한 단계를 쌓고 다시 하기를 지운다
export function endBatch(editor: Editor): Editor {
  const { batchStart } = editor
  if (batchStart === null) return editor
  if (sameValue(editor.present, batchStart)) return { ...editor, batchStart: null }
  return { ...editor, past: remember(editor.past, batchStart), future: [], batchStart: null }
}

// 되돌리기·다시 하기는 열린 묶음을 먼저 닫는다
export function undo(editor: Editor): Editor {
  const closed = endBatch(editor)
  const previous = closed.past.at(-1)
  if (previous === undefined) return closed
  return { ...closed, present: previous, past: closed.past.slice(0, -1), future: [closed.present, ...closed.future] }
}

export function redo(editor: Editor): Editor {
  const closed = endBatch(editor)
  const [next, ...rest] = closed.future
  if (next === undefined) return closed
  return { ...closed, present: next, past: remember(closed.past, closed.present), future: rest }
}

export function canUndo(editor: Editor): boolean {
  return endBatch(editor).past.length > 0
}

export function canRedo(editor: Editor): boolean {
  return endBatch(editor).future.length > 0
}

// 값으로 같은가(객체·배열은 안까지). 아키텍처는 수·글자·불리언·null 로만 된 값이다
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const aEntries = Object.entries(a)
  const bValues = new Map(Object.entries(b))
  return aEntries.length === bValues.size && aEntries.every(([key, value]) => bValues.has(key) && sameValue(value, bValues.get(key)))
}
