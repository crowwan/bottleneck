// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { serializeArchitecture } from '../sim/format'
import { validateArchitecture } from '../sim/validate'
import { baselineAt, thirtyElements } from './architectures'

describe('테스트·측정용 아키텍처', () => {
  it('요소 30개 아키텍처는 검사를 통과하고 요소가 30개다', () => {
    const architecture = thirtyElements()

    expect(validateArchitecture(architecture)).toEqual([])
    expect(architecture.elements).toHaveLength(30)
  })

  // 수동 QA(SPEC-002 AC-27·SPEC-003 AC-32·SPEC-004 AC-42)가 "파일 불러오기"로 여는 파일. 다르면 아래 글자로 다시 쓴다
  it('docs/qa/thirty-elements.json 은 요소 30개 아키텍처를 저장 형식으로 쓴 것과 같다', () => {
    const file = readFileSync(new URL('../../docs/qa/thirty-elements.json', import.meta.url), 'utf8')
    expect(file).toBe(serializeArchitecture(thirtyElements(), '요소 30개'))
  })

  it('기준 예시의 초당 요청 수만 바꾼다', () => {
    const architecture = baselineAt(1500)

    expect(validateArchitecture(architecture)).toEqual([])
    expect(architecture.elements.find((element) => element.kind === 'source')).toMatchObject({ settings: { requestsPerSecond: 1500 } })
  })
})
