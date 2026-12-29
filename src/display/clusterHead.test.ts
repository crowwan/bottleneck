// 클러스터 틀의 머리(SPEC-010 "캔버스의 틀")의 값과 글자
import { describe, expect, it } from 'vitest'
import { FIRST_REGION_ID, type Architecture } from '../sim/architecture'
import type { ClusterResult } from '../sim/cluster'
import { createElement, seoulOnly } from '../sim/products'
import { createState, readResult, step, type SimState } from '../sim/step'
import { withNodes } from '../sim/testing'
import { clusterHeadLabel, clusterHeadOf, createClusterHeadReader } from './clusterHead'
import type { ClusterArchitectures, ShownCluster } from './shownCluster'

function cluster(ups: readonly boolean[], pending = 0): ClusterResult {
  return {
    instanceType: 'm7g.large',
    nodes: ups.map((up, index) => ({ number: index + 1, up, upAt: 0, used: { cpu: 0, memory: 0 }, pods: [] })),
    pending: pending === 0 ? [] : [{ deployment: 'api', version: 1, count: pending }],
  }
}

// 노드 최대가 셋인 클러스터의 모습
function shown(ups: readonly boolean[], pending = 0): ShownCluster {
  const drawn = withNodes(architectureWith('api'), { max: 3 })
  return { cluster: cluster(ups, pending), region: drawn.regions[0], result: readResult(createState(drawn)), drawn }
}

function architectureWith(...ids: string[]): Architecture {
  return {
    duration: 300,
    regions: seoulOnly(),
    elements: ids.map((id, index) => createElement('eks', { id, name: id, x: index * 200, y: 0 })),
    connections: [],
  }
}

// state 는 stepped 로 걸은 상태, current 는 그 뒤에 고친 것
function readingOf(current: Architecture, stepped: Architecture, state: SimState): ClusterArchitectures {
  return { regionId: FIRST_REGION_ID, current, stepped, nextResult: () => readResult(step(current, state)) }
}

describe('SPEC-010 캔버스의 틀 — 머리', () => {
  it('AC-16 뜬 노드와 뜨는 중인 노드를 따로 센다', () => {
    expect(clusterHeadOf(shown([true, true, false]))).toEqual({ up: 2, starting: 1, capped: false })
  })

  it('AC-16 자리 없는 파드가 있는데 노드 수가 노드 최대면 걸린 것이다. 뜨는 중인 노드도 센다', () => {
    expect(clusterHeadOf(shown([true, true, false], 1)).capped).toBe(true)
    expect(clusterHeadOf(shown([true, true], 1)).capped).toBe(false)
    expect(clusterHeadOf(shown([true, true, true])).capped).toBe(false)
  })

  it('AC-16 이름은 0 인 것을 빼고 읽고, 고른 채면 요소 블록처럼 "고름"으로 끝난다', () => {
    expect(clusterHeadLabel({ up: 3, starting: 0, capped: false }, false)).toBe('EKS 클러스터, 노드 3')
    expect(clusterHeadLabel({ up: 3, starting: 1, capped: true }, true)).toBe('EKS 클러스터, 노드 3, 뜨는 중 1, 노드 최대, 고름')
  })

  it('AC-16 아직 걸음이 없으면 처음 상태의 수다(파드 8개, 노드당 4개)', () => {
    const architecture = architectureWith('api')

    expect(createClusterHeadReader()(null, readingOf(architecture, architecture, createState(architecture)), readResult(createState(architecture)))).toMatchObject({ up: 2, starting: 0 })
  })

  it('AC-16 멈춘 동안 처음 놓은 Deployment 는 결과에 없어도 처음 상태의 수가 보인다', () => {
    const before = architectureWith()
    const current = architectureWith('api')

    expect(createClusterHeadReader()(null, readingOf(current, before, createState(before)), readResult(createState(before)))).toMatchObject({ up: 2, starting: 0 })
    expect(createClusterHeadReader()(null, readingOf(before, before, createState(before)), readResult(createState(before)))).toBeNull()
  })

  it('수가 그대로인 걸음에는 같은 객체라 머리를 다시 그리지 않는다', () => {
    const architecture = architectureWith('api', 'worker')
    const read = createClusterHeadReader()
    const first = createState(architecture)

    const head = read(null, readingOf(architecture, architecture, first), readResult(first))
    expect(head).not.toBeNull()
    expect(read(null, readingOf({ ...architecture }, architecture, first), readResult(step(architecture, first)))).toBe(head)
  })
})
