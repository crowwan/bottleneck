// 자리 재기 (SPEC-012 "자리를 재는 법"): 노드의 남은 양에 파드가 들어가는가. 처음 상태·놓기·노드 늘리기·"늘어날 것이 남아 있는가"와 설정 패널의 한 줄이 모두 이것을 쓴다
// 들어간다는 것은 CPU·메모리의 요청량 합과 파드 수 상한이 모두 맞는 것이다. limits 와 실제로 쓰는 양은 보지 않는다
import type { InstanceType, PodRequests } from './architecture'
import { INSTANCES } from './instances'

// 노드 하나의 남은 양
export type Room = PodRequests & { readonly pods: number }

// 같은 크기의 파드가 몇 개 더 들어가는가와 먼저 차는 것. 같이 차면 CPU · 메모리 · 파드 수 상한의 차례로 앞의 것
export type Fit = { readonly count: number; readonly limitedBy: 'cpu' | 'memory' | 'pods' }

export function emptyRoomOf(instanceType: InstanceType): Room {
  const { allocatable, maxPods } = INSTANCES[instanceType]
  return { ...allocatable, pods: maxPods }
}

export function fitOf(room: Room, requests: PodRequests): Fit {
  const limits: readonly Fit[] = [
    { count: Math.floor(room.cpu / requests.cpu), limitedBy: 'cpu' },
    { count: Math.floor(room.memory / requests.memory), limitedBy: 'memory' },
    { count: room.pods, limitedBy: 'pods' },
  ]
  return limits.reduce((least, limit) => (limit.count < least.count ? limit : least))
}

export function fits(room: Room, requests: PodRequests): boolean {
  return fitOf(room, requests).count > 0
}

// 파드 하나를 놓기에 모자란 것 모두(fits 와 같은 판정). 들어가면 빈 목록이다
export function lacksOf(room: Room, requests: PodRequests): Fit['limitedBy'][] {
  const lacks: Fit['limitedBy'][] = []
  if (room.cpu < requests.cpu) lacks.push('cpu')
  if (room.memory < requests.memory) lacks.push('memory')
  if (room.pods < 1) lacks.push('pods')
  return lacks
}

// 요청량 합이 used 인 파드 pods 개를 놓고 남는 양
export function roomAfter(room: Room, used: PodRequests, pods: number): Room {
  return { cpu: room.cpu - used.cpu, memory: room.memory - used.memory, pods: room.pods - pods }
}

// 담을 곳 하나. 담으면 남은 양이 준다
export type Bin = { readonly node: number; room: Room }

// 크기가 같은 파드 count 개를 앞에서부터 처음 들어가는 곳에 담는다. 담은 곳의 노드 번호를 담은 차례대로 돌려준다(다 담지 못하면 count 보다 짧다)
export function packPods(bins: readonly Bin[], requests: PodRequests, count: number): number[] {
  const packed: number[] = []
  for (const bin of bins) {
    const taken = Math.min(fitOf(bin.room, requests).count, count - packed.length)
    if (taken === 0) continue
    bin.room = roomAfter(bin.room, { cpu: requests.cpu * taken, memory: requests.memory * taken }, taken)
    for (let index = 0; index < taken; index += 1) packed.push(bin.node)
  }
  return packed
}

// 빈 노드에 담으려면 드는 노드 수. 빈 노드에도 들어가지 않으면 0(노드를 두어도 놓이지 않는다)
export function nodesNeeded(instanceType: InstanceType, requests: PodRequests, count: number): number {
  const perNode = fitOf(emptyRoomOf(instanceType), requests).count
  return perNode === 0 ? 0 : Math.ceil(count / perNode)
}
