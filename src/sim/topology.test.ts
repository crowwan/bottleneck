// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from './architecture'
import { createElement, DEFAULT_CLUSTER } from './products'
import { topologyOf } from './topology'

function place(id: string) {
  return { id, name: id, x: 0, y: 0 }
}

// 놓인 순서를 일부러 연결 방향과 거꾸로 둔다
const ARCHITECTURE: Architecture = {
  duration: 300,
  cluster: DEFAULT_CLUSTER,
  elements: [
    createElement('rdsSmall', place('d')),
    createElement('elasticache', place('k')),
    createElement('eks', place('api')),
    createElement('user', place('s')),
  ],
  connections: [
    createConnection('k-d', 'k', 'd'),
    createConnection('api-k', 'api', 'k'),
    createConnection('s-api', 's', 'api'),
  ],
}

describe('SPEC-001 흐름 계산 — 연결 방향 순서', () => {
  it('요소는 연결 방향 순서로 놓인다(앞 요소가 늘 뒤 요소보다 먼저)', () => {
    expect(topologyOf(ARCHITECTURE).order.map((element) => element.id)).toEqual(['s', 'api', 'k', 'd'])
  })

  it('순서가 정해지지 않는 요소끼리는 아키텍처에 놓인 순서를 따른다', () => {
    const architecture: Architecture = {
      duration: 300,
      cluster: DEFAULT_CLUSTER,
      elements: [createElement('user', place('b')), createElement('user', place('a')), createElement('eks', place('c'))],
      connections: [createConnection('a-c', 'a', 'c'), createConnection('b-c', 'b', 'c')],
    }
    expect(topologyOf(architecture).order.map((element) => element.id)).toEqual(['b', 'a', 'c'])
  })

  it('요소마다 들어오는 연결과 나가는 연결을 모아 둔다', () => {
    const topology = topologyOf(ARCHITECTURE)
    expect(topology.incoming('api').map((connection) => connection.id)).toEqual(['s-api'])
    expect(topology.outgoing('api').map((connection) => connection.id)).toEqual(['api-k'])
    expect(topology.incoming('s')).toEqual([])
  })

  it('순서는 아키텍처가 바뀔 때만 다시 구한다(같은 아키텍처면 구해 둔 것을 쓴다)', () => {
    const first = topologyOf(ARCHITECTURE)
    expect(topologyOf(ARCHITECTURE)).toBe(first)
    expect(topologyOf({ ...ARCHITECTURE })).not.toBe(first)
  })
})
