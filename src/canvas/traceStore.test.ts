// @vitest-environment node
// 바꾼 흔적의 저장소: 앱처럼 편집 상태 저장소가 고리에 넘기기 전과 알린 뒤에 부른다. 견주는 규칙은 src/display/trace.test.ts
import { describe, expect, it, vi } from 'vitest'
import { createEditor, edit, editInBatch, endBatch, redo, undo } from '../edit/editor'
import { createEditorStore } from '../edit/editorStore'
import type { EditCommand } from '../edit/commands'
import { createSimLoop } from '../loop/simLoop'
import type { Architecture, SimElement } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { manualFrames, manualTimer, manualVisibility } from '../test/frames'
import { createTraceStore, TRACE_MS } from './traceStore'

const INSERT_CACHE: EditCommand = { type: 'insertElement', connection: 'c3', element: { kind: 'cache' } }
const TO_DB = { width: 8.7, label: { before: '초당 500', after: '→ 150' } }

// "API 서버 + DB"(c3 이 DB 로 가는 길). DB 의 한도는 초당 400 이다
function setup({ perSecond = 500, seconds = 20 } = {}) {
  const { architecture: example } = exampleById('apiDb')
  const loud = (element: SimElement): SimElement =>
    element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond: perSecond } } : element
  const architecture: Architecture = { ...example, elements: example.elements.map(loud) }
  const frames = manualFrames()
  const loop = createSimLoop(architecture, { frames, visibility: manualVisibility() })
  const timer = manualTimer()
  const traces = createTraceStore(loop, timer)
  const editorStore = createEditorStore(createEditor(architecture), (next) => {
    traces.changing()
    loop.setArchitecture(next)
  })
  editorStore.subscribe(() => traces.edited(editorStore.get()))
  loop.start()
  frames.advance(0)
  for (let quarter = 0; quarter < seconds * 4; quarter += 1) frames.advance(250)

  function run(command: EditCommand, apply = edit): string | null {
    const result = apply(editorStore.get(), command)
    if (!result.ok) throw new Error(result.reason)
    editorStore.update(() => result.editor)
    return result.created.elementId
  }
  const idInto = (elementId: string) => editorStore.get().present.connections.find(({ to }) => to === elementId)?.id ?? ''
  return { traces, timer, editorStore, loop, frames, run, idInto }
}

describe('SPEC-015 바꾼 흔적 — 저장소', () => {
  it('AC-19 넘치던 길에 캐시를 끼우면 쌓인 것을 비우는 양이 아니라 그 구성의 양과 견준다: 초당 500 → 150', () => {
    const { traces, run, idInto } = setup()

    run(INSERT_CACHE)

    expect([...traces.get().roads]).toEqual([[idInto('db'), TO_DB]])
    expect(traces.get().gone).toEqual([])
    // 막대는 화면에 있던 자리다: DB 는 한도까지 차 있었고 API 서버는 넘쳐 있었다
    expect([...traces.get().usages.keys()].sort()).toEqual(['api', 'db'])
    expect(traces.get().usages.get('db')).toBeCloseTo(1, 1)
  })

  it('멈춘 동안, 걷기 전에 고쳐도 그 구성으로 흐를 양과 견준다. 잇달아 고치면 바로 앞의 것이 전의 것이다', () => {
    const { traces, run, idInto, editorStore } = setup({ seconds: 0 })

    const cache = run(INSERT_CACHE) ?? ''
    expect(traces.get().roads.get(idInto('db'))).toEqual(TO_DB)

    const element = editorStore.get().present.elements.find(({ id }) => id === cache)
    if (element?.kind !== 'cache') throw new Error('캐시가 없다')
    run({ type: 'setSettings', id: cache, change: { kind: 'cache', settings: { ...element.settings, hitRate: 0.2 } } })
    expect(traces.get().roads.get(idInto('db'))).toEqual({ width: 5.7, label: { before: '초당 150', after: '→ 400' } })
  })

  it('AC-22 흔적은 6초 뒤에 사라지고, 그 전에 또 고치면 새 흔적으로 바뀌어 그때부터 6초다', () => {
    const { traces, timer, run } = setup()
    run(INSERT_CACHE)
    timer.advance(TRACE_MS - 1)
    expect(traces.get().roads.size).toBe(1)

    run({ type: 'removeConnection', id: 'c1' })
    expect(traces.get().gone.map(({ id }) => id)).toEqual(['c1'])
    timer.advance(TRACE_MS - 1)
    expect(traces.get().gone).toHaveLength(1)
    timer.advance(1)

    expect(traces.get()).toEqual({ roads: new Map(), gone: [], usages: new Map() })
    expect(TRACE_MS).toBe(6000)
    expect(timer.pending).toBe(0)
  })

  it('AC-23 되돌리면 되돌리기 전의 값이, 다시 하면 다시 하기 전의 값이 흔적이다', () => {
    const { traces, run, editorStore, idInto } = setup()
    run(INSERT_CACHE)

    editorStore.update(undo)
    expect(traces.get().roads.get('c3')).toEqual({ width: 5.7, label: { before: '초당 150', after: '→ 500' } })
    expect(traces.get().gone).toEqual([])

    editorStore.update(redo)
    expect(traces.get().roads.get(idInto('db'))).toEqual(TO_DB)
  })

  it('끄는 동안(묶음)에는 뜨지 않고, 닫히는 순간 묶음을 열기 전과 견준다', () => {
    const { traces, run, editorStore } = setup({ seconds: 0 })
    const slide = (share: number) => run({ type: 'setConnectionValues', id: 'c3', values: { share, timeout: 3, retries: 0 } }, editInBatch)
    slide(0.8)
    slide(0.2)
    expect(traces.get().roads.size).toBe(0)

    editorStore.update(endBatch)

    expect(traces.get().roads.get('c3')?.label).toEqual({ before: '초당 500', after: '→ 100' })
  })

  it('AC-24 옮기기와 이름 바꾸기는 떠 있는 흔적을 그대로 두고, 트래픽을 바꾸면 견줄 것이 아니게 되어 지워진다', () => {
    const { traces, run, timer } = setup()
    run(INSERT_CACHE)
    const shown = traces.get()
    const heard = vi.fn()
    traces.subscribe(heard)

    run({ type: 'moveElements', ids: ['db'], dx: 40, dy: 0 })
    run({ type: 'rename', id: 'db', name: '디비' })
    expect(traces.get()).toBe(shown)
    expect(heard).not.toHaveBeenCalled()

    run({ type: 'setSettings', id: 'user', change: { kind: 'source', settings: { requestsPerSecond: 50, shape: 'flat', location: 'korea' } } })
    expect(traces.get().roads.size).toBe(0)
    expect(timer.pending).toBe(0)
  })

  it('AC-24 처음부터는 흔적을 남기지 않는다', () => {
    const { traces, loop } = setup()
    loop.reset()
    expect(traces.get().roads.size).toBe(0)
  })
})
