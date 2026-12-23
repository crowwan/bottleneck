// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { PodRequests } from './architecture'
import { DEFAULT_REQUESTS } from './products'
import { emptyRoomOf, fitOf, fits, nodesNeeded, packPods, type Room } from './room'

describe('SPEC-012 노드의 크기 — 자리 재기', () => {
  const room: Room = { cpu: 1000, memory: 2000, pods: 3 }

  it.each<[string, PodRequests, Room, boolean]>([
    ['셋이 모두 꼭 맞으면 들어간다', { cpu: 1000, memory: 2000 }, { ...room, pods: 1 }, true],
    ['CPU 만 1m 넘으면 들어가지 않는다', { cpu: 1001, memory: 2000 }, room, false],
    ['메모리만 1Mi 넘으면 들어가지 않는다', { cpu: 1000, memory: 2001 }, room, false],
    ['파드 수 상한에 닿았으면 남은 양이 있어도 들어가지 않는다', { cpu: 10, memory: 16 }, { ...room, pods: 0 }, false],
  ])('AC-3 %s', (_, requests, left, expected) => {
    expect(fits(left, requests)).toBe(expected)
  })

  it('빈 노드에 놓이는 수와 먼저 차는 것: 기본값은 CPU 로 넷이고, 같이 차면 CPU·메모리·파드 수 상한의 차례로 앞의 것이다', () => {
    const large = emptyRoomOf('m7g.large')
    expect(fitOf(large, DEFAULT_REQUESTS)).toEqual({ count: 4, limitedBy: 'cpu' })
    expect(fitOf(large, { cpu: 250, memory: 3072 })).toEqual({ count: 2, limitedBy: 'memory' })
    expect(fitOf(large, { cpu: 10, memory: 16 })).toEqual({ count: 29, limitedBy: 'pods' })
    expect(fitOf(large, { cpu: 1931, memory: 16 })).toEqual({ count: 0, limitedBy: 'cpu' })
    expect(fitOf(room, { cpu: 500, memory: 1000 })).toEqual({ count: 2, limitedBy: 'cpu' })
    expect(fitOf({ ...room, pods: 2 }, { cpu: 400, memory: 1000 })).toEqual({ count: 2, limitedBy: 'cpu' })
    expect(fitOf({ ...room, pods: 2 }, { cpu: 100, memory: 1000 })).toEqual({ count: 2, limitedBy: 'memory' })
  })

  it('앞에서부터 처음 들어가는 곳에 담고, 담은 만큼 남은 양이 준다', () => {
    const bins = [{ node: 1, room }, { node: 2, room: { cpu: 100, memory: 2000, pods: 3 } }, { node: 3, room }]
    expect(packPods(bins, { cpu: 400, memory: 100 }, 3)).toEqual([1, 1, 3])
    expect(bins.map((bin) => bin.room)).toEqual([
      { cpu: 200, memory: 1800, pods: 1 },
      { cpu: 100, memory: 2000, pods: 3 },
      { cpu: 600, memory: 1900, pods: 2 },
    ])
    expect(packPods(bins, { cpu: 400, memory: 100 }, 9)).toEqual([3])
  })

  it('AC-11 메모리가 먼저 차는 파드는 메모리가 큰 인스턴스에서 노드가 덜 들고, 빈 노드에도 들어가지 않으면 노드를 두지 않는다', () => {
    const worker = { cpu: 250, memory: 3072 }
    expect(nodesNeeded('m7g.large', worker, 8)).toBe(4)
    expect(nodesNeeded('r7g.large', worker, 8)).toBe(2)
    expect(nodesNeeded('m7g.large', { cpu: 2000, memory: 16 }, 8)).toBe(0)
  })
})
