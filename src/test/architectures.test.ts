// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseArchitecture } from '../sim/format'
import { validateArchitecture } from '../sim/validate'
import { beforeLifecycle } from './examplesBeforeLifecycle'
import { baselineAt, thirtyElements } from './architectures'

describe('테스트·측정용 아키텍처', () => {
  it('요소 30개 아키텍처는 검사를 통과하고 요소가 30개다', () => {
    const architecture = thirtyElements()

    expect(validateArchitecture(architecture)).toEqual([])
    expect(architecture.elements).toHaveLength(30)
  })

  // 수동 QA(SPEC-002 AC-27·SPEC-003 AC-32·SPEC-004 AC-42)가 "파일 불러오기"로 여는 파일.
  // v0.1.0 이 쓴 판 1 그대로 둔다(새 판으로 다시 쓰지 않는다): v0.1 에서 내보낸 파일이 열린다는 증거다
  it('SPEC-005 AC-39·SPEC-006 AC-36 docs/qa/thirty-elements.json(판 1)을 읽으면 요소 30개 아키텍처와 같은 값이다(파드의 한살이는 SPEC-022 전의 값)', () => {
    const file = readFileSync(new URL('../../docs/qa/thirty-elements.json', import.meta.url), 'utf8')
    expect(JSON.parse(file).version).toBe(1)
    expect(parseArchitecture(file)).toEqual({ ok: true, name: '요소 30개', architecture: beforeLifecycle(thirtyElements()) })
  })

  it('기준 예시의 초당 요청 수만 바꾼다', () => {
    const architecture = baselineAt(1500)

    expect(validateArchitecture(architecture)).toEqual([])
    expect(architecture.elements.find((element) => element.kind === 'source')).toMatchObject({ settings: { requestsPerSecond: 1500 } })
  })
})
