// @vitest-environment node
// SPEC-022 앞 판과 같은가: 뜨면 바로 받고 없애면 그 걸음에 사라지던 계산이 낸 걸음마다의 결과(src/test/v9Runs.ts)와 견준다
import { describe, expect, it } from 'vitest'
import { exampleBeforeLifecycle } from '../test/examplesBeforeLifecycle'
import { recordRun, recordSources } from '../test/recordRun'
import { V9_EXAMPLE_TEXTS, V9_STORED_CURRENT, V9_STORED_KEPT } from '../test/savedV9'
import { memoryStorage } from '../test/storage'
import { V9_RUNS } from '../test/v9Runs'
import { documentFromExample, documentFromFile } from '../workspace/document'
import { CURRENT_KEY, KEPT_KEY, loadWorkspace, saveWorkspace } from '../workspace/storage'
import type { Architecture } from './architecture'
import { EXAMPLES } from './examples'
import { ONE_SECOND } from './testing'
import { createState, readResult, step } from './step'

// 열째 "배포하는 동안의 서비스"는 판 11 에 생겨 앞 판의 파일이 없다
const CASES = EXAMPLES.flatMap(({ id, name, architecture }) => (id === 'rollingUpdate' ? [] : [[name, id, architecture] as const]))

function runOf(architecture: Architecture, { run: { seconds } }: (typeof V9_RUNS)[keyof typeof V9_RUNS]) {
  return { run: recordRun(architecture, seconds), sources: recordSources(architecture, seconds) }
}

// 걸음마다 요소마다의 [지금 개수(Deployment 면 Ready 인 파드), 처리 한도, 나가는 양, 대기열]. 받는 쪽의 숫자다
function servedBy(architecture: Architecture, seconds: number): string[] {
  let state = createState(architecture)
  return Array.from({ length: seconds * ONE_SECOND }, () => {
    state = step(architecture, state)
    return [...readResult(state).elements].map(([id, { count, capacity, outgoing, queue }]) => [id, count, capacity, outgoing, queue].join()).join(' ')
  })
}

describe('SPEC-022 파드의 한살이 — 앞 판과 같은가', () => {
  it.each(CASES)('AC-7 판 9 로 내보낸 "%s"를 열면 준비까지 0초 · 끝나는 시간 0초이고, 걸음마다의 결과가 앞 판과 같다', (_, id) => {
    const file = documentFromFile(V9_EXAMPLE_TEXTS[id], '파일.json')
    if (!file.ok) throw new Error(`열리지 않는다: ${file.failure.code}`)
    expect(file.document).toEqual(documentFromExample(exampleBeforeLifecycle(id)))
    expect(runOf(file.document.architecture, V9_RUNS[id])).toEqual(V9_RUNS[id])
  })

  it('AC-7 판 9 로 브라우저에 저장된 지금 문서(노드를 나눠 쓰며 늘고 주는 두 Deployment 와 리전 장애)와 방금 것이 알림 없이 열리고, 걸음마다의 결과가 앞 판과 같다', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: V9_STORED_CURRENT, [KEPT_KEY]: V9_STORED_KEPT })
    const { workspace, unreadable } = loadWorkspace(storage)
    expect(unreadable).toBe(false)
    expect(workspace.current).toMatchObject({ name: '늘고 주는 두 Deployment', modified: true })
    expect(workspace.kept).toEqual(documentFromExample(exampleBeforeLifecycle('asyncQueue')))
    expect(runOf(workspace.current.architecture, V9_RUNS.storedCurrent)).toEqual(V9_RUNS.storedCurrent)

    // 다시 저장하고 읽어도 같다
    saveWorkspace(storage, workspace)
    expect(loadWorkspace(storage)).toEqual({ workspace, unreadable: false })
  })

  it.each(CASES)('AC-8 예시 "%s"를 새 기본값(20초 · 10초 · 5초)으로 돌려도 받기 시작하는 걸음과 걸음마다의 처리 한도 · 나가는 양 · 대기열이 앞 판의 값일 때와 같다', (_, id, architecture) => {
    const deployments = architecture.elements.flatMap((element) => (element.kind === 'compute' && element.settings.autoscale !== null ? [element.settings.autoscale] : []))
    for (const autoscale of deployments) expect(autoscale).toMatchObject({ startupTime: 20, readyTime: 10, terminationTime: 5 })
    expect(servedBy(architecture, 600)).toEqual(servedBy(exampleBeforeLifecycle(id).architecture, 600))
  })
})
