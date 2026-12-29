// 기록·아키텍처·지금 결과 → 그래프가 그릴 값 (SPEC-005 "그래프 띠", SPEC-014 "그래프"). React 를 모르는 순수 함수.
// 기록 하나에서 둘을 만든다: 시험 전체(overview…)와 고른 요소(element…). 둘의 시간 축은 같다.
// 선의 "지금"은 마지막 점의 시각이고, 지금 선(GraphMarkerData)만 걸음마다의 시각을 따라간다.
// 그래서 선은 새 점이 들어오거나 올 모양이 바뀔 때만 새로 만든다(create…Reader)
import { formatDuration, formatErrorRate, perSecond } from '../display/format'
import { K8S_WORDS } from '../display/k8sWords'
import { formatAmount, formatWhole } from '../display/tipFormat'
import { getLanguage, type Language } from '../language/language'
import { graphWords } from '../language/words/graph'
import { connectedSourcesOf, connectionMode, regionIdOf, type Architecture, type Kind, type SimElement, type SourceSettings } from '../sim/architecture'
import { failoverMomentsOf, type HealthCheck, type Outage } from '../sim/failover'
import { isDeployment } from '../sim/products'
import { SHAPE_CORNERS, sourceRateAt } from '../sim/shape'
import type { SimResult } from '../sim/step'
import { connectedLoadOf } from '../summary/summarize'
import { axisRatio, nodeUpPlace } from './geometry'
import type { BehindTime, ElementData, GraphAxis, GraphMarkerData, GraphNodeUp, GraphPoint, GraphSpan, LabelLine, OutageData, OutageMark, OverviewData, PickedLines } from './graphData'
import type { ElementPoint, GraphHistory, HistoryPoint, NodeUp } from './history'
import { plannedStartOf, rolloutDataOf } from './rolloutBand'

const TICK_CELLS = 5
// 가장 큰 값 위에 두는 여유
const HEADROOM = 1.2
// 값이 없는 자리. 위 줄 요약의 "—" 와 같다
const NO_VALUE = '—'

// 전체의 이름표에 선의 이름을 붙이는가. 범례가 있는 좁은 화면의 띠는 붙이지 않고 값만 적는다
type LabelOptions = { readonly named: boolean }
const VALUES_ONLY: LabelOptions = { named: false }

// 그 양이 이미 전체의 트래픽이라 요소 그래프가 없는 종류: 발생원, 그 요청을 나누기만 하는 Route 53(SPEC-019)
const GRAPHLESS_KINDS: ReadonlySet<Kind> = new Set(['source', 'dns'])

// 요소 그래프를 그릴 고른 요소. 고른 것이 없거나 그래프가 없는 종류면 null
export function pickedElementOf({ elements }: Architecture, pickedId: string | null): SimElement | null {
  const picked = elements.find(({ id }) => id === pickedId)
  return picked === undefined || GRAPHLESS_KINDS.has(picked.kind) ? null : picked
}

// 못 따라간 동안의 길이(SPEC-008). 처리 한도가 있는 요소에만 있다(큐와 한도 없는 요소는 못 따라간다는 말이 없다).
// 큐에서 꺼내기만 하는 컴퓨트도 없다: 꺼낸 양은 처리 한도를 넘지 않아, 큐에 아무리 쌓여도 "없음"이라 잘 따라간 것으로 읽힌다
export function behindTimeOf(architecture: Architecture, history: GraphHistory, picked: SimElement, hasLimit: boolean): BehindTime | null {
  if (picked.kind === 'queue' || !hasLimit || onlyDequeues(architecture, picked)) return null
  const past = history.readPrevious(picked.id)
  return { now: behindSecondsOf(history.readElement(picked.id, 0, Infinity)), previous: past.length === 0 ? null : behindSecondsOf(past) }
}

// 들어오는 연결이 있고 모두 큐에서 꺼내는 것인가
function onlyDequeues({ elements, connections }: Architecture, { id, kind }: SimElement): boolean {
  const froms = new Set(connections.filter(({ to }) => to === id).map(({ from }) => from))
  const upstreams = elements.filter((element) => froms.has(element.id))
  return upstreams.length > 0 && upstreams.every((upstream) => connectionMode(upstream.kind, kind) === 'dequeue')
}

// points 는 기록이 가진 것 모두(시험 길이만큼)
export function overviewDataOf(architecture: Architecture, points: readonly HistoryPoint[]): OverviewData {
  const { duration } = architecture
  const now = points.at(-1)?.at ?? 0
  const traffic = points.map(({ at, traffic }): GraphPoint => [at, traffic])
  const upcoming = upcomingOf(connectedSettingsOf(architecture), duration, now)
  const response = responseLinesOf(points)
  const axis = axisAt(now, duration)
  const outage = outageDataOf(architecture, points.length > 0, axis.end)
  return {
    axis,
    max: scaleOf(traffic, upcoming),
    traffic,
    upcoming,
    response: { lines: response, max: scaleOf(...response), down: spansOf(points, ({ down }) => down) },
    ...(outage === null ? {} : { outage }),
  }
}

// 리전의 장애(SPEC-020)의 구간과 세로선. 장애와 상태 확인의 값에서 바로 나와 돌리기 전에도 구간을 안다. 세로선은 도는 동안에만, 그 리전으로 나누는 Route 53 의 것이 선다.
// end 는 축의 끝: 시험 길이이고, 그 뒤로 이어 돌면 지금이라 그때까지 일어난 것도 선다. 장애를 건 리전이 없으면 null
function outageDataOf(architecture: Architecture, ran: boolean, end: number): OutageData | null {
  const outages = architecture.regions.flatMap(({ id, outage }) => (outage === undefined ? [] : [{ id, outage }]))
  if (outages.length === 0) return null
  const checks = regionChecksOf(architecture)
  return {
    spans: outages.map(({ outage: { start, length } }) => ({ from: start, to: length === null ? Infinity : start + length })),
    marks: ran ? outages.flatMap(({ id, outage }) => checks.filter(({ region }) => region === id).flatMap(({ check }) => outageMarksOf(outage, check, end))) : [],
  }
}

function outageMarksOf(outage: Outage, check: HealthCheck, end: number): OutageMark[] {
  const { unhealthy, shifted, healthy, returned } = failoverMomentsOf(outage, check, end)
  const checks = check.threshold
  return [
    ...(unhealthy === null ? [] : [{ kind: 'judged', at: unhealthy, checks } as const]),
    ...(shifted === null ? [] : [{ kind: 'moved', at: shifted } as const]),
    ...(healthy === null ? [] : [{ kind: 'healthy', at: healthy, checks } as const]),
    ...(returned === null ? [] : [{ kind: 'returned', at: returned } as const]),
  ]
}

// Route 53 이 나누는 리전마다의 상태 확인
function regionChecksOf({ elements, connections }: Architecture): { readonly region: string; readonly check: HealthCheck }[] {
  const elementOf = new Map(elements.map((element) => [element.id, element]))
  return connections.flatMap(({ from, to }) => {
    const [dns, target] = [elementOf.get(from), elementOf.get(to)]
    const region = target && regionIdOf(target)
    return dns?.kind === 'dns' && region ? [{ region, check: dns.settings.healthCheck }] : []
  })
}

// 이것들이 그대로면 장애의 구간과 세로선도 그대로다. 장애를 건 리전이 없으면 빈 목록
function outageSourcesOf(architecture: Architecture): readonly unknown[] {
  const outages = architecture.regions.flatMap(({ id, outage }) => (outage === undefined ? [] : [id, outage]))
  return outages.length === 0 ? [] : [...outages, ...regionChecksOf(architecture).flatMap(({ region, check }) => [region, check])]
}

// now 는 기록의 마지막 시각. pickedPoints 와 previousPoints 는 고른 요소의 지금 시험과 앞 시험의 점, nodeUps 는 클러스터의 노드가 뜬 시각(Deployment 일 때)
export function elementDataOf(
  duration: number,
  now: number,
  picked: SimElement,
  pickedPoints: readonly ElementPoint[],
  nodeUps: readonly NodeUp[] = [],
  previousPoints: readonly ElementPoint[] = [],
): ElementData {
  const axis = axisAt(now, duration)
  const previous = previousLineOf(picked, previousPoints, axis)
  return { axis, picked: pickedLinesOf(picked, pickedPoints, previous), nodeUps: labeledNodeUps(nodeUps, axis), previous }
}

// 지금 선과 이름표. 아직 돌지 않았으면 null. 이름을 붙이면 트래픽의 값은 적지 않는다(발생원의 블록과 조작 조각에 있다, SPEC-014 "글자의 위계와 되풀이")
export function overviewNowOf(architecture: Architecture, result: SimResult, axis: GraphAxis, { named } = VALUES_ONLY): GraphMarkerData | null {
  if (result.time === 0) return null
  const { traffic, responseTime, errorRate } = connectedLoadOf(architecture, result)
  const words = graphWords()
  const names: readonly LabelLine[] = [{ line: 'traffic', text: words.traffic }, ...(result.time < architecture.duration ? [{ line: 'upcoming', text: words.upcoming } as const] : [])]
  return {
    at: insideAxis(result.time, axis),
    rate: named ? names : [{ text: trafficText(traffic) }],
    response: responseText(responseTime, errorRate),
    down: result.firstDown !== null,
  }
}

// 포인터를 올린 자리(축의 비율)의 선과 이름표. 기록이 초마다라 선은 정수 초에 선다.
// 지난 시각은 기록의 그 초 값, 지나지 않은 시각은 올 모양의 값만이다
export function overviewPointerOf(architecture: Architecture, history: GraphHistory, axis: GraphAxis, ratio: number, { named } = VALUES_ONLY): GraphMarkerData {
  const words = graphWords()
  const at = secondAt(axis, ratio)
  const point = pastPointAt(history, at)
  if (point === null) {
    const text = trafficText(trafficRateAt(connectedSettingsOf(architecture), architecture.duration, at))
    return { at, rate: [named ? { line: 'upcoming', text: words.named(words.upcoming, text) } : { text }], response: null, down: false }
  }
  const text = trafficText(point.traffic)
  return {
    at: point.at,
    rate: [named ? { line: 'traffic', text: words.named(words.traffic, text) } : { text }],
    response: responseText(point.responseTime, point.errorRate),
    down: point.down,
  }
}

// 요소 그래프의 지금 선과 그린 선의 이름. 값은 카드의 "지금"에 있어 적지 않는다(SPEC-014 "글자의 위계와 되풀이")
export function elementNowOf(time: number, { axis, picked, previous }: ElementData): GraphMarkerData | null {
  if (time === 0) return null
  const words = graphWords()
  const lines: LabelLine[] = picked.kind === 'queue' ? [{ line: 'waiting', text: words.piled }] : [{ line: 'incoming', text: words.incoming }]
  if (picked.kind === 'load' && picked.limit.length > 0) lines.push({ line: 'limit', text: words.capacity })
  if (previous) lines.push({ line: 'previous', text: words.previous })
  return { at: insideAxis(time, axis), rate: lines, response: null, down: false }
}

// 요소 그래프의 포인터 선과 그때의 값. 값이 없는 시각(지나지 않음, 놓기 전)이면 "—"
export function elementPointerOf(history: GraphHistory, axis: GraphAxis, ratio: number, picked: SimElement): GraphMarkerData {
  const second = secondAt(axis, ratio)
  const at = pastPointAt(history, second)?.at
  const values = at === undefined ? undefined : history.readElement(picked.id, at, at).at(0)
  return { at: at ?? second, rate: pickedText(picked, values), response: null, down: false }
}

// 기록을 읽어 시험 전체의 그릴 값을 만든다. 기록과 올 모양(이어진 발생원의 설정·시험 길이), 장애가 그대로면 앞의 객체를 그대로 준다.
// 그래프 판과 작은 그래프가 하나를 같이 쓴다
export function createOverviewReader(history: GraphHistory): (architecture: Architecture) => OverviewData {
  let last: { revision: number; duration: number; sources: readonly unknown[]; data: OverviewData } | null = null
  return (architecture) => {
    const revision = history.getRevision()
    const { duration } = architecture
    const sources = [...connectedSettingsOf(architecture), ...outageSourcesOf(architecture)]
    if (last?.revision === revision && last.duration === duration && sameItems(last.sources, sources)) return last.data
    last = { revision, duration, sources, data: overviewDataOf(architecture, history.readPoints(0, Infinity)) }
    return last.data
  }
}

// 기록을 읽어 고른 요소의 그릴 값을 만든다. 노드가 뜬 시각의 글자가 들어 언어도 본다. 기록·시험 길이·고른 요소·적어 둔 배포의 시작·언어가 그대로면 앞의 객체를 그대로 준다
export function createElementReader(history: GraphHistory): (architecture: Architecture, picked: SimElement) => ElementData {
  let last: { revision: number; duration: number; pickedId: string; region: string | null; start: number | null; language: Language; data: ElementData } | null = null
  return ({ duration }, picked) => {
    const revision = history.getRevision()
    const pickedId = picked.id
    const language = getLanguage()
    const region = isDeployment(picked) ? picked.region : null // 노드를 볼 리전. 고른 채 제품을 바꾸면 달라진다
    const start = plannedStartOf(picked)
    if (last?.revision === revision && last.duration === duration && last.pickedId === pickedId && last.region === region && last.start === start && last.language === language) return last.data
    const now = history.readPoints(0, Infinity).at(-1)?.at ?? 0
    const nodeUps = region !== null ? history.readNodeUps(region, 0, Infinity) : []
    const data = elementDataOf(duration, now, picked, history.readElement(pickedId, 0, Infinity), nodeUps, history.readPrevious(pickedId))
    last = { revision, duration, pickedId, region, start, language, data: { ...data, rollout: rolloutDataOf(history.readRollouts(pickedId), start, now) } }
    return last.data
  }
}

// 축이 밀린 뒤에는 선이 마지막 점의 시각까지라, 초 사이의 지금 선이 그래프 밖으로 나가지 않게 축의 끝에서 멈춘다
function insideAxis(time: number, { end }: GraphAxis): number {
  return Math.min(time, end)
}

function secondAt({ start, end }: GraphAxis, ratio: number): number {
  return Math.round(start + ratio * (end - start))
}

// 그 초의 점. 없으면(건너뛴 초) 바로 앞의 점, 첫 점보다 앞이면(0:00) 첫 점이다. 지나지 않은 시각이면 null
function pastPointAt(history: GraphHistory, at: number): HistoryPoint | null {
  const next = history.readPoints(at, Infinity).at(0)
  return next === undefined ? null : (history.readPoints(0, at).at(-1) ?? next)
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

// 고른 요소의 선. 눈금은 앞 시험의 선도 담는다
function pickedLinesOf({ kind }: SimElement, points: readonly ElementPoint[], previous: readonly GraphPoint[] = []): PickedLines {
  if (kind === 'queue') {
    const waiting = waitingOf(points)
    return { kind: 'queue', max: scaleOf(waiting, previous), waiting }
  }
  const incoming = points.map(({ at, incoming }): GraphPoint => [at, incoming])
  const limit = limitOf(points)
  return { kind: 'load', max: scaleOf(incoming, limit, previous), incoming, limit, behind: behindSpansOf(points) }
}

// 앞 시험의 선(SPEC-008): 처리 한도, 큐면 쌓인 것. 지금 축에 드는 점만 — 보이지 않는 값이 눈금을 키우지 않는다. 그릴 점이 없으면 undefined
function previousLineOf({ kind }: SimElement, points: readonly ElementPoint[], { start, end }: GraphAxis): readonly GraphPoint[] | undefined {
  const line = (kind === 'queue' ? waitingOf(points) : limitOf(points)).filter(([at]) => at >= start && at <= end)
  return line.length === 0 ? undefined : line
}

function waitingOf(points: readonly ElementPoint[]): GraphPoint[] {
  return points.map(({ at, queue }) => [at, queue])
}

// 처리 한도는 한도가 있던 때의 점만 있다
function limitOf(points: readonly ElementPoint[]): GraphPoint[] {
  return points.flatMap(({ at, capacity }): GraphPoint[] => (capacity === null ? [] : [[at, capacity]]))
}

// 못 따라간 동안: 들어오는 양이 처리 한도를 넘은 구간들. 그래프의 면과 그 아래의 길이가 같은 것을 쓴다
function behindSpansOf(points: readonly ElementPoint[]): GraphSpan[] {
  return spansOf(points, ({ incoming, capacity }) => capacity !== null && isOver(incoming, capacity))
}

function behindSecondsOf(points: readonly ElementPoint[]): number {
  return behindSpansOf(points).reduce((sum, { from, to }) => sum + (to - from), 0)
}

// 노드가 뜬 시각의 표시. 글자를 놓을 자리가 앞에 적은 글자와 겹치면 글자 없이 선만
function labeledNodeUps(nodeUps: readonly NodeUp[], axis: GraphAxis): GraphNodeUp[] {
  let filled = -Infinity // 앞에 적은 글자의 오른쪽 끝(축의 비율)
  return nodeUps.map(({ at, number }) => {
    const { side, from, to } = nodeUpPlace(axisRatio(axis, at), number)
    if (from < filled) return { at, label: null, side }
    filled = to
    return { at, label: graphWords().nodeUp(number), side }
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
  return perSecond(formatAmount(rate))
}

// 고른 요소의 포인터 이름표: 큐는 쌓인 것, 나머지는 들어오는 양과 (있으면) 처리 한도, 컴퓨트면 개수(EKS 는 파드)와 뜨는 중인 개수.
// 자리 없는 파드가 있으면 셋째 줄이다. 둘째 줄에 이으면 카드의 폭을 넘고, 이 수에는 위 끝이 없다(100만도 된다)
function pickedText({ kind }: SimElement, values: ElementPoint | undefined): LabelLine[] {
  const words = graphWords()
  if (kind === 'queue') return [{ line: 'waiting', text: words.named(words.piled, values ? formatWhole(values.queue) : NO_VALUE) }]
  if (values === undefined) return [{ line: 'incoming', text: words.named(words.incoming, NO_VALUE) }]
  const incoming: LabelLine = { line: 'incoming', text: words.named(words.incoming, trafficText(values.incoming)) }
  const limit = values.capacity === null ? [] : [words.named(words.capacity, formatAmount(values.capacity))]
  const count = values.count === null ? [] : [words.named(values.unplaced === null ? words.count : words.pods, `${formatWhole(values.count)}${values.starting ? `+${formatWhole(values.starting)}` : ''}`)]
  const detail: LabelLine = { line: limit.length > 0 ? 'limit' : undefined, text: [...limit, ...count].join(' · ') }
  const unplaced = values.unplaced ? [{ text: `${K8S_WORDS.pending.word} ${formatWhole(values.unplaced)}` }] : []
  return [incoming, ...(detail.text === '' ? [] : [detail]), ...unplaced]
}

// 위 줄 요약과 같은 값·표기(보내는 요청이 없으면 "—"). 오류가 없으면 오류율을 적지 않는다
function responseText(responseTime: number | null, errorRate: number | null): string {
  const words = graphWords()
  if (responseTime === null) return words.response(NO_VALUE)
  const response = words.response(formatDuration(responseTime))
  return errorRate ? `${response} · ${words.errors(formatErrorRate(errorRate))}` : response
}
