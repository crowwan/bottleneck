// 길에 얹는 것(SPEC-015)의 자리: 넘침의 빨간 줄이 길의 어느 가장자리를 따라가는지, 넘침과 바꾼 흔적의 이름표를 어디에 두는지
import { SERVICE_GAP, type ServicePlace } from './servicePlace'

export type Point = { readonly x: number; readonly y: number }
export type Line = { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }

// 화살촉의 길이와 높이(캔버스의 px). 길의 굵기와 상관없이 같다
export const ARROW_SIZE = 10.5
// 화살촉의 밑변에서 선의 끝까지. 세모(그림의 칸 8)의 7 이 선의 끝에 닿고 나머지 1 은 끝을 넘는다
const ARROW_REACH = (ARROW_SIZE * 7) / 8

// 길의 몸통이 끝나는 점(화살촉의 밑변)
export function bodyEnd({ x1, y1, x2, y2 }: Line): Point {
  const length = Math.hypot(x2 - x1, y2 - y1)
  const part = length > ARROW_REACH ? (length - ARROW_REACH) / length : 0
  return { x: x1 + (x2 - x1) * part, y: y1 + (y2 - y1) * part }
}

// 이름표가 차지하는 상자(캔버스의 px). 두 줄("합쳐 초당 3,000" / "한도 1,000")이 드는 넉넉한 값
export const ROAD_LABEL_SIZE = { width: 80, height: 27.3 } as const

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

// 이름표의 가운데. 선의 가운데에서 빨간 줄 쪽으로, 상자의 어느 모서리도 가장 굵은 길과 고른 테두리에 닿지 않을 만큼 띄운다.
// row: 선에서 몇째 줄인가(0 부터), size: 이름표의 상자. 바꾼 흔적의 이름표(traceLabelPlace.ts)도 이것으로 놓는다
export function roadLabelAt({ x1, y1, x2, y2 }: Line, side: Point, { row = 0, size = ROAD_LABEL_SIZE }: { row?: number; size?: { width: number; height: number } } = {}): Point {
  const { width, height } = size
  const away = SERVICE_GAP + (Math.abs(side.x) * width + Math.abs(side.y) * height) * (row + 1 / 2)
  return { x: (x1 + x2) / 2 + side.x * away, y: (y1 + y2) / 2 + side.y * away }
}
