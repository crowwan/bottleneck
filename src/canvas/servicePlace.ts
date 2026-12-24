// Service 이름표의 자리 (SPEC-010 "Service 이름표"). 선의 끝(Deployment 쪽)에서 어느 쪽 몇째 줄에 놓는지만 정하고, 띄우는 거리는 CSS 가 토큰으로 준다
import type { Rect } from '@xyflow/react'
import { BLOCK_SIZE } from '../edit/footprint'
import type { Side } from './toFlow'

export type ServicePlace = {
  readonly side: Side // 선이 닿는 Deployment 의 면
  readonly x: 'before' | 'after' // 선 끝의 왼쪽 / 오른쪽
  readonly y: 'above' | 'below' // 선 끝의 위 / 아래
  readonly row: number // 선 끝에서 몇째 줄(0 부터)
  readonly crowded: boolean // 같은 끝에 다른 연결도 닿는가. 그 화살촉까지 비킨다
}

// Deployment 로 들어오는 연결 하나. dx·dy 는 앞 요소에서 Deployment 까지(캔버스 좌표)
export type InboundLine = {
  readonly id: string
  readonly to: string
  readonly side: Side
  readonly dx: number
  readonly dy: number
  readonly hasService: boolean // 호출인가. 꺼내기는 이름표가 없지만 화살촉은 있다
}

// 이름표가 붙는 연결마다의 자리. 같은 면에 이름표가 하나면 선이 지나가지 않는 쪽에, 여럿이면 앞 요소가 놓인 차례로 양쪽에 나눠 쌓는다
export function servicePlaces(lines: readonly InboundLine[]): Map<string, ServicePlace> {
  const places = new Map<string, ServicePlace>()
  for (const line of lines) {
    if (!line.hasService) continue
    const sharing = lines.filter(({ to, side }) => to === line.to && side === line.side)
    const labelled = sharing.filter(({ hasService }) => hasService)
    const spot = labelled.length === 1 ? clearSpot(line) : stackedSpot(line, labelled)
    places.set(line.id, { ...placeAt(line.side, spot.first), row: spot.row, crowded: sharing.length > 1 })
  }
  return places
}

type Spot = { readonly first: boolean; readonly row: number } // first: 옆면이면 위, 위·아래 면이면 왼쪽

// 곧은 선은 위(위·아래 면이면 왼쪽: 블록의 배지·이름표가 없는 쪽). 그쪽에서 비스듬히 오는 선이면 반대쪽
function clearSpot(line: InboundLine): Spot {
  return { first: across(line) <= 0, row: 0 }
}

function stackedSpot(line: InboundLine, labelled: readonly InboundLine[]): Spot {
  // 앞 요소가 위(왼쪽)에 있을수록 across 가 크다
  const index = [...labelled].sort((a, b) => across(b) - across(a)).indexOf(line)
  const firsts = Math.ceil(labelled.length / 2)
  return index < firsts ? { first: true, row: firsts - 1 - index } : { first: false, row: index - firsts }
}

function isSideways(side: Side): boolean {
  return side === 'left' || side === 'right'
}

// 면을 따라 비스듬한 만큼
function across({ side, dx, dy }: InboundLine): number {
  return isSideways(side) ? dy : dx
}

// 블록에서 멀어지는 쪽은 면이 정한다
function placeAt(side: Side, first: boolean): Pick<ServicePlace, 'side' | 'x' | 'y'> {
  if (isSideways(side)) return { side, x: side === 'left' ? 'before' : 'after', y: first ? 'above' : 'below' }
  return { side, x: first ? 'before' : 'after', y: side === 'top' ? 'above' : 'below' }
}

// 이름표가 차지하는 상자(캔버스 좌표). 틀이 이름표까지 감싸는 데 쓴다. 화면을 재지 않아 글꼴과 상관없이 같은 값이다.
// 띄우는 값은 ServiceLabel.css 와 같은 토큰이고, 같은지는 src/styles/tokens.test.ts 가 본다
export const EDGE_GAP = 6 // --edge-gap: 블록과 선 끝 사이
export const EDGE_PORT_SHIFT = 28 // --edge-port-shift: 위·아래 면에서 선 끝이 블록 가운데에서 왼쪽으로 비킨 거리
export const SERVICE_GAP = 10 // --service-gap
export const SERVICE_RISE = 20 // --service-rise
export const SERVICE_ARROW = 12 // --service-arrow
export const SERVICE_SIZE = { width: 54, height: 27.3 } as const // 두 줄("Service" / "100/100"). 폭은 글자 사이가 벌어져도 드는 넉넉한 값

export function serviceBoxOf(block: { readonly x: number; readonly y: number }, place: ServicePlace): Rect {
  const { width, height } = SERVICE_SIZE
  const end = lineEndOf(block, place.side)
  const sideways = isSideways(place.side)
  const shiftX = sideways ? (place.crowded ? SERVICE_ARROW : 0) : SERVICE_GAP
  const shiftY = sideways ? SERVICE_GAP : SERVICE_RISE
  return {
    x: place.x === 'before' ? end.x - shiftX - width : end.x + shiftX,
    y: place.y === 'above' ? end.y - shiftY - (place.row + 1) * height : end.y + shiftY + place.row * height,
    width,
    height,
  }
}

// 연결 선이 그 면에서 닿는 점
export function lineEndOf({ x, y }: { readonly x: number; readonly y: number }, side: Side): { x: number; y: number } {
  if (side === 'left') return { x: x - EDGE_GAP, y: y + BLOCK_SIZE.height / 2 }
  if (side === 'right') return { x: x + BLOCK_SIZE.width + EDGE_GAP, y: y + BLOCK_SIZE.height / 2 }
  return { x: x + BLOCK_SIZE.width / 2 - EDGE_PORT_SHIFT, y: side === 'top' ? y - EDGE_GAP : y + BLOCK_SIZE.height + EDGE_GAP }
}
