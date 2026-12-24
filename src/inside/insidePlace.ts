// 클러스터의 지금 모습 → 바닥 위의 자리(SPEC-017 "안쪽 화면", AC-8 · AC-16). 순수 함수.
// 돌려주는 nodes · pods · pending 의 차례가 곧 그리는 차례다: 뒤의 띠부터, 띠 안에서는 왼쪽(뒤)부터, 노드마다 판 → 파드(뒤 줄부터, 왼쪽부터), 맨 끝에 Pending
import type { ClusterData, ClusterNode, ClusterPod } from '../cluster/clusterData'
import { ZONES, zoneOf, type Zone } from '../cluster/clusterText'
import { facesOf, project, type Box, type FloorPoint, type ScreenPoint } from './iso'
import { BAND_GAP, BAND_PAD, BOUNDS_PAD, MIN_BAND_PLATES, MORE_NODES_W, PENDING_LIFT, PLATE_GAP, PLATE_H, PLATE_LOW_H, PLATE_PAD, PLATE_W, POD, POD_GAP, POD_ROW_GAP, PODS_PER_ROW, REASON_DROP, REASON_GAP, REASON_W, ZONE_LABEL_GAP, ZONE_LABEL_RISE, ZONE_LABEL_W } from './insideSize'

// 그리는 끝. 넘는 것은 "+N". Pending 의 끝(MAX_WAITING_PODS)은 ClusterData 가 이미 지킨다
const MAX_POD_ROWS = 4
export const MAX_PLATE_PODS = PODS_PER_ROW * MAX_POD_ROWS
export const MAX_PLATES = 30

export type InsideInput = Pick<ClusterData, 'nodes' | 'waiting' | 'waitingPods'>

export type PlacedPod = { readonly pod: ClusterPod; readonly box: Box }
export type PlacedPods = {
  readonly pods: readonly PlacedPod[]
  readonly more: number // 그리지 않은 파드의 수
}
export type PlacedNode = PlacedPods & { readonly node: ClusterNode; readonly plate: Box }
export type PlacedBand = {
  readonly zone: Zone
  readonly floor: Pick<Box, 'x' | 'y' | 'w' | 'd'>
  readonly labelAt: FloorPoint // 이름표는 이 점의 왼쪽에
  readonly more: number // 그리지 않은 노드의 수
  readonly moreAt: FloorPoint // "+N 노드"의 왼쪽 끝
}
export type InsidePlaces = {
  readonly bands: readonly PlacedBand[]
  readonly nodes: readonly PlacedNode[]
  readonly pending: PlacedPods
  readonly reasonAt: FloorPoint // 걸린 까닭의 왼쪽 끝. 떠 있는 상자의 첫 줄 오른쪽 곁
  readonly middle: FloorPoint // 바닥의 가운데. "노드가 없습니다"의 자리
  readonly bounds: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
}

export function placeInside({ nodes, waiting, waitingPods }: InsideInput): InsidePlaces {
  const drawn = nodes.slice(0, MAX_PLATES)
  const rest = nodes.slice(MAX_PLATES)
  const zones = ZONES.map((zone) => ({ zone, nodes: inZone(drawn, zone), more: inZone(rest, zone).length }))

  const plateD = depthOf(podRowsOf(drawn, waitingPods))
  const bandD = BAND_PAD.back + plateD + BAND_PAD.front
  const plates = Math.max(MIN_BAND_PLATES, ...zones.map((zone) => zone.nodes.length))
  const platesW = plates * PLATE_W + (plates - 1) * PLATE_GAP
  const bandW = 2 * BAND_PAD.x + platesW + (rest.length > 0 ? MORE_NODES_W : 0)
  const bandY = (index: number) => index * (bandD + BAND_GAP)

  const bands = zones.map(({ zone, more }, index): PlacedBand => {
    const y = bandY(index)
    const middle = y + bandD / 2
    return { zone, floor: { x: 0, y, w: bandW, d: bandD }, labelAt: labelPointOf(y), more, moreAt: { x: BAND_PAD.x + platesW + PLATE_GAP, y: middle, z: 0 } }
  })
  const placed = zones.flatMap((zone, index) =>
    zone.nodes.map((node, column): PlacedNode => {
      const plate: Box = { x: BAND_PAD.x + column * (PLATE_W + PLATE_GAP), y: bandY(index) + BAND_PAD.back, z: 0, w: PLATE_W, d: plateD, h: node.ready ? PLATE_H : PLATE_LOW_H }
      const pods = gridOf(node.pods.slice(0, MAX_PLATE_PODS), { x: plate.x + PLATE_PAD.x, y: plate.y + PLATE_PAD.y, z: PLATE_H })
      return { node, plate, pods, more: node.pods.length - pods.length }
    }),
  )
  // 떠 있는 만큼 화면에서 위로 올라가 보이므로, 그만큼 앞으로 물려 맨 앞 띠의 파드를 가리지 않게 한다
  const pendingFrom: FloorPoint = { x: bandW - BAND_PAD.x - PLATE_W + PLATE_PAD.x, y: bandY(ZONES.length) + PENDING_LIFT, z: PENDING_LIFT }
  const pendingPods = gridOf(waitingPods, pendingFrom)
  const firstRow = Math.min(pendingPods.length, PODS_PER_ROW)
  const reasonAt = { x: pendingFrom.x + firstRow * (POD.w + POD_GAP) - POD_GAP + REASON_GAP, y: pendingFrom.y, z: PENDING_LIFT - REASON_DROP }
  return {
    bands,
    nodes: placed,
    pending: { pods: pendingPods, more: waiting - pendingPods.length },
    reasonAt,
    middle: { x: bandW / 2, y: bandY(1) + bandD / 2, z: 0 },
    bounds: boundsOf(bands, placed, pendingPods, reasonAt),
  }
}

// 띠의 왼쪽 끝에서 이름표가 어느 판과 파드에도 가려지지 않는 자리: 첫 파드가 놓이는 곳의 왼쪽 위 모서리 곁.
// 더 앞이면 다음 띠의 파드가, 더 뒤면 제 띠에서 떨어진다. 노드가 없어도 자리는 같다
function labelPointOf(bandY: number): FloorPoint {
  return { x: BAND_PAD.x + PLATE_PAD.x, y: bandY + BAND_PAD.back + PLATE_PAD.y + POD.d, z: PLATE_H + POD.h + ZONE_LABEL_RISE }
}

function inZone(nodes: readonly ClusterNode[], zone: Zone): ClusterNode[] {
  return nodes.filter(({ number }) => zoneOf(number) === zone)
}

// 한 줄에 넷, 놓인 차례로 뒤 줄의 왼쪽부터
function gridOf(pods: readonly ClusterPod[], from: FloorPoint): PlacedPod[] {
  return pods.map((pod, index) => ({
    pod,
    box: { ...POD, x: from.x + (index % PODS_PER_ROW) * (POD.w + POD_GAP), y: from.y + Math.floor(index / PODS_PER_ROW) * (POD.d + POD_ROW_GAP), z: from.z },
  }))
}

function depthOf(podRows: number): number {
  return 2 * PLATE_PAD.y + podRows * POD.d + (podRows - 1) * POD_ROW_GAP
}

// 판에 두는 파드 줄의 수. 지금 놓인 수가 아니라 가장 작은 파드가 들어갈 수 있는 수로 정한다:
// 파드가 놓이고 빠지는 동안 판과 띠의 자리가 흔들리지 않고, 큰 인스턴스는 큰 판이 된다. 모든 판이 같은 깊이다(클러스터의 인스턴스 종류는 하나다)
function podRowsOf(nodes: readonly ClusterNode[], waitingPods: readonly ClusterPod[]): number {
  const [first] = nodes
  if (first === undefined) return 1
  const { allocatable } = first.usage
  const sizes = new Set([...nodes.flatMap(({ pods }) => pods), ...waitingPods].map(({ requests }) => requests))
  const fits = [...sizes].map(({ cpu, memory }) => Math.floor(Math.min(allocatable.cpu / cpu, allocatable.memory / memory)))
  const most = Math.max(1, ...fits, ...nodes.map(({ pods }) => pods.length))
  return Math.min(Math.ceil(most / PODS_PER_ROW), MAX_POD_ROWS)
}

// 띠 · 상자 · 이름표를 모두 담는 화면의 네모
function boundsOf(bands: readonly PlacedBand[], nodes: readonly PlacedNode[], pending: readonly PlacedPod[], reasonAt: FloorPoint): InsidePlaces['bounds'] {
  const boxes: Box[] = [...bands.map(({ floor }) => ({ ...floor, z: 0, h: 0 })), ...nodes.flatMap(({ plate, pods }) => [plate, ...pods.map(({ box }) => box)]), ...pending.flatMap(({ box }) => [box, { ...box, z: 0, h: 0 }])]
  const points: ScreenPoint[] = boxes.flatMap((box) => Object.values(facesOf(box)).flat())
  const labels = bands.map(({ labelAt }) => project(labelAt).x - ZONE_LABEL_GAP - ZONE_LABEL_W)
  const left = Math.min(...points.map(({ x }) => x), ...labels) - BOUNDS_PAD
  const reason = pending.length > 0 ? [project(reasonAt).x + REASON_W] : []
  const right = Math.max(...points.map(({ x }) => x), ...reason) + BOUNDS_PAD
  const top = Math.min(...points.map(({ y }) => y)) - BOUNDS_PAD
  const bottom = Math.max(...points.map(({ y }) => y)) + BOUNDS_PAD
  return { x: left, y: top, width: right - left, height: bottom - top }
}
