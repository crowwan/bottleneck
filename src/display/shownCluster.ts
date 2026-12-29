// 화면이 지금 보일 클러스터의 모습 (SPEC-010). 틀의 머리 · 클러스터 칸 · 클러스터를 고른 패널이 모두 이것을 읽어, 같은 순간에 서로 다른 수나 까닭을 말하지 않는다.
// React 를 모르는 순수 함수
import type { SimLoop } from '../loop/simLoop'
import { regionIdOf, type Architecture, type Region } from '../sim/architecture'
import type { ClusterResult } from '../sim/cluster'
import { deploymentsIn } from '../sim/products'
import { emptyRoomOf, fits } from '../sim/room'
import type { SimResult } from '../sim/step'

// regionId: 어느 리전의 클러스터를 볼 것인가(SPEC-018). current: 지금 아키텍처. stepped: 지금 결과를 낸 아키텍처(멈춘 동안 고친 것이 들어 있지 않다)
// nextCluster: current 로 한 걸음 가면 될 리전마다의 클러스터의 모습(고리의 getNextResult 에서)
export type ClusterArchitectures = { readonly regionId: string; readonly current: Architecture; readonly stepped: Architecture; readonly nextCluster: (regionId: string) => ClusterResult | null }

export function clusterArchitecturesOf(loop: SimLoop, regionId: string): ClusterArchitectures {
  return { regionId, current: loop.getArchitecture(), stepped: loop.getSteppedArchitecture(), nextCluster: (id) => loop.getNextResult().clusters.get(id) ?? null }
}

// region: 그 리전(drawn 의 것). drawn: 그 모습을 낸 아키텍처. 걸린 까닭은 이것의 설정으로 가른다(멈춘 동안 바꾼 설정이 이어 가기 전에 까닭을 붙이거나 떼지 않게)
export type ShownCluster = { readonly cluster: ClusterResult; readonly region: Region; readonly drawn: Architecture }

// pickedId: 고른 요소의 id. 그 리전의 Deployment 가 아니거나 없으면 클러스터 전체로 본다. 그 리전에 Deployment 가 하나도 없으면 null.
// 볼 Deployment 가 이 리전의 결과에 아직 없으면(멈춘 동안 놓거나 되돌린 것, 제품을 EKS 로 바꾼 것, 다른 리전에서 옮겨 온 것) 다음 한 걸음의 모습이다: 고른 것이 그렇거나, 전체로 볼 때는 모두가 그럴 때.
// "지금 배포"를 누른 뒤 아직 걸음이 없을 때도 그렇다(SPEC-024). 장애 중인 리전은 다음 걸음에도 멈춰 있어 그대로다
// 다른 리전으로 옮겨 간 Deployment 가 결과에 남아 있어도 그렇다(지운 것은 고리가 바로 뺀다)
export function createShownClusterReader(): (pickedId: string | null, architectures: ClusterArchitectures, result: SimResult) => ShownCluster | null {
  // 다음 걸음의 모습은 부를 때마다 새로 계산하므로 아키텍처와 결과가 그대로면 앞의 것을 쓴다(값이 그대로인데 다시 그리지 않게)
  let next: { architecture: Architecture; result: SimResult; regionId: string; cluster: ClusterResult | null } | null = null
  const nextClusterOf = ({ regionId, current, nextCluster }: ClusterArchitectures, result: SimResult) => {
    if (next?.architecture !== current || next.result !== result || next.regionId !== regionId) next = { architecture: current, result, regionId, cluster: nextCluster(regionId) }
    return next.cluster
  }
  return (pickedId, architectures, result) => {
    const { regionId, current, stepped } = architectures
    const deployments = deploymentsIn(current, regionId)
    const picked = deployments.filter(({ id }) => id === pickedId)
    if (deployments.length === 0) return null
    const regionNow = new Map(current.elements.map((element) => [element.id, regionIdOf(element)]))
    const here = new Set(deploymentsIn(stepped, regionId).map(({ id }) => id))
    const hasLeft = [...here].some((id) => (regionNow.get(id) ?? regionId) !== regionId)
    const isRolloutWaiting = !result.outages.has(regionId) && deployments.some(({ id }) => result.requestedRollouts.has(id))
    const inResult = !hasLeft && !isRolloutWaiting && (picked.length > 0 ? picked : deployments).some(({ id }) => here.has(id) && typeof result.elements.get(id)?.unplaced === 'number')
    const cluster = inResult ? result.clusters.get(regionId) : nextClusterOf(architectures, result)
    const drawn = inResult ? stepped : current
    const region = drawn.regions.find(({ id }) => id === regionId)
    return cluster && region ? { cluster, region, drawn } : null
  }
}

// "노드 최대"에 걸렸는가: 노드가 더 있으면 놓일 파드가 어느 Deployment 의 것이라도 자리가 없는데 노드 수(뜨는 중 포함)가 노드 최대다.
// 빈 노드에도 들어가지 않는 파드는 노드 최대를 올려도 놓이지 않아 세지 않는다(SPEC-012)
export function isNodeCapped(shown: ShownCluster): boolean {
  const { cluster, region } = shown
  if (cluster.pending.length === 0 || cluster.nodes.length < region.cluster.nodes.max) return false
  const oversized = oversizedIn(shown)
  return cluster.pending.some(({ deployment }) => !oversized.has(deployment))
}

// 빈 노드에도 들어가지 않아 끝까지 자리가 없는 파드가 있는 Deployment 들(SPEC-012 "노드보다 큰 파드")
export function oversizedIn({ cluster, region, drawn }: ShownCluster): ReadonlySet<string> {
  if (cluster.pending.length === 0) return new Set()
  const waiting = new Set(cluster.pending.map(({ deployment }) => deployment))
  const emptyRoom = emptyRoomOf(cluster.instanceType)
  return new Set(deploymentsIn(drawn, region.id).filter(({ id, settings }) => waiting.has(id) && !fits(emptyRoom, settings.requests)).map(({ id }) => id))
}
