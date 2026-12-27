// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { REGION_CODES } from '../sim/architecture'
import { REGION_INFO } from '../sim/regions'
import { copyTitleOf, REGION_LIMIT_TEXT } from './regionText'

describe('SPEC-018 리전 복제 — 글자', () => {
  it('메뉴의 머리는 이름의 받침에 맞는 조사를 붙인다', () => {
    expect(REGION_CODES.map((code) => copyTitleOf(REGION_INFO[code].name))).toEqual(['서울을 복제', '도쿄를 복제', '버지니아를 복제', '프랑크푸르트를 복제'])
  })

  it('까닭의 수는 한 문서에 두는 리전의 끝이다', () => {
    expect(REGION_LIMIT_TEXT).toBe('리전은 셋까지 둡니다')
  })
})
