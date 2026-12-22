import { describe, expect, it } from 'vitest'
import { elementCountText, kindCountsText } from './elementsText'

// 줄이 바뀌지 않는 빈칸을 보통 빈칸으로
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

describe('SPEC-009 여럿을 고른 패널의 글자', () => {
  it('AC-14 머리는 "요소 N개"다', () => {
    expect(elementCountText(3)).toBe('요소 3개')
  })

  it('AC-14 종류마다의 수를 고른 차례가 아니라 놓기 줄의 차례로 적고, 없는 종류는 적지 않는다', () => {
    expect(plain(kindCountsText(['queue', 'compute', 'source', 'compute']))).toBe('발생원 1 · 컴퓨트 2 · 큐 1')
  })

  it('줄은 종류와 종류 사이에서만 바뀐다(이름과 수가 떨어지지 않는다)', () => {
    expect(kindCountsText(['loadBalancer', 'externalApi']).split(' ')).toEqual(['로드\u00a0밸런서\u00a01\u00a0·', '외부\u00a0API\u00a01'])
  })
})
