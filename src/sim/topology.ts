// 연결 방향 순서(위상 정렬)와 요소마다 들어오고 나가는 연결 (SPEC-001 "한 걸음" 2, 기술 메모)
// 순환이 없는 아키텍처만 받는다(검사가 막는다). 아키텍처는 바꾸지 않는 값이라,
// 같은 객체면 구해 둔 것을 쓰고 새 객체(= 아키텍처가 바뀜)일 때만 다시 구한다
import { connectionMode, type Architecture, type Connection, type ConnectionMode, type SimElement } from './architecture'
import { latencyMsBetween, placeOf } from './regions'
import { routesOf, type Route } from './routes'

export type Topology = {
  // 앞 요소가 늘 뒤 요소보다 먼저 오는 순서. 순서가 정해지지 않는 요소끼리는 놓인 순서를 따른다
  readonly order: readonly SimElement[]
  readonly incoming: (elementId: string) => readonly Connection[]
  readonly outgoing: (elementId: string) => readonly Connection[]
  // 연결의 방식(호출·넣기·꺼내기). 끝의 종류에서 구한다
  readonly modeOf: (connection: Connection) => ConnectionMode
  // 호출의 두 끝 사이의 왕복 지연(초, SPEC-018). 넣기와 꺼내기는 0
  readonly latencyOf: (connection: Connection) => number
  // Route 53 을 지나는 길(SPEC-019). 사용자의 연결과 이은 차례대로
  readonly routes: readonly Route[]
  readonly isDns: (elementId: string) => boolean
}

const cached = new WeakMap<Architecture, Topology>()

export function topologyOf(architecture: Architecture): Topology {
  const found = cached.get(architecture)
  if (found) return found
  const topology = buildTopology(architecture)
  cached.set(architecture, topology)
  return topology
}

function buildTopology(architecture: Architecture): Topology {
  const incoming = groupBy(architecture.connections, (connection) => connection.to)
  const outgoing = groupBy(architecture.connections, (connection) => connection.from)
  const connectionsInto = (id: string) => incoming.get(id) ?? []
  const connectionsOutOf = (id: string) => outgoing.get(id) ?? []

  // Kahn 알고리즘. 남은 들어오는 연결이 0 인 요소를 놓인 순서대로 하나씩 꺼낸다
  const remaining = new Map(architecture.elements.map((element) => [element.id, connectionsInto(element.id).length] as const))
  const order: SimElement[] = []
  const placed = new Set<string>()
  while (order.length < architecture.elements.length) {
    const next = architecture.elements.find((element) => !placed.has(element.id) && remaining.get(element.id) === 0)
    // 순환이 있으면 더 꺼낼 것이 없다. 검사를 통과한 아키텍처에서는 일어나지 않는다
    if (!next) break
    order.push(next)
    placed.add(next.id)
    for (const connection of connectionsOutOf(next.id)) {
      remaining.set(connection.to, (remaining.get(connection.to) ?? 0) - 1)
    }
  }

  const kinds = new Map(architecture.elements.map((element) => [element.id, element.kind] as const))
  const modes = new Map(
    architecture.connections.map((connection) => {
      const fromKind = kinds.get(connection.from)
      const toKind = kinds.get(connection.to)
      // 끝이 없는 연결은 검사가 막는다. 여기서는 호출로 둔다
      const mode = fromKind && toKind ? connectionMode(fromKind, toKind) : 'call'
      return [connection.id, mode] as const
    }),
  )
  const modeOf = (connection: Connection) => modes.get(connection.id) ?? 'call'

  const places = new Map(architecture.elements.map((element) => [element.id, placeOf(architecture, element)] as const))
  const latencies = new Map(
    architecture.connections
      .filter((connection) => modeOf(connection) === 'call')
      .map(({ id, from, to }) => [id, latencyMsBetween(places.get(from) ?? null, places.get(to) ?? null) / 1000] as const),
  )
  const latencyOf = (connection: Connection) => latencies.get(connection.id) ?? 0

  return { order, incoming: connectionsInto, outgoing: connectionsOutOf, modeOf, latencyOf, routes: routesOf(architecture), isDns: (id) => kinds.get(id) === 'dns' }
}

function groupBy(connections: readonly Connection[], keyOf: (connection: Connection) => string) {
  const groups = new Map<string, Connection[]>()
  for (const connection of connections) {
    const key = keyOf(connection)
    groups.set(key, [...(groups.get(key) ?? []), connection])
  }
  return groups
}
