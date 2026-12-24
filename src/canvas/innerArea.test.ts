// 안쪽 영역(SPEC-014 "가려지지 않게"): 창의 크기와 토큰 → 조각에 가려지지 않는 네모
import { describe, expect, it } from 'vitest'
import { besideCard, cardColumn, innerArea, pieceSizesOf } from './innerArea'

// 토큰을 그대로 읽는다(src/test/setup.ts 가 tokens.css 를 넣는다)
const sizes = pieceSizesOf(getComputedStyle(document.documentElement))
const VIEW = { width: 1280, height: 720 }

describe('SPEC-014 안쪽 영역', () => {
  it('문서 · 요약 조각의 아래, 놓기 조각의 왼쪽, 조작 조각의 위를 뺀 네모다', () => {
    // 위아래 16 + 48 + 12, 왼쪽 16, 오른쪽 16 + 64 + 12
    expect(innerArea(VIEW, sizes, 'pieces')).toEqual({ x: 16, y: 76, width: 1172, height: 568 })
  })

  it('조각이 없는 좁은 화면은 캔버스 전체다', () => {
    expect(innerArea({ width: 390, height: 600 }, sizes, 'none')).toEqual({ x: 0, y: 0, width: 390, height: 600 })
  })

  it('그래프를 펼치면 그 높이와 틈만큼 아래가 더 가려진다', () => {
    // 176 + 12
    expect(innerArea(VIEW, sizes, 'piecesAndGraph')).toEqual({ x: 16, y: 76, width: 1172, height: 380 })
  })

  it('카드가 떠 있으면 카드의 폭과 틈만큼 왼쪽이 더 가려진다', () => {
    // 16 + 288 + 12
    expect(besideCard(innerArea(VIEW, sizes, 'pieces'), sizes)).toEqual({ x: 316, y: 76, width: 872, height: 568 })
  })

  it('카드의 자리는 안쪽 영역의 왼쪽 끝에서 카드가 자랄 수 있는 데까지다. 낮은 창에서도 --card-min-h 를 지킨다', () => {
    expect(cardColumn(innerArea(VIEW, sizes, 'pieces'), sizes)).toEqual({ x: 16, y: 76, width: 288, height: 568 })
    expect(cardColumn(innerArea({ width: 1280, height: 380 }, sizes, 'piecesAndGraph'), sizes).height).toBe(240)
  })

  it('창이 조각보다 작아도 폭과 높이가 음수가 되지 않는다', () => {
    const area = innerArea({ width: 60, height: 100 }, sizes, 'piecesAndGraph')
    expect([area.width, area.height, besideCard(area, sizes).width]).toEqual([0, 0, 0])
  })
})
