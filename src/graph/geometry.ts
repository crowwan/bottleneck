// 그래프의 (시각, 값) → 그림 좌표(SPEC-005 "그래프 띠"). 순수 함수.
// 칸 하나는 LANE_VIEW 좌표의 그림이고, 화면 크기는 CSS 가 늘려 맞춘다(선 굵기는 늘어나지 않는다).
// 그래서 화면 폭을 재지 않아도 되고, 폭이 바뀌어도 경로를 다시 쓰지 않는다
import type { GraphAxis, GraphPoint, GraphSpan } from './graphData'

export const LANE_VIEW = { width: 1000, height: 100 } as const
// 0 과 최댓값의 선이 칸 끝에서 반쯤 잘리지 않게 위아래로 비우는 틈
const LANE_INSET = 3
// 이름표를 왼쪽으로 넘기는 자리(축의 비율). 오른쪽에 남는 폭이 가장 긴 이름표보다 좁아지는 때다.
// 그래프 판은 가장 짧을 때(화면 폭 760)에도 600px 이 넘어 0.7 에서 "응답 3.0초 · 오류 20%" 와 "트래픽 초당 20,000" 이 든다.
// 짧은 그래프(좁은 화면의 띠, 카드 안의 요소 그래프)는 반에서 넘긴다. 그래도 들지 않는 것은 CSS 가 그래프 안으로 물린다(Graph.css 의 .graph-label)
const FLIP_AT = 0.7
const FLIP_AT_NARROW = 0.5
// 눈금 글자를 선 가운데에 두면 띠 밖으로 잘리는 양 끝(축의 비율)
const TICK_EDGE = 0.02
// 노드가 뜬 시각의 글자("노드 2")가 선에서 글자 끝까지 차지하는 폭: 잰 값 41·49·58px(숫자 한·두·세 자리).
// 폭을 재지 않으니 카드 안의 그래프(262px, 자리를 차지하는 스크롤바가 있으면 245px)의 짧은 쪽에서의 비율로 본다
const NODE_UP_TEXT_W = { base: 32.5, digit: 8.5, graph: 245 } as const

// 축에서 시각이 놓이는 자리(0 왼쪽 끝, 1 오른쪽 끝)
export function axisRatio({ start, end }: GraphAxis, at: number): number {
  return end > start ? (at - start) / (end - start) : 0
}

// 비율을 CSS 의 자리로
export function percent(ratio: number): string {
  return `${Math.round(ratio * 100_000) / 1000}%`
}

export function markerSide(ratio: number, narrow: boolean): 'left' | 'right' {
  return ratio > (narrow ? FLIP_AT_NARROW : FLIP_AT) ? 'left' : 'right'
}

// 노드가 뜬 시각의 글자가 놓이는 쪽과 차지하는 자리(축의 비율): 선의 왼쪽, 축의 왼쪽 끝이라 모자라면 오른쪽.
// 오른쪽에 두면 시험이 끝나 멈춘 지금 이름표("5:00", 축의 끝)에 마지막 노드의 글자가 가린다
export function nodeUpPlace(ratio: number, number: number): { readonly side: 'left' | 'right'; readonly from: number; readonly to: number } {
  const width = (NODE_UP_TEXT_W.base + NODE_UP_TEXT_W.digit * String(number).length) / NODE_UP_TEXT_W.graph
  return ratio < width ? { side: 'right', from: ratio, to: ratio + width } : { side: 'left', from: ratio - width, to: ratio }
}

// 눈금 글자의 자리: 가운데, 축의 양 끝에서는 안쪽으로
export function tickAlign(ratio: number): 'start' | 'center' | 'end' {
  if (ratio <= TICK_EDGE) return 'start'
  return ratio >= 1 - TICK_EDGE ? 'end' : 'center'
}

// 점들을 곧게 잇는 선
export function linePath(points: readonly GraphPoint[], axis: GraphAxis, max: number): string {
  return points.map(([at, value], index) => `${index === 0 ? 'M' : 'L'}${xOf(axis, at)} ${yOf(value, max)}`).join('')
}

// 다음 점까지 앞 값으로 가는 계단 선
export function stepPath(points: readonly GraphPoint[], axis: GraphAxis, max: number): string {
  return points.map(([at, value], index) => (index === 0 ? `M${xOf(axis, at)} ${yOf(value, max)}` : `H${xOf(axis, at)}V${yOf(value, max)}`)).join('')
}

// 선에서 구간만 떼어 낸 점들. 끝은 이웃한 점 사이를 이어 구하고, 점이 있는 시각 밖으로는 나가지 않는다
export function sectionOf(points: readonly GraphPoint[], { from, to }: GraphSpan): GraphPoint[] {
  if (points.length === 0) return []
  const start = Math.max(from, points[0][0])
  const end = Math.min(to, points[points.length - 1][0])
  if (start > end) return []
  const inside = points.filter(([at]) => at > start && at < end)
  return [[start, valueAt(points, start)], ...inside, [end, valueAt(points, end)]]
}

// 못 따라간 동안의 면: 구간 안에서 들어오는 양이 처리 한도 위에 있는 곳. 없으면 빈 경로
export function behindPath(incoming: readonly GraphPoint[], limit: readonly GraphPoint[], span: GraphSpan, axis: GraphAxis, max: number): string {
  if (limit.length === 0) return ''
  // 한도가 바뀌는 시각에서 나누면 조각마다 한도가 하나다
  const line = sectionOf(incoming, span)
  const cuts = limit.map(([at]) => at).filter((at) => at > span.from && at < span.to)
  const times = [...new Set([...line.map(([at]) => at), ...cuts])].sort((a, b) => a - b)
  const upper: GraphPoint[] = []
  const lower: GraphPoint[] = []
  for (let index = 1; index < times.length; index += 1) {
    const cap = limit[indexAt(limit, times[index - 1])][1]
    const piece = aboveLimit([times[index - 1], valueAt(incoming, times[index - 1])], [times[index], valueAt(incoming, times[index])], cap)
    if (piece === null) continue
    upper.push(...piece)
    lower.push(...piece.map(([at]): GraphPoint => [at, cap]))
  }
  if (upper.length === 0) return ''
  return `${linePath([...upper, ...lower.reverse()], axis, max)}Z`
}

// 곧은 조각에서 한도 위에 있는 부분. 가로지르면 만나는 시각에서 자른다
function aboveLimit(a: GraphPoint, b: GraphPoint, cap: number): [GraphPoint, GraphPoint] | null {
  if (a[1] <= cap && b[1] <= cap) return null
  if (a[1] >= cap && b[1] >= cap) return [a, b]
  const crossing: GraphPoint = [a[0] + ((b[0] - a[0]) * (cap - a[1])) / (b[1] - a[1]), cap]
  return a[1] > cap ? [a, crossing] : [crossing, b]
}

// 그 시각에 있거나 바로 앞에 있는 점의 번호. 첫 점보다 앞이면 0
function indexAt(points: readonly GraphPoint[], at: number): number {
  let low = 0
  let high = points.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (points[middle][0] <= at) low = middle
    else high = middle - 1
  }
  return low
}

function valueAt(points: readonly GraphPoint[], at: number): number {
  const index = indexAt(points, at)
  const [time, value] = points[index]
  if (at <= time || index === points.length - 1) return value
  const [nextTime, nextValue] = points[index + 1]
  return value + ((nextValue - value) * (at - time)) / (nextTime - time)
}

function xOf(axis: GraphAxis, at: number): string {
  return coordinate(axisRatio(axis, at) * LANE_VIEW.width)
}

function yOf(value: number, max: number): string {
  const share = max > 0 ? Math.min(1, value / max) : 0
  return coordinate(LANE_INSET + (1 - share) * (LANE_VIEW.height - LANE_INSET * 2))
}

function coordinate(value: number): string {
  return String(Math.round(value * 100) / 100)
}
