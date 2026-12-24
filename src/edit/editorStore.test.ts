// @vitest-environment node
// 화면이 편집 상태를 받는 작은 저장소: 고친 아키텍처를 화면에 알리기 전에 계산 쪽에 먼저 넘긴다
import { describe, expect, it } from 'vitest'
import type { Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createEditor, endBatch } from './editor'
import { createEditorStore } from './editorStore'
import { nudge } from './moves'

describe('SPEC-003 놓고 잇기 — 편집 상태 저장소', () => {
  it('고치면 계산 쪽(onPresent)이 화면 쪽(구독)보다 먼저 새 아키텍처를 받는다(새 요소의 블록이 계산에 없는 채로 그려지지 않게)', () => {
    const order: string[] = []
    const store = createEditorStore(createEditor(BASELINE_ARCHITECTURE), (architecture: Architecture) => {
      order.push(`계산:${architecture === store.get().present ? '이미 바뀜' : '앞 값'}`)
    })
    store.subscribe(() => order.push('화면'))

    store.update((editor) => nudge(editor, ['db'], 20, 0).editor)

    expect(order).toEqual(['계산:이미 바뀜', '화면'])
  })

  it('아키텍처가 그대로인 바뀜(묶음 닫기)은 계산에 넘기지 않고 화면에만 알린다', () => {
    const presents: Architecture[] = []
    let notified = 0
    const store = createEditorStore(createEditor(BASELINE_ARCHITECTURE), (architecture) => presents.push(architecture))
    store.subscribe(() => (notified += 1))
    store.update((editor) => nudge(editor, ['db'], 20, 0).editor)

    store.update(endBatch)

    expect(presents).toHaveLength(1)
    expect(notified).toBe(2)
    expect(store.get().past).toHaveLength(1)
  })

  it('편집 상태가 같은 객체로 돌아오면 아무에게도 알리지 않는다', () => {
    let calls = 0
    const store = createEditorStore(createEditor(BASELINE_ARCHITECTURE), () => (calls += 1))
    store.subscribe(() => (calls += 1))
    const before = store.get()

    store.update((editor) => editor)

    expect(store.get()).toBe(before)
    expect(calls).toBe(0)
  })

  it('구독을 풀면 더 알리지 않는다', () => {
    let notified = 0
    const store = createEditorStore(createEditor(BASELINE_ARCHITECTURE), () => undefined)
    const unsubscribe = store.subscribe(() => (notified += 1))
    unsubscribe()

    store.update((editor) => nudge(editor, ['db'], 20, 0).editor)

    expect(notified).toBe(0)
  })
})
