// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { DURATION_OPTIONS, finishedNotice, SHAPE_OPTIONS, shapePoints } from './loadTest'

describe('SPEC-005 부하 테스트 — 조작 줄에서 고르는 값', () => {
  it('AC-7·8 모양은 일정·서서히·갑자기·계단·몰아서, 시험 길이는 5분·10분이다', () => {
    expect(SHAPE_OPTIONS.map((option) => option.label)).toEqual(['일정', '서서히', '갑자기', '계단', '몰아서'])
    expect(DURATION_OPTIONS).toEqual([
      { value: '300', label: '5분' },
      { value: '600', label: '10분' },
    ])
  })

  it('모양의 작은 그림은 계산이 쓰는 모양 값에서 나온다: 갑자기는 20% 에 뛰고 80% 에 내려오고, 몰아서는 20~60% 에만 있다', () => {
    const at = (progress: number) => shapePoints('spike').find(([time]) => time === progress)?.[1]
    expect([at(0), at(0.19), at(0.2), at(0.79), at(0.8), at(1)]).toEqual([0.25, 0.25, 1, 1, 0.25, 0.25])
    expect(shapePoints('burst').filter(([, ratio]) => ratio > 0).map(([time]) => time)).toEqual(Array.from({ length: 40 }, (_, index) => (20 + index) / 100))
    expect(shapePoints('flat').every(([, ratio]) => ratio === 1)).toBe(true)
  })

  it('AC-33 끝난 알림은 시험 길이를 분으로 적는다', () => {
    expect(finishedNotice(300)).toBe('5분 부하 테스트가 끝났습니다')
    expect(finishedNotice(600)).toBe('10분 부하 테스트가 끝났습니다')
  })
})
