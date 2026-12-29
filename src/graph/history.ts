// 그래프의 기록 (SPEC-005 "기록"). 계산의 시각 1초마다 한 점을 시험 길이만큼 갖고 있는 작은 저장소. React 를 모른다.
// 고리를 구독만 한다: 걸음이 알려질 때 계산의 시각이 정수 초를 넘었으면 그 결과로 점 하나를 넣는다.
// 요소마다 따로 쌓아 두어, 지운 요소는 제 점만 버리고 새 요소는 놓은 시각부터 쌓인다. 노드가 뜬 시각은 클러스터의 것이라 요소를 지워도 남고, Deployment 가 모두 없어지면 버린다.
// 값은 계산의 단위 그대로다(초당 양, 건, 초, 0~1). 그릴 값(GraphData)으로 바꾸는 것은 읽는 쪽이 한다
import type { SimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import type { ClusterResult } from '../sim/cluster'
import { deploymentsIn } from '../sim/products'
import type { ElementResult, SimResult } from '../sim/step'
import { connectedLoadOf } from '../summary/summarize'
import { outageFailuresOf } from './outageFailures'
import { withRollout, type RolloutRecord } from './rolloutRecords'

// 전체의 점. 응답 시간과 오류율은 위 줄 요약의 값이고, 보내는 요청이 없으면 null 이다(요약은 "—")
export type HistoryPoint = {
  readonly at: number // 계산의 시각(정수 초). 1 부터
  readonly traffic: number // 이어진 발생원들이 보낸 양의 합(초당)
  readonly responseTime: number | null // 초
  readonly errorRate: number | null // 0~1
  readonly down: boolean // 먼저 무너진 곳이 있는가
}

// 요소 하나의 점. 못 따라가는 때는 따로 두지 않는다(들어오는 양 > 처리 한도)
export type ElementPoint = {
  readonly at: number
  readonly incoming: number // 들어오는 양(초당)
  readonly capacity: number | null // 처리 한도(초당). 한도가 없으면 null
  readonly count: number | null // 컴퓨트의 지금 개수(EKS 는 도는 중인 파드). 다른 종류는 null
  readonly starting: number | null // 컴퓨트의 뜨는 중인 개수(준비 전인 파드도). 다른 종류는 null
  readonly unplaced: number | null // EKS 컴퓨트의 자리 없는 파드 수. 노드가 없으면(Lambda, 다른 종류) null
  readonly queue: number // 쌓인 것(건)
}

// 노드가 뜬 시각(SPEC-006). 처음 상태에 있던 노드는 없다. 번호는 처음 상태로 다시 맞추면 1 부터라 겹칠 수 있다
export type NodeUp = {
  readonly at: number // 뜬 것이 된 걸음의 시각(초). 정수가 아닐 수 있다
  readonly number: number
}

// 이보다 짧게 돌고 처음부터 다시 시작한 것은 앞 시험으로 남기지 않는다(초, SPEC-008). 잘못 누른 것이 견줄 시험을 밀어내지 않게
const MIN_PREVIOUS_SECONDS = 10

const NO_ROLLOUTS: readonly RolloutRecord[] = []

// 1초의 박자: 앞 알림의 시각(previous)에서 정수 초를 넘었는가. 위 줄의 비용(src/cost/costStore.ts)도 이 박자로 바뀐다
export function isNewSecond(previous: number, time: number): boolean {
  return Math.floor(time) > Math.floor(previous)
}

export type GraphHistory = {
  // 기록이 바뀔 때만 알린다: 점이 들어올 때, 비울 때, 지운 요소의 점을 버릴 때. 프레임마다 알리지 않는다
  subscribe(listener: () => void): () => void
  // 알릴 때마다 느는 수. 그대로면 기록도 그대로다(읽기는 부를 때마다 새 목록이라, 화면은 이 수로 바뀌었는지 본다)
  getRevision(): number
  // from 이상 to 이하의 점, 시각 순서
  readPoints(from: number, to: number): readonly HistoryPoint[]
  // 요소 하나의 점. 점이 없는 요소는 빈 목록
  readElement(elementId: string, from: number, to: number): readonly ElementPoint[]
  // 그 리전의 클러스터의 노드가 뜬 시각(SPEC-010·018), 시각 순서(같으면 번호 순서). 없으면 빈 목록
  readNodeUps(regionId: string, from: number, to: number): readonly NodeUp[]
  // 앞 시험(SPEC-008: 처음부터 다시 시작하기 바로 전의 기록)에서 요소 하나의 점 모두, 시각 순서.
  // 앞 시험이 없거나 그 요소가 없었으면 빈 목록. 앞 시험이 끝난 뒤 지웠다 되살린 요소의 것은 남아 있다
  readPrevious(elementId: string): readonly ElementPoint[]
  // 처음부터 지금까지 그 리전이 장애 중일 때 그리로 가서 실패한 요청의 수(SPEC-020, 어림). 시험 길이보다 오래 돌아도 버리지 않는다
  readOutageFailures(regionId: string): number
  // 요소 하나의 배포들(SPEC-024), 시작한 차례. 마지막 것은 시험 길이보다 오래되어도 있다. 없으면 빈 목록
  readRollouts(elementId: string): readonly RolloutRecord[]
  // 고친 아키텍처를 바로 알린다. 고리는 걸음이 있어야 알리므로, 멈춘 동안(또는 프레임 사이에) 지웠다 되돌린 것은 이 길로만 안다
  setArchitecture(architecture: Architecture): void
}

// 요소의 결과에서 기록하는 값. 그래프의 "4+2"는 받는 것과 곧 받을 것이라 준비 전인 파드도 뜨는 중이고 Terminating 은 없다(블록의 배지와 같은 규칙, SPEC-022)
function elementValuesOf({ incoming, capacity, count, starting, notReady, unplaced, queue }: ElementResult): Omit<ElementPoint, 'at'> {
  return { incoming, capacity, count, starting: starting === null ? null : starting + (notReady ?? 0), unplaced, queue }
}

// 고리와 함께 만들고 함께 버린다(구독을 풀지 않는다). 화면보다 먼저 구독하면 화면이 고리의 알림을 받을 때 점이 이미 들어 있다
export function createGraphHistory(loop: SimLoop): GraphHistory {
  let architecture = loop.getArchitecture()
  let last = loop.getResult().time // 앞 알림의 시각
  let points: HistoryPoint[] = []
  let nodeUps = new Map<string, readonly NodeUp[]>() // 리전마다
  let elements = new Map<string, readonly ElementPoint[]>()
  let previousElements: ReadonlyMap<string, readonly ElementPoint[]> = new Map() // 앞 시험. 하나만 둔다
  let outageFailures = new Map<string, number>() // 리전마다
  let rollouts = new Map<string, readonly RolloutRecord[]>() // 요소마다
  let revision = 0
  const listeners = new Set<() => void>()

  function publish(): void {
    revision += 1
    for (const listener of listeners) listener()
  }

  // 새 아키텍처에 없는 요소의 점을 버린다. 버린 것이 있으면 true
  function adopt(next: Architecture): boolean {
    if (next === architecture) return false
    architecture = next
    const ids = new Set(next.elements.map((element) => element.id))
    const removed = [...elements.keys()].filter((id) => !ids.has(id))
    for (const id of removed) {
      elements.delete(id)
      rollouts.delete(id)
    }
    for (const region of [...nodeUps.keys()]) {
      if (deploymentsIn(next, region).length === 0) nodeUps.delete(region) // 클러스터가 없어졌다
    }
    return removed.length > 0
  }

  // 처음부터 다시 시작했다: 지난 시간(elapsed)이 넉넉하면 지금 기록을 앞 시험으로 옮기고 비운다. 비울 것이 있었으면 true
  function clear(elapsed: number): boolean {
    if (points.length === 0) return false
    if (elapsed >= MIN_PREVIOUS_SECONDS) previousElements = elements
    points = []
    nodeUps = new Map()
    elements = new Map()
    outageFailures = new Map()
    rollouts = new Map()
    return true
  }

  // 점 하나를 넣고 시험 길이보다 오래된 점을 버린다. 정수 초를 여럿 넘었어도 마지막 초 하나다
  function record(at: number, result: SimResult): void {
    const oldest = at - architecture.duration
    const before = points.at(-1)?.at ?? 0
    points = appended(points, [{ at, ...connectedLoadOf(architecture, result), down: result.firstDown !== null }], oldest)
    for (const [region, perSecond] of outageFailuresOf(architecture, result)) outageFailures.set(region, (outageFailures.get(region) ?? 0) + perSecond * (at - before))
    for (const [region, cluster] of result.clusters) nodeUps.set(region, appended(nodeUps.get(region) ?? [], nodeUpsIn(cluster, before, at), oldest))
    for (const { id } of architecture.elements) {
      const element = result.elements.get(id)
      if (element === undefined) continue
      elements.set(id, appended(elements.get(id) ?? [], [{ at, ...elementValuesOf(element) }], oldest))
      if (element.rollout !== null) rollouts.set(id, withRollout(rollouts.get(id) ?? [], element, before, at, oldest))
    }
  }

  loop.subscribe(() => {
    const result = loop.getResult()
    const previous = last
    last = result.time
    let changed = adopt(loop.getArchitecture())
    if (result.time < previous) changed = clear(previous) || changed // 처음부터
    if (isNewSecond(previous, result.time)) {
      record(Math.floor(result.time), result)
      changed = true
    }
    if (changed) publish()
  })

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getRevision: () => revision,
    readPoints: (from, to) => between(points, from, to),
    readElement: (elementId, from, to) => between(elements.get(elementId) ?? [], from, to),
    readNodeUps: (regionId, from, to) => between(nodeUps.get(regionId) ?? [], from, to),
    readPrevious: (elementId) => previousElements.get(elementId) ?? [],
    readOutageFailures: (regionId) => outageFailures.get(regionId) ?? 0,
    readRollouts: (elementId) => rollouts.get(elementId) ?? NO_ROLLOUTS,
    setArchitecture(next) {
      if (adopt(next)) publish()
    },
  }
}

// 앞 점의 시각(before) 뒤부터 이번 점의 시각까지 뜬 노드. 뜬 시각은 계산이 준 것이라 한 프레임에 여러 걸음을 걸어도 어긋나지 않는다.
// 처음 상태의 노드는 시각이 0 이라 걸리지 않는다
function nodeUpsIn({ nodes }: ClusterResult, before: number, at: number): NodeUp[] {
  return nodes
    .filter(({ upAt }) => upAt > before && upAt <= at)
    .map(({ number, upAt }) => ({ at: upAt, number }))
    .sort((a, b) => a.at - b.at)
}

function appended<T extends { readonly at: number }>(list: readonly T[], added: readonly T[], oldest: number): T[] {
  return [...list.filter(({ at }) => at > oldest), ...added]
}

function between<T extends { readonly at: number }>(list: readonly T[], from: number, to: number): T[] {
  return list.filter(({ at }) => at >= from && at <= to)
}
