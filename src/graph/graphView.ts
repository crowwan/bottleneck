// 기록·아키텍처·지금 결과 → 그래프가 그릴 값 (SPEC-005 "그래프 띠"). React 를 모르는 순수 함수.
// 선(GraphData)의 "지금"은 마지막 점의 시각이고, 지금 선(GraphMarkerData)만 걸음마다의 시각을 따라간다.
// 그래서 선은 새 점이 들어오거나 올 모양이 바뀔 때만 새로 만든다(createGraphReader)
import { formatDuration, formatErrorRate } from '../display/format'
import { formatAmount, formatWhole } from '../display/tipFormat'
import { connectedSourcesOf, type Architecture, type SimElement, type SourceSettings } from '../sim/architecture'
import { SHAPE_CORNERS, sourceRateAt } from '../sim/shape'
import type { SimResult } from '../sim/step'
import { connectedLoadOf } from '../summary/summarize'
import { axisRatio, nodeUpPlace } from './geometry'
import type { GraphAxis, GraphData, GraphMarkerData, GraphNodeUp, GraphPoint, GraphSpan, LegendItem, PickedLines } from './graphData'
import { elementValuesOf, type ElementPoint, type GraphHistory, type HistoryPoint, type NodeUp } from './history'

const TICK_CELLS = 5
// 가장 큰 값 위에 두는 여유
const HEADROOM = 1.2
// 값이 없는 자리. 위 줄 요약의 "—" 와 같다
const NO_VALUE = '—'

const TRAFFIC_LEGEND: readonly LegendItem[] = [
  { line: 'traffic', label: '트래픽' },
  { line: 'upcoming', label: '올 모양' },
]

// 고른 요소가 이름표에 내는 값. 기록의 점과 지금 결과가 모두 이 모양이다
type PickedValues = Omit<ElementPoint, 'at'>

// 선을 더 그릴 고른 요소. 고른 것이 없거나 발생원이면 null(발생원의 양은 이미 트래픽이다)
export function pickedElementOf({ elements }: Architecture, pickedId: string | null): SimElement | null {
  const picked = elements.find(({ id }) => id === pickedId)
  return picked === undefined || picked.kind === 'source' ? null : picked
}

// 범례: 고른 것에 따라 그리는 선만. hasLimit 은 고른 요소에 처리 한도가 있는가(큐면 보지 않는다)
export function legendOf(picked: SimElement | null, hasLimit: boolean): readonly LegendItem[] {
  if (picked === null) return TRAFFIC_LEGEND
  if (picked.kind === 'queue') return [...TRAFFIC_LEGEND, { line: 'waiting', label: '쌓인 것' }]
  const incoming: LegendItem = { line: 'incoming', label: '들어오는 양' }
  if (!hasLimit) return [...TRAFFIC_LEGEND, incoming]
  return [...TRAFFIC_LEGEND, incoming, { line: 'limit', label: '처리 한도' }, { line: 'behind', label: '못 따라간 동안' }]
}

// points·pickedPoints·pickedNodeUps 는 기록이 가진 것 모두(시험 길이만큼). 뒤의 둘은 고른 요소(picked)의 것이다
export function graphDataOf(
  architecture: Architecture,
  points: readonly HistoryPoint[],
  picked: SimElement | null = null,
  pickedPoints: readonly ElementPoint[] = [],
  pickedNodeUps: readonly NodeUp[] = [],
): GraphData {
  const { duration } = architecture
  const now = points.at(-1)?.at ?? 0
  const axis = axisAt(now, duration)
  const traffic = points.map(({ at, traffic }): GraphPoint => [at, traffic])
  const upcoming = upcomingOf(connectedSettingsOf(architecture), duration, now)
  const lines = picked && pickedLinesOf(picked, pickedPoints)
  const response = responseLinesOf(points)
  return {
    axis,
    max: lines?.kind === 'load' ? scaleOf(traffic, upcoming, lines.incoming, lines.limit) : scaleOf(traffic, upcoming),
    traffic,
    upcoming,
    picked: lines,
    response: { lines: response, max: scaleOf(...response), down: spansOf(points, ({ down }) => down) },
    nodeUps: labeledNodeUps(pickedNodeUps, axis),
  }
}

// 지금 선과 이름표. 아직 돌지 않았으면 null.
// 축이 밀린 뒤에는 선이 마지막 점의 시각까지라, 초 사이의 지금 선이 그래프 밖으로 나가지 않게 축의 끝에서 멈춘다
export function nowMarkerOf(architecture: Architecture, result: SimResult, axis: GraphAxis, picked: SimElement | null = null): GraphMarkerData | null {
  if (result.time === 0) return null
  const { traffic, responseTime, errorRate } = connectedLoadOf(architecture, result)
  const element = picked ? result.elements.get(picked.id) : undefined
  return {
    at: Math.min(result.time, axis.end),
    rate: picked ? pickedText(picked, element && elementValuesOf(element)) : [trafficText(traffic)],
    response: responseText(responseTime, errorRate),
    down: result.firstDown !== null,
  }
}

// 포인터를 올린 자리(축의 비율)의 선과 이름표. 기록이 초마다라 선은 정수 초에 선다.
// 지난 시각은 기록의 그 초 값, 지나지 않은 시각은 올 모양의 값만이다
export function pointerMarkerOf(architecture: Architecture, history: GraphHistory, axis: GraphAxis, ratio: number, picked: SimElement | null): GraphMarkerData {
  const at = Math.round(axis.start + ratio * (axis.end - axis.start))
  const next = history.readPoints(at, Infinity).at(0)
  if (next === undefined) {
    const rate = trafficRateAt(connectedSettingsOf(architecture), architecture.duration, at)
    return { at, rate: [trafficText(rate)], response: null, down: false }
  }
  // 그 초의 점이 없으면(건너뛴 초) 바로 앞의 점, 첫 점보다 앞이면(0:00) 첫 점이다
  const point = history.readPoints(0, at).at(-1) ?? next
  return {
    at: point.at,
    rate: picked ? pickedText(picked, history.readElement(picked.id, point.at, point.at).at(0)) : [trafficText(point.traffic)],
    response: responseText(point.responseTime, point.errorRate),
    down: point.down,
  }
}

// 기록을 읽어 그릴 값을 만든다. 기록·올 모양(이어진 발생원의 설정·시험 길이)·고른 요소가 그대로면 앞의 객체를 그대로 준다
export function createGraphReader(history: GraphHistory): (architecture: Architecture, picked?: SimElement | null) => GraphData {
  let last: { revision: number; duration: number; sources: readonly SourceSettings[]; pickedId: string | null; data: GraphData } | null = null
  return (architecture, picked = null) => {
    const revision = history.getRevision()
    const { duration } = architecture
    const sources = connectedSettingsOf(architecture)
    const pickedId = picked?.id ?? null
    if (last?.revision === revision && last.duration === duration && last.pickedId === pickedId && sameItems(last.sources, sources)) return last.data
    const pickedPoints = pickedId === null ? [] : history.readElement(pickedId, 0, Infinity)
    const pickedNodeUps = pickedId === null ? [] : history.readNodeUps(pickedId, 0, Infinity)
    const data = graphDataOf(architecture, history.readPoints(0, Infinity), picked, pickedPoints, pickedNodeUps)
    last = { revision, duration, sources, pickedId, data }
    return last.data
  }
}

function connectedSettingsOf(architecture: Architecture): SourceSettings[] {
  return connectedSourcesOf(architecture).map(({ settings }) => settings)
}

function sameItems<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index])
}

// 0 ~ 시험 길이. 넘어 돌면 지금이 오른쪽 끝이 되게 밀린다. 눈금은 길이의 5분의 1 마다의 시각
function axisAt(now: number, duration: number): GraphAxis {
  const end = Math.max(now, duration)
  const start = end - duration
  const gap = duration / TICK_CELLS
  const ticks: number[] = []
  for (let at = Math.ceil(start / gap) * gap; at <= end; at += gap) ticks.push(at)
  return { start, end, ticks }
}

// 고른 요소의 선. 처리 한도는 한도가 있던 때의 점만 있다
function pickedLinesOf({ kind }: SimElement, points: readonly ElementPoint[]): PickedLines {
  if (kind === 'queue') {
    const waiting = points.map(({ at, queue }): GraphPoint => [at, queue])
    return { kind: 'queue', waiting, max: scaleOf(waiting) }
  }
  return {
    kind: 'load',
    incoming: points.map(({ at, incoming }): GraphPoint => [at, incoming]),
    limit: points.flatMap(({ at, capacity }): GraphPoint[] => (capacity === null ? [] : [[at, capacity]])),
    behind: spansOf(points, ({ incoming, capacity }) => capacity !== null && isOver(incoming, capacity)),
  }
}

// 노드가 뜬 시각의 표시. 글자를 놓을 자리가 앞에 적은 글자와 겹치면 글자 없이 선만
function labeledNodeUps(nodeUps: readonly NodeUp[], axis: GraphAxis): GraphNodeUp[] {
  let filled = -Infinity // 앞에 적은 글자의 오른쪽 끝(축의 비율)
  return nodeUps.map(({ at, number }) => {
    const { side, from, to } = nodeUpPlace(axisRatio(axis, at), number)
    if (from < filled) return { at, label: null, side }
    filled = to
    return { at, label: `노드 ${number}`, side }
  })
}

// 응답 시간의 선. 보내는 요청이 없어 값이 없는 때에서 끊는다(이으면 없던 응답 시간이 있었던 것처럼 보인다)
function responseLinesOf(points: readonly HistoryPoint[]): GraphPoint[][] {
  const lines: GraphPoint[][] = []
  let line: GraphPoint[] | null = null
  for (const { at, responseTime } of points) {
    if (responseTime === null) {
      line = null
    } else if (line === null) {
      line = [[at, responseTime]]
      lines.push(line)
    } else {
      line.push([at, responseTime])
    }
  }
  return lines
}

// 발생원들이 그 시각에 보내는 양의 합
function trafficRateAt(sources: readonly SourceSettings[], duration: number, time: number): number {
  return sources.reduce((sum, settings) => sum + sourceRateAt(settings, duration, time), 0)
}

// 올 모양: 발생원들의 합을 지금부터 시험 길이까지. 꺾이는 시각 사이는 곧은 선이라 양 끝만 있으면 된다
function upcomingOf(sources: readonly SourceSettings[], duration: number, now: number): GraphPoint[] {
  if (now >= duration) return []
  const rateAt = (time: number) => trafficRateAt(sources, duration, time)
  const cuts = [now, ...SHAPE_CORNERS.map((corner) => corner * duration).filter((time) => time > now), duration]
  const points: GraphPoint[] = [[now, rateAt(now)]]
  for (let index = 1; index < cuts.length; index += 1) {
    const [from, to] = [cuts[index - 1], cuts[index]]
    const start = rateAt(from)
    // 뛰기 바로 앞의 값: 경계의 시각은 뒤 구간의 값이라, 가운데 값에서 곧게 이어 구한다
    const before = start + (rateAt((from + to) / 2) - start) * 2
    const after = rateAt(to)
    points.push([to, before])
    if (isOver(before, after) || isOver(after, before)) points.push([to, after])
  }
  return points
}

// value 가 base 보다 큰가. 부동소수 오차만큼 큰 것은 같다고 본다(뜀, 못 따라간 동안)
function isOver(value: number, base: number): boolean {
  return value - base > Math.max(value, base) * 1e-9
}

// 세로 눈금의 끝: 보이는 값 가운데 가장 큰 것에 여유를 더한 값. 모두 0 이거나 점이 없으면 0
function scaleOf(...lines: ReadonlyArray<readonly GraphPoint[]>): number {
  return Math.max(0, ...lines.flat().map(([, value]) => value)) * HEADROOM
}

// 조건에 맞는 점이 이어진 구간들. 그친 시각은 맞지 않는 첫 점이고, 그치지 않았으면 마지막 점이다
function spansOf<T extends { readonly at: number }>(points: readonly T[], matches: (point: T) => boolean): GraphSpan[] {
  const spans: GraphSpan[] = []
  let from: number | null = null
  for (const point of points) {
    if (matches(point)) {
      from ??= point.at
    } else if (from !== null) {
      spans.push({ from, to: point.at })
      from = null
    }
  }
  const last = points.at(-1)
  if (from !== null && last) spans.push({ from, to: last.at })
  return spans
}

function trafficText(rate: number): string {
  return `초당 ${formatAmount(rate)}`
}

// 고른 요소의 이름표: 큐는 쌓인 것, 나머지는 들어오는 양과 (있으면) 처리 한도, 컴퓨트면 개수(EKS 는 파드)와 뜨는 중인 개수.
// 자리 없는 파드가 있으면 셋째 줄이다. 둘째 줄에 이으면 짧은 그래프의 반을 넘고, 이 수에는 위 끝이 없다(100만도 된다).
// 그때의 값이 없으면(놓기 전의 시각, 놓고 아직 돌지 않음) "—"
function pickedText({ kind }: SimElement, values: PickedValues | undefined): string[] {
  if (kind === 'queue') return [`쌓임 ${values ? formatWhole(values.queue) : NO_VALUE}`]
  if (values === undefined) return [`초당 ${NO_VALUE}`]
  const incoming = trafficText(values.incoming)
  const limit = values.capacity === null ? [] : [`처리 한도 ${formatAmount(values.capacity)}`]
  const count = values.count === null ? [] : [`${values.unplaced === null ? '개수' : '파드'} ${formatWhole(values.count)}${values.starting ? `+${formatWhole(values.starting)}` : ''}`]
  const detail = [...limit, ...count].join(' · ')
  const unplaced = values.unplaced ? [`자리 없음 ${formatWhole(values.unplaced)}`] : []
  return [incoming, ...(detail === '' ? [] : [detail]), ...unplaced]
}

// 위 줄 요약과 같은 값·표기(보내는 요청이 없으면 "—"). 오류가 없으면 오류율을 적지 않는다
function responseText(responseTime: number | null, errorRate: number | null): string {
  if (responseTime === null) return `응답 ${NO_VALUE}`
  const response = `응답 ${formatDuration(responseTime)}`
  return errorRate ? `${response} · 오류 ${formatErrorRate(errorRate)}` : response
}
