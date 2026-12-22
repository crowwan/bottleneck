// 기록·아키텍처·지금 결과 → 그래프가 그릴 값 (SPEC-005 "그래프 띠"). React 를 모르는 순수 함수.
// 선(GraphData)의 "지금"은 마지막 점의 시각이고, 지금 선(GraphMarkerData)만 걸음마다의 시각을 따라간다.
// 그래서 선은 새 점이 들어오거나 올 모양이 바뀔 때만 새로 만든다(createGraphReader)
import { formatDuration, formatErrorRate } from '../display/format'
import { formatAmount } from '../display/tipFormat'
import { connectedSourcesOf, type Architecture, type SourceSettings } from '../sim/architecture'
import { SHAPE_CORNERS, sourceRateAt } from '../sim/shape'
import type { SimResult } from '../sim/step'
import { connectedLoadOf } from '../summary/summarize'
import type { GraphAxis, GraphData, GraphMarkerData, GraphPoint, GraphSpan } from './graphData'
import type { GraphHistory, HistoryPoint } from './history'

const TICK_CELLS = 5
// 가장 큰 값 위에 두는 여유
const HEADROOM = 1.2

// points 는 기록이 가진 점 모두(시험 길이만큼). 고른 요소의 선은 #117 이 picked 와 max 에 더한다
export function graphDataOf(architecture: Architecture, points: readonly HistoryPoint[]): GraphData {
  const { duration } = architecture
  const now = points.at(-1)?.at ?? 0
  const axis = axisAt(now, duration)
  const traffic = points.map(({ at, traffic }): GraphPoint => [at, traffic])
  const upcoming = upcomingOf(connectedSettingsOf(architecture), duration, now)
  const response = points.flatMap(({ at, responseTime }): GraphPoint[] => (responseTime === null ? [] : [[at, responseTime]]))
  return {
    axis,
    max: scaleOf(traffic, upcoming),
    traffic,
    upcoming,
    picked: null,
    response: { points: response, max: scaleOf(response), down: spansOf(points, ({ down }) => down) },
  }
}

// 지금 선과 이름표. 아직 돌지 않았으면 null.
// 축이 밀린 뒤에는 선이 마지막 점의 시각까지라, 초 사이의 지금 선이 그래프 밖으로 나가지 않게 축의 끝에서 멈춘다
export function nowMarkerOf(architecture: Architecture, result: SimResult, axis: GraphAxis): GraphMarkerData | null {
  if (result.time === 0) return null
  const { traffic, responseTime, errorRate } = connectedLoadOf(architecture, result)
  return {
    at: Math.min(result.time, axis.end),
    rate: [`초당 ${formatAmount(traffic)}`],
    response: responseText(responseTime, errorRate),
    down: result.firstDown !== null,
  }
}

// 기록을 읽어 그릴 값을 만든다. 기록과 올 모양(이어진 발생원의 설정·시험 길이)이 그대로면 앞의 객체를 그대로 준다
export function createGraphReader(history: GraphHistory): (architecture: Architecture) => GraphData {
  let last: { revision: number; duration: number; sources: readonly SourceSettings[]; data: GraphData } | null = null
  return (architecture) => {
    const revision = history.getRevision()
    const { duration } = architecture
    const sources = connectedSettingsOf(architecture)
    if (last?.revision === revision && last.duration === duration && sameItems(last.sources, sources)) return last.data
    last = { revision, duration, sources, data: graphDataOf(architecture, history.readPoints(0, Infinity)) }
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

// 올 모양: 발생원들의 합을 지금부터 시험 길이까지. 꺾이는 시각 사이는 곧은 선이라 양 끝만 있으면 된다
function upcomingOf(sources: readonly SourceSettings[], duration: number, now: number): GraphPoint[] {
  if (now >= duration) return []
  const rateAt = (time: number) => sources.reduce((sum, settings) => sum + sourceRateAt(settings, duration, time), 0)
  const cuts = [now, ...SHAPE_CORNERS.map((corner) => corner * duration).filter((time) => time > now), duration]
  const points: GraphPoint[] = [[now, rateAt(now)]]
  for (let index = 1; index < cuts.length; index += 1) {
    const [from, to] = [cuts[index - 1], cuts[index]]
    const start = rateAt(from)
    // 뛰기 바로 앞의 값: 경계의 시각은 뒤 구간의 값이라, 가운데 값에서 곧게 이어 구한다
    const before = start + (rateAt((from + to) / 2) - start) * 2
    const after = rateAt(to)
    points.push([to, before])
    if (isJump(before, after)) points.push([to, after])
  }
  return points
}

// 부동소수 오차를 뜀으로 보지 않는다
function isJump(before: number, after: number): boolean {
  return Math.abs(after - before) > Math.max(before, after) * 1e-9
}

// 세로 눈금의 끝: 보이는 값 가운데 가장 큰 것에 여유를 더한 값. 모두 0 이거나 점이 없으면 0
function scaleOf(...lines: ReadonlyArray<readonly GraphPoint[]>): number {
  return Math.max(0, ...lines.flat().map(([, value]) => value)) * HEADROOM
}

// 조건에 맞는 점이 이어진 구간들. 그친 시각은 맞지 않는 첫 점이고, 그치지 않았으면 마지막 점이다
function spansOf(points: readonly HistoryPoint[], matches: (point: HistoryPoint) => boolean): GraphSpan[] {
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

// 위 줄 요약과 같은 값·표기(보내는 요청이 없으면 "—"). 오류가 없으면 오류율을 적지 않는다
function responseText(responseTime: number | null, errorRate: number | null): string {
  if (responseTime === null) return '응답 —'
  const response = `응답 ${formatDuration(responseTime)}`
  return errorRate ? `${response} · 오류 ${formatErrorRate(errorRate)}` : response
}
