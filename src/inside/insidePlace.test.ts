// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ClusterNode, ClusterPod } from '../cluster/clusterData'
import type { PodRequests } from '../sim/architecture'
import { facesOf, project, type Box, type ScreenPoint } from './iso'
import { MAX_PLATE_PODS, MAX_PLATES, placeInside, type InsidePlaces } from './insidePlace'
import { PLATE_H, PLATE_LOW_H, POD, REASON_W, ZONE_LABEL_GAP, ZONE_LABEL_W } from './insideSize'

const LARGE: PodRequests = { cpu: 1930, memory: 7518 }

function podOf(requests: PodRequests = { cpu: 450, memory: 1024 }, workload = 'api', state: ClusterPod['state'] = 'running'): ClusterPod {
  return { deployment: workload, workload, state, version: 1, fresh: false, other: false, down: false, requests }
}

function nodeOf(number: number, pods: readonly ClusterPod[] = [], allocatable = LARGE): ClusterNode {
  return { number, ready: true, usage: { used: { cpu: 0, memory: 0 }, allocatable }, pods }
}

function repeat<T>(count: number, of: (index: number) => T): T[] {
  return Array.from({ length: count }, (_, index) => of(index))
}

function place(nodes: readonly ClusterNode[], waiting = 0): InsidePlaces {
  return placeInside({ nodes, waiting, waitingPods: repeat(Math.min(waiting, 8), () => podOf(undefined, 'api', 'waiting')) })
}

// 그리는 차례의 모든 상자: 노드마다 판 → 그 위의 파드, 맨 뒤에 Pending
function drawn({ nodes, pending }: InsidePlaces): Box[] {
  return [...nodes.flatMap(({ plate, pods }) => [plate, ...pods.map(({ box }) => box)]), ...pending.pods.map(({ box }) => box)]
}

// a 가 b 를 가릴 수 있는가. 보는 쪽으로 갈수록 x · y · z 가 모두 커지므로, 세 축 모두에서 a 의 앞 끝이 b 의 뒤 끝보다 앞이어야 가린다
function mayCover(a: Box, b: Box): boolean {
  return a.x + a.w > b.x && a.y + a.d > b.y && a.z + a.h > b.z
}

// 볼록한 다각형 안의 점인가: 모든 변의 같은 쪽에 있다
function isInside({ x, y }: ScreenPoint, face: readonly ScreenPoint[]): boolean {
  const sides = face.map((from, index) => {
    const to = face[(index + 1) % face.length]
    return (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x)
  })
  return sides.every((side) => side > 0) || sides.every((side) => side < 0)
}

describe('SPEC-017 안쪽 화면의 자리', () => {
  const FULL = place(repeat(30, (index) => nodeOf(index + 1, repeat(16, () => podOf({ cpu: 100, memory: 256 })))), 8)

  it('AC-8 뒤의 것이 먼저 그려진다: 먼저 그린 상자가 나중에 그린 상자를 가리는 자리에 없다', () => {
    const boxes = drawn(FULL)
    expect(boxes).toHaveLength(30 + 30 * 16 + 8)
    const wrong = boxes.flatMap((earlier, index) => boxes.slice(index + 1).filter((later) => mayCover(earlier, later)))
    expect(wrong).toEqual([])
  })

  it('AC-8 상자끼리 파고들지 않는다: 파드는 제 판 위에 딱 얹혀 있다', () => {
    for (const { plate, pods } of FULL.nodes) {
      for (const { box } of pods) {
        expect(box.z).toBe(PLATE_H)
        expect(box.x).toBeGreaterThan(plate.x)
        expect(box.y).toBeGreaterThan(plate.y)
        expect(box.x + box.w).toBeLessThan(plate.x + plate.w)
        expect(box.y + box.d).toBeLessThan(plate.y + plate.d)
      }
    }
  })

  it('노드는 제 영역의 띠 위에 왼쪽부터 번호 차례로 놓이고, 띠는 뒤에서 앞으로 2a · 2b · 2c 다', () => {
    const { bands, nodes } = place(repeat(7, (index) => nodeOf(index + 1)))
    expect(bands.map(({ zone }) => zone)).toEqual(['a', 'b', 'c'])
    expect(bands.map(({ floor }) => floor.y)).toEqual(bands.map(({ floor }) => floor.y).sort((a, b) => a - b))
    expect(nodes.map(({ node }) => node.number)).toEqual([1, 4, 7, 2, 5, 3, 6])
    for (const { node, plate } of nodes) {
      const band = bands[(node.number - 1) % 3].floor
      expect(plate.y).toBeGreaterThan(band.y)
      expect(plate.y + plate.d).toBeLessThan(band.y + band.d)
      expect(plate.x + plate.w).toBeLessThan(band.x + band.w)
    }
    const [first, fourth, seventh] = nodes.map(({ plate }) => plate.x)
    expect(first).toBeLessThan(fourth)
    expect(fourth).toBeLessThan(seventh)
  })

  it('파드는 한 줄에 넷, 놓인 차례로 뒤 줄부터 채운다', () => {
    const [{ pods }] = place([nodeOf(1, repeat(6, (index) => podOf({ cpu: 300, memory: 512 }, `w${index}`)))]).nodes
    const [first, , , fourth, fifth] = pods
    expect(pods.map(({ pod }) => pod.workload)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5'])
    expect(fourth.box.y).toBe(first.box.y)
    expect(fourth.box.x).toBeGreaterThan(first.box.x)
    expect(fifth.box.x).toBe(first.box.x)
    expect(fifth.box.y).toBeGreaterThanOrEqual(first.box.y + POD.d)
  })

  it('판의 깊이는 노드에 들어갈 수 있는 파드의 수로 정해져, 파드가 놓이는 동안 자리가 흔들리지 않는다', () => {
    const small = { cpu: 200, memory: 512 } // large 에 아홉까지 → 세 줄
    const plateOf = (count: number) => place([nodeOf(1, repeat(count, () => podOf(small)))]).nodes[0].plate
    expect(plateOf(1)).toEqual(plateOf(9))
    expect(plateOf(9).d).toBeGreaterThan(place([nodeOf(1, [podOf()])]).nodes[0].plate.d)
  })

  it('노드가 셋이든 여섯이든 띠의 길이가 같다(넷째 노드가 떠도 띠가 늘지 않는다)', () => {
    const lengthOf = (count: number) => place(repeat(count, (index) => nodeOf(index + 1))).bands[0].floor.w
    expect(lengthOf(3)).toBe(lengthOf(6))
    expect(lengthOf(7)).toBeGreaterThan(lengthOf(6))
  })

  it('노드가 없어도 띠 셋은 있고, "노드가 없습니다"의 자리는 가운데 띠의 가운데다', () => {
    const { bands, nodes, middle } = place([])
    expect(bands).toHaveLength(3)
    expect(nodes).toEqual([])
    const { x, y, w, d } = bands[1].floor
    expect(middle).toEqual({ x: x + w / 2, y: y + d / 2, z: 0 })
  })

  it('AC-13 뜨는 중인 노드의 판은 같은 자리에 낮게 있고, 뜨면 높이만 바뀐다', () => {
    const starting = { ...nodeOf(4), ready: false }
    const plateOf = (last: ClusterNode) => place([nodeOf(1), nodeOf(2), nodeOf(3), last]).nodes.find(({ node }) => node.number === 4)?.plate
    expect(plateOf(starting)?.h).toBe(PLATE_LOW_H)
    expect(plateOf(nodeOf(4))).toEqual({ ...plateOf(starting), h: PLATE_H })
  })

  it.each([1, 4, 8])('AC-12 걸린 까닭은 떠 있는 상자 %i개의 첫 줄 오른쪽 곁이고, 그림의 네모 안이다', (waiting) => {
    const { pending, reasonAt, bounds } = place([nodeOf(1, [podOf()])], waiting)
    const last = pending.pods[Math.min(waiting, 4) - 1].box
    expect(reasonAt.x).toBeGreaterThan(last.x + last.w)
    const { x, y } = project(reasonAt)
    expect(x + REASON_W).toBeLessThanOrEqual(bounds.x + bounds.width)
    expect(y).toBeGreaterThan(bounds.y)
    expect(Math.abs(y - project({ x: last.x + last.w, y: last.y, z: last.z }).y)).toBeLessThan(POD.h)
  })

  it.each([1, 9, 40])('AC-12 걸린 까닭은 노드가 %i개여도 떠 있는 상자나 노드의 판(옆면의 막대)을 덮지 않는다', (count) => {
    const places = place(repeat(count, (index) => nodeOf(index + 1, [podOf()])), 8)
    const { x, y } = project(places.reasonAt)
    const faces = drawn(places).flatMap((box) => Object.values(facesOf(box)))
    const spots = repeat(REASON_W / 4, (index) => index * 4).flatMap((left) => [-7, 0, 7].map((dy) => ({ x: x + left, y: y + dy })))
    expect(spots.filter((spot) => faces.some((face) => isInside(spot, face)))).toEqual([])
  })

  it('Pending 은 가장 높은 파드보다 높이 떠 있고, 모든 띠의 앞, 오른쪽 끝에 모인다', () => {
    const { bands, pending } = place([nodeOf(1, [podOf()])], 5)
    const front = bands[2].floor
    expect(pending.pods).toHaveLength(5)
    for (const { box } of pending.pods) {
      expect(box.z).toBeGreaterThan(PLATE_H + POD.h)
      expect(box.y).toBeGreaterThanOrEqual(front.y + front.d)
      expect(box.x).toBeGreaterThan(front.x + front.w / 2)
      expect(box.x + box.w).toBeLessThanOrEqual(front.x + front.w)
    }
  })

  it.each([1, 2, 3, 4])('영역의 이름표는 어느 판이나 파드와도 겹치지 않는다(파드 %i줄)', (rows) => {
    const requests = { cpu: Math.floor(1930 / (rows * 4)), memory: 128 }
    const places = place(repeat(6, (index) => nodeOf(index + 1, repeat(rows * 4, () => podOf(requests)))))
    const faces = drawn(places).flatMap((box) => Object.values(facesOf(box)))
    for (const { labelAt } of places.bands) {
      const { x, y } = project(labelAt)
      const spots = repeat(27, (index) => index * 4).flatMap((left) => [-7, 0, 7].map((dy) => ({ x: x - ZONE_LABEL_GAP - ZONE_LABEL_W + left, y: y + dy })))
      expect(spots.filter((spot) => faces.some((face) => isInside(spot, face)))).toEqual([])
    }
  })

  it('그림의 네모(bounds)가 띠와 모든 상자를 담는다', () => {
    for (const places of [FULL, place([]), place([nodeOf(1, [podOf()])], 1)]) {
      const { x, y, width, height } = places.bounds
      const corners: ScreenPoint[] = [
        ...drawn(places).flatMap((box) => Object.values(facesOf(box)).flat()),
        ...places.bands.flatMap(({ floor }) => [project({ ...floor, z: 0 }), project({ x: floor.x + floor.w, y: floor.y + floor.d, z: 0 })]),
      ]
      for (const corner of corners) {
        expect(corner.x).toBeGreaterThanOrEqual(x)
        expect(corner.x).toBeLessThanOrEqual(x + width)
        expect(corner.y).toBeGreaterThanOrEqual(y)
        expect(corner.y).toBeLessThanOrEqual(y + height)
      }
    }
  })
})

describe('SPEC-017 AC-16 그리는 끝', () => {
  const tiny = () => podOf({ cpu: 50, memory: 128 })

  it.each([
    [16, 16, 0],
    [17, 16, 1],
    [58, 16, 42],
  ])('노드 하나에 파드 %i 개면 %i 개를 그리고 나머지는 %i 개다', (count, shown, more) => {
    const [node] = place([nodeOf(1, repeat(count, tiny))]).nodes
    expect(MAX_PLATE_PODS).toBe(16)
    expect(node.pods).toHaveLength(shown)
    expect(node.more).toBe(more)
  })

  it.each([
    [8, 8, 0],
    [9, 8, 1],
    [1200, 8, 1192],
  ])('Pending 이 %i 개면 %i 개를 그리고 나머지는 %i 개다', (waiting, shown, more) => {
    const { pending } = place([nodeOf(1)], waiting)
    expect(pending.pods).toHaveLength(shown)
    expect(pending.more).toBe(more)
  })

  it('노드 30 은 모두 그린다', () => {
    const { nodes, bands } = place(repeat(30, (index) => nodeOf(index + 1)))
    expect(nodes).toHaveLength(30)
    expect(bands.map(({ more }) => more)).toEqual([0, 0, 0])
  })

  it('노드 40 이면 번호 차례로 30까지 그리고, 나머지 열은 제 영역의 띠에 센다', () => {
    const { nodes, bands } = place(repeat(40, (index) => nodeOf(index + 1)))
    expect(MAX_PLATES).toBe(30)
    expect(nodes.map(({ node }) => node.number).sort((a, b) => a - b)).toEqual(repeat(30, (index) => index + 1))
    expect(bands.map(({ more }) => more)).toEqual([4, 3, 3])
  })
})
