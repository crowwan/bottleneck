// 넘침(SPEC-015)의 자리: 빨간 줄이 길의 어느 가장자리를 따라가는지, 이름표를 어디에 두는지
import { SERVICE_GAP, type ServicePlace } from './servicePlace'

export type Point = { readonly x: number; readonly y: number }
export type Line = { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }

// 이름표가 차지하는 상자(캔버스의 px). 두 줄("합쳐 초당 3,000" / "한도 1,000")이 드는 넉넉한 값
export const OVERFLOW_LABEL_SIZE = { width: 80, height: 27.3 } as const

// 길의 가운데에서 빨간 줄이 있는 가장자리 쪽(길이 1). 흐르는 쪽을 보고 오른쪽(가로로 흐르면 아래)이고,
// 그쪽에 Service 이름표가 있으면 반대쪽이다
export function overflowSide({ x1, y1, x2, y2 }: Line, service: ServicePlace | undefined): Point {
  const length = Math.hypot(x2 - x1, y2 - y1)
  if (length === 0) return { x: 0, y: 1 }
  const right = { x: (y1 - y2) / length, y: (x2 - x1) / length }
  return service !== undefined && isToward(right, service) ? { x: -right.x, y: -right.y } : right
}

function isToward(side: Point, { side: face, x, y }: ServicePlace): boolean {
  if (face === 'left' || face === 'right') return side.y > 0 === (y === 'below')
  return side.x > 0 === (x === 'after')
}

// 이름표의 가운데. 선의 가운데에서 빨간 줄 쪽으로, 상자의 어느 모서리도 가장 굵은 길과 고른 테두리에 닿지 않을 만큼 띄운다
export function overflowLabelAt({ x1, y1, x2, y2 }: Line, side: Point): Point {
  const { width, height } = OVERFLOW_LABEL_SIZE
  const away = SERVICE_GAP + (Math.abs(side.x) * width + Math.abs(side.y) * height) / 2
  return { x: (x1 + x2) / 2 + side.x * away, y: (y1 + y2) / 2 + side.y * away }
}
