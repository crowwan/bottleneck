// @vitest-environment node
// SPEC-018 앞 판과 같은가: 리전이 하나이고 지연이 없던 계산이 낸 걸음마다의 결과(src/test/v6Runs.ts)와 견준다
import { describe, expect, it } from 'vitest'
import { EXAMPLES_BEFORE_FRAMES } from '../test/examplesBeforeFrames'
import { recordRun, recordSources } from '../test/recordRun'
import { V6_EXAMPLE_TEXTS, V6_STORED_CURRENT, V6_STORED_KEPT } from '../test/savedV6'
import { memoryStorage } from '../test/storage'
import { V6_RUNS } from '../test/v6Runs'
import { documentFromExample, documentFromFile, isOpenUntouched, type WorkDocument } from '../workspace/document'
import { CURRENT_KEY, KEPT_KEY, loadWorkspace, saveWorkspace } from '../workspace/storage'
import { FIRST_REGION_ID, isInRegion, type Architecture } from './architecture'
import { exampleBeforeLifecycle } from '../test/examplesBeforeLifecycle'

// 판 6 에 있던 예시 일곱, 파드의 한살이 전의 값으로(SPEC-022). 그 뒤에 생긴 예시에는 견줄 기록이 없다
const CASES = EXAMPLES_BEFORE_FRAMES.map(({ id, name }) => [name, id, exampleBeforeLifecycle(id)] as const)

function opened(text: string): WorkDocument {
  const file = documentFromFile(text, '파일.json')
  if (!file.ok) throw new Error(`열리지 않는다: ${file.failure.code}`)
  return file.document
}

function runOf(architecture: Architecture, { run: { seconds } }: (typeof V6_RUNS)[keyof typeof V6_RUNS]) {
  return { run: recordRun(architecture, seconds), sources: recordSources(architecture, seconds) }
}

describe('SPEC-018 리전 여럿 — 앞 판과 같은가', () => {
  it.each(CASES)('AC-1 예시 "%s"의 걸음마다의 파드·노드·상태와 흐른 양과 응답 시간이 앞 판과 같다', (_, id, { architecture }) => {
    expect(runOf(architecture, V6_RUNS[id])).toEqual(V6_RUNS[id])
  })

  it.each(CASES)('AC-1 AC-6 판 6 으로 내보낸 "%s"를 열면 서울 리전 하나에 모든 요소가 든 그 예시이고, 돌린 결과가 앞 판과 같다', (_, id, example) => {
    const document = opened(V6_EXAMPLE_TEXTS[id])
    const { regions, elements } = document.architecture
    expect(regions.map(({ code }) => code)).toEqual(['ap-northeast-2'])
    for (const element of elements.filter(isInRegion)) expect(element.region, element.id).toBe(FIRST_REGION_ID)
    expect(document).toEqual(documentFromExample(example))
    expect(isOpenUntouched(document, documentFromExample(example))).toBe(true)
    expect(runOf(document.architecture, V6_RUNS[id])).toEqual(V6_RUNS[id])
  })

  it('AC-1 AC-6 판 6 으로 브라우저에 저장된 지금 문서와 방금 것이 알림 없이 열리고, 고친 클러스터가 서울 리전의 것이며, 결과가 앞 판과 같다', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: V6_STORED_CURRENT, [KEPT_KEY]: V6_STORED_KEPT })
    const { workspace, unreadable } = loadWorkspace(storage)
    expect(unreadable).toBe(false)
    expect(workspace.current).toMatchObject({ name: '고친 워커', modified: true })
    expect(workspace.current.architecture.regions).toEqual([
      { id: FIRST_REGION_ID, code: 'ap-northeast-2', cluster: { nodes: { method: 'clusterAutoscaler', instanceType: 'm7g.xlarge', min: 2, max: 9, callInterval: 20, startupTime: 45, emptyWait: 40 } } },
    ])
    expect(workspace.kept).toEqual(documentFromExample(exampleBeforeLifecycle('asyncQueue')))
    expect(runOf(workspace.current.architecture, V6_RUNS.storedCurrent)).toEqual(V6_RUNS.storedCurrent)

    // 다시 저장하고 읽어도 같다
    saveWorkspace(storage, workspace)
    expect(loadWorkspace(storage)).toEqual({ workspace, unreadable: false })
  })
})
