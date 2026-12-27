// 멈춘 리전으로 가서 실패하는 요청의 수 (SPEC-020 AC-16). 순수 함수
import { regionIdOf, type Architecture } from '../sim/architecture'
import type { SimResult } from '../sim/step'

// 장애 중인 리전(id)마다 지금 실패하고 있는 사용자의 요청(초당). 길로 간 것은 장애 동안 모두 실패한다.
// Route 53 을 지나는 길과 리전의 요소로 바로 가는 사용자의 연결을 센다. 리전끼리의 호출은 요청 하나의 일부라 세지 않는다
export function outageFailuresOf({ elements, connections }: Architecture, result: SimResult): ReadonlyMap<string, number> {
  const failures = new Map<string, number>()
  if (result.outages.size === 0) return failures
  const add = (region: string | null | undefined, requests: number): void => {
    if (region && result.outages.has(region) && requests > 0) failures.set(region, (failures.get(region) ?? 0) + requests)
  }
  const elementOf = new Map(elements.map((element) => [element.id, element]))
  const connectionOf = new Map(connections.map((connection) => [connection.id, connection]))
  // 다시 시도하는 값은 사용자가 처음 부른 연결의 것이다(sim/routes.ts)
  for (const { source, connection, region, flow } of result.routes) {
    const dns = connectionOf.get(connection)?.from
    const front = connections.find(({ from, to }) => from === source && to === dns)
    add(region, requestsOf(flow, front?.retries ?? 0))
  }
  for (const { id, from, to, retries } of connections) {
    const [sender, receiver] = [elementOf.get(from), elementOf.get(to)]
    if (sender?.kind !== 'source' || receiver === undefined) continue
    const { mode, flow } = result.connections.get(id) ?? { mode: 'call', flow: 0 }
    add(regionIdOf(receiver), requestsOf(flow, mode === 'call' ? retries : 0))
  }
  return failures
}

// 모두 실패하는 길에 흐르는 양은 요청마다 (다시 시도 + 1)번이다(calls.ts 의 재시도 배수)
function requestsOf(flow: number, retries: number): number {
  return flow / (retries + 1)
}
