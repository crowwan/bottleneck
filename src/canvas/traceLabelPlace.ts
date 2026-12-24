// 바꾼 흔적(SPEC-015)의 이름표를 놓을 자리. 끼운 요소가 아래로 비키면 길이 비스듬해져 "길의 가운데 곁"이 블록에 가리므로,
// 길 곁의 몇 자리 가운데 블록과 다른 이름표를 가장 덜 덮는 곳을 고른다
import type { Rect } from '@xyflow/react'
import { BLOCK_SIZE, LABEL_SPACE } from '../edit/footprint'
import type { Architecture } from '../sim/architecture'
import { BADGE_SPACE } from '../frames/frameRect'
import { connectionLineOf, type Line, type Point } from '../frames/connectionLine'
import { overflowSide, ROAD_LABEL_SIZE, roadLabelAt } from './overflowPlace'
import { serviceBoxOf, servicePlacesOf } from '../frames/servicePlace'

type Size = { readonly width: number; readonly height: number }

// 이름표가 차지하는 상자(캔버스의 px). 두 줄("초당 20,000" / "→ 10,000")이 드는 값
export const TRACE_LABEL_SIZE: Size = { width: 60, height: ROAD_LABEL_SIZE.height }
const ALONG = [1 / 2, 1 / 3, 2 / 3] // 길의 어디쯤 곁인가. 앞의 것이 먼저다

// labelled: 이름표가 붙는 연결, overflowing: 넘침의 이름표가 있는 연결
export function traceLabelPlaces(architecture: Architecture, labelled: readonly string[], overflowing: ReadonlySet<string>): Map<string, Point> {
  const elements = new Map(architecture.elements.map((element) => [element.id, element]))
  const services = servicePlacesOf(architecture)
  const taken: Rect[] = architecture.elements.map(({ x, y }) => ({ x, y: y - BADGE_SPACE, width: BLOCK_SIZE.width, height: BADGE_SPACE + BLOCK_SIZE.height + LABEL_SPACE }))
  const roads = new Map<string, { line: Line; side: Point }>()
  for (const { id, from, to } of architecture.connections) {
    const [first, last] = [elements.get(from), elements.get(to)]
    if (first === undefined || last === undefined) continue
    const service = services.get(id)
    const line = connectionLineOf(first, last)
    const side = overflowSide(line, service)
    roads.set(id, { line, side })
    if (service) taken.push(serviceBoxOf(last, service))
    if (overflowing.has(id)) taken.push(boxAround(roadLabelAt(line, side), ROAD_LABEL_SIZE))
  }

  const places = new Map<string, Point>()
  for (const id of labelled) {
    const road = roads.get(id)
    if (road === undefined) continue
    const best = candidates(road.line, road.side)
      .map((at) => ({ at, hidden: taken.reduce((sum, box) => sum + sharedArea(boxAround(at, TRACE_LABEL_SIZE), box), 0) }))
      .reduce((least, next) => (next.hidden < least.hidden ? next : least))
    places.set(id, best.at)
    taken.push(boxAround(best.at, TRACE_LABEL_SIZE))
  }
  return places
}

// 빨간 줄 쪽(Service 이름표의 반대쪽)의 곁, 맞은편, 그 바깥의 차례
function candidates({ x1, y1, x2, y2 }: Line, side: Point): Point[] {
  const other = { x: -side.x, y: -side.y }
  return [0, 1].flatMap((row) =>
    ALONG.flatMap((part) => {
      const shift = { x: (x2 - x1) * (part - 1 / 2), y: (y2 - y1) * (part - 1 / 2) }
      const moved = { x1: x1 + shift.x, y1: y1 + shift.y, x2: x2 + shift.x, y2: y2 + shift.y }
      return [side, other].map((toward) => roadLabelAt(moved, toward, { row, size: TRACE_LABEL_SIZE }))
    }),
  )
}

function boxAround({ x, y }: Point, { width, height }: Size): Rect {
  return { x: x - width / 2, y: y - height / 2, width, height }
}

function sharedArea(a: Rect, b: Rect): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return width > 0 && height > 0 ? width * height : 0
}
