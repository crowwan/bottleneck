// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { outageMarkText } from './outageText'

describe('SPEC-020 장애의 세로선에 뜨는 한 줄', () => {
  it('AC-14 이름과 시각, 까닭을 적는다. 상태 확인의 번 수는 받은 값이다', () => {
    expect(outageMarkText([{ kind: 'judged', at: 150, checks: 3 }])).toBe('판정 2:30 — 상태 확인이 3번 실패')
    expect(outageMarkText([{ kind: 'moved', at: 210 }])).toBe('다 넘어감 3:30 — DNS 캐시가 모두 끝남')
    expect(outageMarkText([{ kind: 'healthy', at: 270, checks: 5 }])).toBe('다시 건강함 4:30 — 상태 확인이 5번 성공')
    expect(outageMarkText([{ kind: 'returned', at: 330 }])).toBe('다 돌아옴 5:30 — DNS 캐시가 모두 끝남')
  })

  it('AC-14 같은 시각에 다른 일이 겹치면 이름을 나란히 적고 까닭은 뺀다', () => {
    expect(outageMarkText([{ kind: 'moved', at: 210 }, { kind: 'healthy', at: 210, checks: 3 }])).toBe('다 넘어감 · 다시 건강함 3:30')
  })

  it('AC-14 두 리전에 같은 일이 같은 시각에 나면 한 번만 적는다', () => {
    expect(outageMarkText([{ kind: 'judged', at: 150, checks: 3 }, { kind: 'judged', at: 150, checks: 3 }])).toBe('판정 2:30 — 상태 확인이 3번 실패')
  })
})
