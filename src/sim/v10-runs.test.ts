// @vitest-environment node
// SPEC-024 앞 판과 같은가: 배포가 없던 계산이 낸 걸음마다의 결과(src/test/v10Runs.ts)와 견준다
import { describe, expect, it } from 'vitest'
import { recordRun, recordSources } from '../test/recordRun'
import { V10_EXAMPLE_TEXTS, V10_STORED_CURRENT, V10_STORED_KEPT } from '../test/savedV10'
import { memoryStorage } from '../test/storage'
import { V10_RUNS } from '../test/v10Runs'
import { documentFromExample, documentFromFile } from '../workspace/document'
import { CURRENT_KEY, KEPT_KEY, loadWorkspace, saveWorkspace } from '../workspace/storage'
import type { Architecture } from './architecture'
import { exampleById, EXAMPLES } from './examples'

function runOf(architecture: Architecture, { run: { seconds } }: (typeof V10_RUNS)[keyof typeof V10_RUNS]) {
  return { run: recordRun(architecture, seconds), sources: recordSources(architecture, seconds) }
}

describe('SPEC-024 롤링 배포 — 앞 판과 같은가', () => {
  // 열째 "배포하는 동안의 서비스"는 판 11 에 생겨 앞 판의 파일이 없다
  it.each(EXAMPLES.flatMap(({ id, name }) => (id === 'rollingUpdate' ? [] : [[name, id] as const])))('AC-12 판 10 으로 내보낸 "%s"를 열면 배포가 꺼진 지금의 예시와 같고, 걸음마다의 결과가 앞 판과 같다', (_, id) => {
    const file = documentFromFile(V10_EXAMPLE_TEXTS[id], '파일.json')
    if (!file.ok) throw new Error(`열리지 않는다: ${file.failure.code}`)
    expect(file.document).toEqual(documentFromExample(exampleById(id)))
    expect(runOf(file.document.architecture, V10_RUNS[id])).toEqual(V10_RUNS[id])
  })

  it('AC-12 판 10 으로 브라우저에 저장된 지금 문서(파드의 한살이를 고친, 늘고 주는 두 Deployment 와 리전 장애)와 방금 것이 알림 없이 열리고, 걸음마다의 결과가 앞 판과 같다', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: V10_STORED_CURRENT, [KEPT_KEY]: V10_STORED_KEPT })
    const { workspace, unreadable } = loadWorkspace(storage)
    expect(unreadable).toBe(false)
    expect(workspace.current).toMatchObject({ name: '늘고 주는 두 Deployment', modified: true })
    expect(workspace.kept).toEqual(documentFromExample(exampleById('asyncQueue')))
    expect(runOf(workspace.current.architecture, V10_RUNS.storedCurrent)).toEqual(V10_RUNS.storedCurrent)

    // 다시 저장하고 읽어도 같다
    saveWorkspace(storage, workspace)
    expect(loadWorkspace(storage)).toEqual({ workspace, unreadable: false })
  })
})
