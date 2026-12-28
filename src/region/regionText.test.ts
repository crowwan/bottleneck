// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { REGION_CODES } from '../sim/architecture'
import { regionWords } from '../language/words/region'
import { MAX_REGIONS, REGION_INFO } from '../sim/regions'
import { copyTitleOf, outageFailuresText } from './regionText'

describe('SPEC-018 리전 복제 — 글자', () => {
  it('메뉴의 머리는 이름의 받침에 맞는 조사를 붙인다', () => {
    expect(REGION_CODES.map((code) => copyTitleOf(REGION_INFO[code].name))).toEqual(['서울을 복제', '도쿄를 복제', '버지니아를 복제', '프랑크푸르트를 복제'])
  })

  it('까닭의 수는 한 문서에 두는 리전의 끝이다', () => {
    expect(MAX_REGIONS).toBe(3)
    expect(regionWords().limit).toBe('리전은 셋까지 둡니다')
  })
})

describe('SPEC-020 이 장애로 실패한 요청 — 글자', () => {
  it.each([
    [36_150, '이 장애로 실패한 요청 약 36,000건'],
    [120_600, '이 장애로 실패한 요청 약 121,000건'],
    [4_449, '이 장애로 실패한 요청 약 4,400건'],
    [338, '이 장애로 실패한 요청 약 340건'],
  ])('AC-16 어림이라 만 건부터는 천 단위로, 그 아래는 더 잘게 반올림한다: %d', (count, text) => {
    expect(outageFailuresText(count)).toBe(text)
  })

  it('AC-16 실패가 없으면 줄이 없다', () => {
    expect(outageFailuresText(0)).toBeNull()
    expect(outageFailuresText(3)).toBeNull()
  })
})
