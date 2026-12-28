// 바꾼 흔적 (SPEC-015 "바꾼 흔적"): 고치기 전과 뒤의 결과를 견줘 길과 막대에 남길 "전의 것"을 구한다. 순수 함수다.
// 언제 견주고 언제 지우는지는 src/canvas/traceStore.ts
import type { SimLoop } from '../loop/simLoop'
import { USER_LOCATIONS, type Architecture, type Connection, type SimElement } from '../sim/architecture'
import { timedValuesChanged } from '../sim/outage'
import { blocksOf } from './blocks'
import { perSecond } from './format'
import { amountsOf, roadWidthOf } from './road'
import { runsSame } from './runsSame'
import { formatAmount } from './tipFormat'

const MIN_SHARE = 0.1 // 전의 양의 10%
const MIN_AMOUNT = 1 // 초당 1
const MIN_USAGE_POINTS = 10 // 막대의 %p
const MAX_LABELS = 3

export type Traces = {
  readonly roads: ReadonlyMap<string, RoadTrace> // 달라진 연결마다
  readonly gone: readonly GoneRoad[] // 없어진 연결
  readonly usages: ReadonlyMap<string, number> // 막대가 달라진 블록마다 전의 값(1 이 막대의 끝, 넘을 수 있다)
}

export type RoadTrace = {
  readonly width: number | null // 전의 굵기. 흐르지 않았으면 null = 가는 선
  readonly label?: TraceText // 가장 크게 달라진 셋에만
}

// 이름표의 두 줄: "초당 500" / "→ 150"
export type TraceText = { readonly before: string; readonly after: string }

export type GoneRoad = {
  readonly id: string
  readonly width: number | null
  readonly from: SimElement // 전의 두 끝. 그 뒤에 옮기거나 지워도 자리는 전의 것이다
  readonly to: SimElement
}

export const NO_TRACES: Traces = { roads: new Map(), gone: [], usages: new Map() }

// 견줄 한쪽: 그 구성으로 한 걸음 간 결과에서 읽은 것
export type Snapshot = {
  readonly architecture: Architecture
  readonly amounts: ReadonlyMap<string, number> // 연결마다의 양
  readonly usages: ReadonlyMap<string, number | null> // 블록마다 막대의 값
}

// 양은 대기열이 비어 있었다고 보고 센다: 막혀 있던 것이 풀린 첫 걸음에는 쌓인 것이 한꺼번에 흘러, 줄어든 길이 늘어난 것으로 보인다.
// 막대는 화면에 있던 것을 남기므로 있는 그대로다
export function snapshotOf(loop: SimLoop): Snapshot {
  const architecture = loop.getArchitecture()
  const blocks = blocksOf(architecture, loop.getNextResult())
  return {
    architecture,
    amounts: amountsOf(architecture, loop.getNextResultWithoutWaiting()),
    usages: new Map([...blocks].map(([id, block]) => [id, 'usage' in block ? block.usage : null])),
  }
}

// 흔적을 남길 만큼 다른 구성인가. 옮기기 · 이름과 트래픽(발생원의 양과 모양 · 시험 길이)만 다르면 아니다.
// 사용자의 위치는 트래픽이 아니라 구성이다(SPEC-018): 같은 양이 다른 리전으로 가거나 지연으로 실패한다.
// 장애와 상태 확인의 값을 바꾸면 처음부터 다시 세어(SPEC-020) 견줄 앞의 것이 없다
export function isTraced(before: Architecture, after: Architecture): boolean {
  return !timedValuesChanged(before, after) && !runsSame(withoutTraffic(before), withoutTraffic(after))
}

// 위치가 같으면 같은 객체여야 runsSame 이 같다고 본다
const NO_TRAFFIC = new Map(USER_LOCATIONS.map((location) => [location, { requestsPerSecond: 0, shape: 'flat', location } as const]))

function withoutTraffic(architecture: Architecture): Architecture {
  return {
    ...architecture,
    elements: architecture.elements.map((element) => (element.kind === 'source' ? { ...element, settings: NO_TRAFFIC.get(element.settings.location) ?? element.settings } : element)),
  }
}

export function traceBetween(before: Snapshot, after: Snapshot): Traces {
  const { previousOf, gone } = matchRoads(before.architecture.connections, after.architecture.connections)
  const elements = new Map(before.architecture.elements.map((element) => [element.id, element]))
  const changes = after.architecture.connections.flatMap(({ id }) => {
    const previous = previousOf.get(id)
    if (previous === undefined) return []
    const change = { id, was: before.amounts.get(previous) ?? 0, is: after.amounts.get(id) ?? 0 }
    return isNoticeable(change) ? [change] : []
  })
  const labelled = new Set([...changes].sort((a, b) => sizeOf(b) - sizeOf(a)).slice(0, MAX_LABELS))
  return {
    roads: new Map(
      changes.map((change) => {
        const { id, was, is } = change
        const width = roadWidthOf(was)
        return [id, labelled.has(change) ? { width, label: { before: perSecond(formatAmount(was)), after: `→ ${formatAmount(is)}` } } : { width }]
      }),
    ),
    gone: gone.flatMap(({ id, from, to }) => {
      const [first, last] = [elements.get(from), elements.get(to)]
      return first && last ? [{ id, width: roadWidthOf(before.amounts.get(id) ?? 0), from: first, to: last }] : []
    }),
    usages: usagesBetween(before.usages, after.usages),
  }
}

type Change = { readonly id: string; readonly was: number; readonly is: number }

function sizeOf({ was, is }: Change): number {
  return Math.abs(is - was)
}

function isNoticeable(change: Change): boolean {
  return sizeOf(change) >= MIN_AMOUNT && sizeOf(change) >= change.was * MIN_SHARE
}

type RoadMatch = {
  readonly previousOf: ReadonlyMap<string, string> // 지금의 연결 → 견줄 전의 연결. 새로 생긴 연결은 없다
  readonly gone: readonly Connection[]
}

// 지금의 연결마다 견줄 전의 연결. 보통은 같은 id 다. 끼워 넣기(A → B 가 A → 새 요소 → B 로)는 id 가 모두 바뀌지만
// 없어지고 생긴 것이 아니라 한 길이 둘로 나뉜 것이라, 둘 다 있던 길과 견준다. 되돌리면 하나로 합쳐지고 뒤 블록으로 들어가던 길과 견준다
function matchRoads(before: readonly Connection[], after: readonly Connection[]): RoadMatch {
  const [beforeIds, afterIds] = [before, after].map((connections) => new Set(connections.map(({ id }) => id)))
  const removed = before.filter(({ id }) => !afterIds.has(id))
  const added = after.filter(({ id }) => !beforeIds.has(id))
  const previousOf = new Map(after.filter(({ id }) => beforeIds.has(id)).map(({ id }) => [id, id]))
  const replaced = new Set<string>()
  for (const whole of removed) {
    for (const half of halvesOf(whole, added) ?? []) {
      previousOf.set(half.id, whole.id)
      replaced.add(whole.id)
    }
  }
  for (const whole of added) {
    const halves = halvesOf(whole, removed)
    if (halves === null) continue
    previousOf.set(whole.id, halves[1].id)
    for (const { id } of halves) replaced.add(id)
  }
  return { previousOf, gone: removed.filter(({ id }) => !replaced.has(id)) }
}

// whole(A → B)이 나뉜 두 길: A → 사이의 요소, 사이의 요소 → B
function halvesOf(whole: Connection, candidates: readonly Connection[]): readonly [Connection, Connection] | null {
  for (const front of candidates) {
    if (front.from !== whole.from) continue
    const back = candidates.find(({ from, to }) => from === front.to && to === whole.to)
    if (back) return [front, back]
  }
  return null
}

function usagesBetween(before: Snapshot['usages'], after: Snapshot['usages']): Map<string, number> {
  const changed = new Map<string, number>()
  for (const [id, was] of before) {
    const is = after.get(id)
    if (was === null || is === null || is === undefined) continue
    // 0.6 − 0.5 가 0.0999… 가 되지 않게 0.1%p 까지만 본다
    if (Math.round(Math.abs(is - was) * 1000) / 10 >= MIN_USAGE_POINTS) changed.set(id, was)
  }
  return changed
}
