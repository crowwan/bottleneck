// 바꾼 흔적(SPEC-015)의 저장소: 고친 것(되돌리기 한 단계)이 닫히면 고치기 전과 견준 것을 6초 동안 갖는다. React 를 모른다.
// 이름표에 글자가 들어, 떠 있는 동안 언어가 바뀌면 같은 둘을 그 언어로 다시 견준다(SPEC-021). 6초는 처음부터 다시 세지 않는다.
// 문서에도 되돌리기에도 남지 않는 화면의 상태다. 무엇을 남기는지는 src/display/trace.ts
import type { Editor } from '../edit/editor'
import { isTraced, NO_TRACES, snapshotOf, traceBetween, type Snapshot, type Traces } from '../display/trace'
import { runsSame } from '../display/runsSame'
import { getLanguage, withLanguage } from '../language/language'
import type { SimLoop } from '../loop/simLoop'
import type { Timer } from '../timer'

export const TRACE_MS = 6000

export type TraceReader = {
  subscribe(listener: () => void): () => void
  get(): Traces // 바뀔 때까지 같은 객체
}

export type TraceStore = TraceReader & {
  changing(): void // 고친 아키텍처를 고리에 넘기기 바로 전에 부른다
  edited(editor: Editor): void // 편집 상태가 바뀔 때마다 부른다(고리에 넘긴 뒤)
}

export function createTraceStore(loop: SimLoop, timer: Timer): TraceStore {
  let traces = NO_TRACES
  let compared: { readonly from: Snapshot; readonly to: Snapshot } | null = null // 떠 있는 흔적이 견준 둘. 흔적이 없으면 null
  let language = getLanguage() // traces 의 글자의 언어
  let before: Snapshot | null = null // 고치는 중인 것의 처음. 묶음이면 묶음을 연 때의 것
  let hideTimer: number | null = null
  const listeners = new Set<() => void>()

  function show(from: Snapshot, to: Snapshot): void {
    compared = { from, to }
    language = getLanguage()
    put(traceBetween(from, to))
  }

  function hide(): void {
    compared = null
    put(NO_TRACES)
  }

  function put(next: Traces): void {
    if (hideTimer !== null) timer.clear(hideTimer)
    hideTimer = next === NO_TRACES ? null : timer.set(hide, TRACE_MS)
    if (next === traces) return
    traces = next
    for (const listener of listeners) listener()
  }

  return {
    subscribe: withLanguage((listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }),
    get() {
      if (compared !== null && language !== getLanguage()) {
        language = getLanguage()
        traces = traceBetween(compared.from, compared.to)
      }
      return traces
    },
    changing() {
      before ??= snapshotOf(loop)
    },
    edited(editor) {
      if (before === null || editor.batchStart !== null) return
      const from = before
      before = null
      // 계산이 그대로인 것(옮기기 · 이름)은 떠 있는 흔적도 건드리지 않는다
      if (runsSame(from.architecture, editor.present) && from.architecture.duration === editor.present.duration) return
      if (isTraced(from.architecture, editor.present)) show(from, snapshotOf(loop))
      else hide()
    },
  }
}
