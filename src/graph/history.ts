// 그래프의 기록 (SPEC-005 "기록"). 계산의 시각 1초마다 한 점을 시험 길이만큼 갖고 있는 작은 저장소. React 를 모른다.
// 고리를 구독만 한다: 걸음이 알려질 때 계산의 시각이 정수 초를 넘었으면 그 결과로 점 하나를 넣는다.
// 요소마다 따로 쌓아 두어, 지운 요소는 제 점만 버리고 새 요소는 놓은 시각부터 쌓인다.
// 값은 계산의 단위 그대로다(초당 양, 건, 초, 0~1). 그릴 값(GraphData)으로 바꾸는 것은 읽는 쪽이 한다
import type { SimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import type { SimResult } from '../sim/step'
import { connectedLoadOf } from '../summary/summarize'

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
  readonly count: number | null // 컴퓨트의 지금 개수. 다른 종류는 null
  readonly starting: number | null // 컴퓨트의 뜨는 중인 개수. 다른 종류는 null
  readonly queue: number // 쌓인 것(건)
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
  // 고친 아키텍처를 바로 알린다. 고리는 걸음이 있어야 알리므로, 멈춘 동안(또는 프레임 사이에) 지웠다 되돌린 것은 이 길로만 안다
  setArchitecture(architecture: Architecture): void
}

// 고리와 함께 만들고 함께 버린다(구독을 풀지 않는다). 화면보다 먼저 구독하면 화면이 고리의 알림을 받을 때 점이 이미 들어 있다
export function createGraphHistory(loop: SimLoop): GraphHistory {
  let architecture = loop.getArchitecture()
  let last = loop.getResult().time // 앞 알림의 시각
  let points: HistoryPoint[] = []
  const elements = new Map<string, ElementPoint[]>()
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
    for (const id of removed) elements.delete(id)
    return removed.length > 0
  }

  // 비울 것이 있었으면 true
  function clear(): boolean {
    if (points.length === 0) return false
    points = []
    elements.clear()
    return true
  }

  // 점 하나를 넣고 시험 길이보다 오래된 점을 버린다. 정수 초를 여럿 넘었어도 마지막 초 하나다
  function record(at: number, result: SimResult): void {
    const oldest = at - architecture.duration
    points = appended(points, { at, ...connectedLoadOf(architecture, result), down: result.firstDown !== null }, oldest)
    for (const { id } of architecture.elements) {
      const element = result.elements.get(id)
      if (element === undefined) continue
      const { incoming, capacity, count, starting, queue } = element
      elements.set(id, appended(elements.get(id) ?? [], { at, incoming, capacity, count, starting, queue }, oldest))
    }
  }

  loop.subscribe(() => {
    const result = loop.getResult()
    const previous = last
    last = result.time
    let changed = adopt(loop.getArchitecture())
    if (result.time < previous) changed = clear() || changed // 처음부터
    const second = Math.floor(result.time)
    if (second > Math.floor(previous)) {
      record(second, result)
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
    setArchitecture(next) {
      if (adopt(next)) publish()
    },
  }
}

function appended<T extends { readonly at: number }>(list: readonly T[], point: T, oldest: number): T[] {
  return [...list.filter(({ at }) => at > oldest), point]
}

function between<T extends { readonly at: number }>(list: readonly T[], from: number, to: number): T[] {
  return list.filter(({ at }) => at >= from && at <= to)
}
