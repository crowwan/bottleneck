import type { ClusterData } from '../cluster/clusterData'
import { podTipOf } from '../cluster/clusterText'
import { CLUSTER_PICK, type InsidePick } from './insidePick'
import { nodeTipOf } from './insideText'

// 포인터 아래의 것을 그림의 DOM 에서 찾는다. 그림은 하나로 읽히는 SVG 이고 파드가 수백 개라, 상자마다 처리기를 달지 않는다(클러스터 칸과 같다)

// 누르면 골라지는 것. 파드 상자는 그 Deployment, 노드 판은 노드, 나머지는 빈 곳이라 클러스터다
export function pickAt(target: EventTarget): InsidePick {
  if (!(target instanceof Element)) return CLUSTER_PICK
  const deployment = target.closest<SVGElement>('.inside-pod')?.dataset.deployment
  if (deployment !== undefined) return { type: 'deployment', id: deployment }
  const node = nodeOf(target.closest('.inside-plate'))
  return node === null ? CLUSTER_PICK : { type: 'node', number: node }
}

// 올린 자리. 파드가 아니라 자리를 기억해, 포인터가 그대로인 채 그 자리의 파드가 바뀌면 글자도 바뀐다
export type HoverSpot = {
  readonly node: number | null // null 이면 떠 있는 파드들
  readonly pod: number | null // 몇째 파드인가. null 이면 노드 판
}

export function spotAt(target: EventTarget): HoverSpot | null {
  if (!(target instanceof Element)) return null
  const plate = nodeOf(target.closest('.inside-plate'))
  if (plate !== null) return { node: plate, pod: null }
  const pod = target.closest('.inside-pod')
  if (pod?.parentElement == null) return null
  const siblings = [...pod.parentElement.children]
  return { node: nodeOf(siblings.find((sibling) => sibling.matches('.inside-plate')) ?? null), pod: siblings.filter((sibling) => sibling.matches('.inside-pod')).indexOf(pod) }
}

function nodeOf(plate: Element | null): number | null {
  const number = plate?.getAttribute('data-node') ?? null
  return number === null ? null : Number(number)
}

// 그 자리의 글자. 자리가 없어졌으면(노드가 사라졌거나 기다리던 것이 놓였으면) undefined
export function tipAt({ nodes, waitingPods, states }: ClusterData, { node: number, pod: index }: HoverSpot): string | undefined {
  const node = nodes.find((candidate) => candidate.number === number)
  if (index === null) return node && nodeTipOf(node.usage)
  const pod = (number === null ? waitingPods : node?.pods)?.[index]
  return pod && podTipOf(pod, states)
}
