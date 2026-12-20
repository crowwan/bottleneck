// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { validateArchitecture } from '../sim/validate'
import { baselineAt, thirtyElements } from './architectures'

describe('테스트·측정용 아키텍처', () => {
  it('요소 30개 아키텍처는 검사를 통과하고 요소가 30개다', () => {
    const architecture = thirtyElements()

    expect(validateArchitecture(architecture)).toEqual([])
    expect(architecture.elements).toHaveLength(30)
  })

  it('기준 예시의 초당 요청 수만 바꾼다', () => {
    const architecture = baselineAt(1500)

    expect(validateArchitecture(architecture)).toEqual([])
    expect(architecture.elements.find((element) => element.kind === 'source')).toMatchObject({ settings: { requestsPerSecond: 1500 } })
  })
})
