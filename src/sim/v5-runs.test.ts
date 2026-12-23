// @vitest-environment node
// SPEC-012 앞 판과 같은가: "노드당 파드 수"로 놓던 계산이 낸 걸음마다의 결과(src/test/v5Runs.ts)와 견준다
import { describe, expect, it } from 'vitest'
import { V5_EXAMPLES } from '../test/examplesInV5'
import { recordRun } from '../test/recordRun'
import { V4_EXAMPLE_TEXTS, V4_STORED_CURRENT, V4_STORED_KEPT } from '../test/savedV4'
import { V5_EXAMPLE_TEXTS, V5_STORED_CURRENT, V5_STORED_KEPT, v5TextWith } from '../test/savedV5'
import { V5_RUNS, V5_RUNS_BY_PODS_PER_NODE } from '../test/v5Runs'
import { memoryStorage } from '../test/storage'
import { documentFromFile } from '../workspace/document'
import { CURRENT_KEY, KEPT_KEY, loadWorkspace } from '../workspace/storage'
import type { Architecture } from './architecture'

function opened(text: string): Architecture {
  const file = documentFromFile(text, '파일.json')
  if (!file.ok) throw new Error(`열리지 않는다: ${file.failure.code}`)
  return file.document.architecture
}

describe('SPEC-012 노드의 크기 — 앞 판과 같은가', () => {
  it.each(V5_EXAMPLES.map(({ id, name, architecture }) => [name, id, architecture] as const))(
    'AC-8·27 예시 "%s"의 걸음마다의 파드·노드·상태와 흐른 양이 "노드당 파드 수"일 때와 같다',
    (_, id, architecture) => {
      expect(recordRun(architecture, V5_RUNS[id].seconds)).toEqual(V5_RUNS[id])
    },
  )

  it.each(V5_EXAMPLES.map(({ id, name }) => [name, id] as const))('AC-26 판 5 로 내보낸 "%s"를 열어 돌린 결과가 앞 판과 같다', (_, id) => {
    expect(recordRun(opened(V5_EXAMPLE_TEXTS[id]), V5_RUNS[id].seconds)).toEqual(V5_RUNS[id])
  })

  it.each([
    ['API 서버 + DB', V4_EXAMPLE_TEXTS.apiDb, V5_RUNS.apiDb],
    ['캐시를 둔 API', V4_EXAMPLE_TEXTS.cachedApi, V5_RUNS.cachedApi],
    ['큐로 나눈 비동기 작업', V4_EXAMPLE_TEXTS.asyncQueue, V5_RUNS.asyncQueue],
    ['자동 확장하는 API', V4_EXAMPLE_TEXTS.autoscaleApi, V5_RUNS.autoscaleApi],
    ['쉬다가 깨어나는 워커', V4_EXAMPLE_TEXTS.idleWorker, V5_RUNS.v4IdleWorker],
  ])('AC-26 v0.2.0 으로 내보낸 "%s"를 열어 돌린 결과가 앞 판과 같다', (_, text, expected) => {
    expect(recordRun(opened(text), expected.seconds)).toEqual(expected)
  })

  it.each([
    ['v0.2.0', V4_STORED_CURRENT, V4_STORED_KEPT, V5_RUNS.v4StoredCurrent],
    ['판 5', V5_STORED_CURRENT, V5_STORED_KEPT, V5_RUNS.v5StoredCurrent],
  ])('AC-26 %s 에서 고쳐 저장된 지금 문서를 열어 돌린 결과가 앞 판과 같다', (_, current, kept, expected) => {
    const { workspace, unreadable } = loadWorkspace(memoryStorage({ [CURRENT_KEY]: current, [KEPT_KEY]: kept }))
    expect(unreadable).toBe(false)
    expect(recordRun(workspace.current.architecture, expected.seconds)).toEqual(expected)
  })

  it.each(V5_RUNS_BY_PODS_PER_NODE)('AC-8·25·26 노드당 파드 수가 %i 이던 판 5 의 문서(Deployment 둘이 늘고 준다)를 열어 돌린 결과가 앞 판과 같다', (podsPerNode, expected) => {
    expect(recordRun(opened(v5TextWith(podsPerNode)), expected.seconds)).toEqual(expected)
  })
})
