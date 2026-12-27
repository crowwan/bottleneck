// 연결 선이 어느 면의 어디에 닿는가(캔버스 좌표). 순수 함수
import { BLOCK_SIZE } from '../edit/footprint'
import type { SimElement } from '../sim/architecture'

export type Side = 'top' | 'right' | 'bottom' | 'left'
export type Point = { readonly x: number; readonly y: number }
export type Line = { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }

// 값으로 갖는다. 토큰과 같은지는 src/styles/tokens.test.ts 가 본다
export const EDGE_GAP = 6 // --edge-gap: 블록과 선 끝 사이
export const EDGE_PORT_SHIFT = 28 // --edge-port-shift: 위·아래 면에서 선 끝이 블록 가운데에서 왼쪽으로 비킨 거리

// 두 요소를 잇는 선의 두 끝(캔버스 좌표). React Flow 가 그리지 않는 없어진 연결의 자리(SPEC-015 "바꾼 흔적")를 같은 규칙으로 구한다
export function connectionLineOf(from: SimElement, to: SimElement): Line {
  const [out, into] = facingSides(from, to)
  const [start, end] = [lineEndOf(from, out), lineEndOf(to, into)]
  return { x1: start.x, y1: start.y, x2: end.x, y2: end.y }
}

// 두 요소가 놓인 방향에서 마주 보는 면: 가로로 더 떨어졌으면 옆면끼리, 세로로 더 떨어졌으면 위·아래끼리
export function facingSides(from: SimElement, to: SimElement): [Side, Side] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['right', 'left'] : ['left', 'right']
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom']
}

// 연결 선이 그 면에서 닿는 점
export function lineEndOf({ x, y }: Point, side: Side): Point {
  if (side === 'left') return { x: x - EDGE_GAP, y: y + BLOCK_SIZE.height / 2 }
  if (side === 'right') return { x: x + BLOCK_SIZE.width + EDGE_GAP, y: y + BLOCK_SIZE.height / 2 }
  return { x: x + BLOCK_SIZE.width / 2 - EDGE_PORT_SHIFT, y: side === 'top' ? y - EDGE_GAP : y + BLOCK_SIZE.height + EDGE_GAP }
}
