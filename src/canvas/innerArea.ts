// 안쪽 영역(SPEC-014 "가려지지 않게"): 캔버스에서 위에 뜬 조각에 가려지지 않는 네모.
// 조각의 크기를 재지 않고 토큰으로 구한다(docs/design.md "뜬 화면 틀"). 자리는 캔버스 왼쪽 위에서 잰 px 이고,
// 조각이 있는 넓은 화면에서는 캔버스가 창 전체라 화면 좌표와 같다
import type { Rect } from '@xyflow/react'
import { createContext } from 'react'
import { lengthOf } from '../styles/lengthOf'
import type { Size } from './placement'

// 캔버스를 가리는 것. none: 조각이 없는 좁은 화면. 카드는 고른 것에 따라 오가서 besideCard 로 따로 뺀다
export type Cover = 'none' | 'pieces' | 'piecesAndGraph'

// 캔버스 안(＋ 판, 잇는 중의 이유)에 지금 가리는 것을 건넨다
export const CoverContext = createContext<Cover>('none')

export type PieceSizes = {
  readonly edge: number
  readonly gap: number
  readonly pieceHeight: number
  readonly paletteWidth: number
  readonly cardWidth: number
  readonly cardMinHeight: number
  readonly graphHeight: number
}

export function pieceSizesOf(style: CSSStyleDeclaration): PieceSizes {
  return {
    edge: lengthOf(style, '--piece-edge'),
    gap: lengthOf(style, '--piece-gap'),
    pieceHeight: lengthOf(style, '--piece-h'),
    paletteWidth: lengthOf(style, '--rail-w'),
    cardWidth: lengthOf(style, '--card-w'),
    cardMinHeight: lengthOf(style, '--card-min-h'),
    graphHeight: lengthOf(style, '--sheet-graph-h'),
  }
}

// 문서 · 요약 조각의 아래, 놓기 조각의 왼쪽, 조작 조각(펼쳤으면 그래프 판)의 위
export function innerArea(view: Size, sizes: PieceSizes, cover: Cover): Rect {
  if (cover === 'none') return { x: 0, y: 0, width: view.width, height: view.height }
  const { edge, gap } = sizes
  const row = edge + sizes.pieceHeight + gap
  const right = edge + sizes.paletteWidth + gap
  const graph = cover === 'piecesAndGraph' ? sizes.graphHeight + gap : 0
  return { x: edge, y: row, width: Math.max(0, view.width - edge - right), height: Math.max(0, view.height - row * 2 - graph) }
}

// 안쪽 영역에서 카드의 자리를 뺀 네모
export function besideCard(area: Rect, { cardWidth, gap }: PieceSizes): Rect {
  const taken = cardWidth + gap
  return { ...area, x: area.x + taken, width: Math.max(0, area.width - taken) }
}

// 카드의 자리: 카드가 자랄 수 있는 데까지. 카드의 높이는 내용과 펼친 묶음에 따라 바뀌어 지금 높이로 재지 않는다
export function cardColumn(area: Rect, { cardWidth, cardMinHeight }: PieceSizes): Rect {
  return { ...area, width: cardWidth, height: Math.max(cardMinHeight, area.height) }
}

// 그려진 캔버스의 안쪽 영역. withCard: 카드의 자리도 뺀다
export function innerAreaOf(canvas: Element, cover: Cover, { withCard = false } = {}): Rect {
  const sizes = pieceSizesOf(getComputedStyle(canvas))
  const area = innerArea({ width: canvas.clientWidth, height: canvas.clientHeight }, sizes, cover)
  return withCard ? besideCard(area, sizes) : area
}
