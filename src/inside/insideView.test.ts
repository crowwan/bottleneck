// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ClusterArchitectures } from '../display/shownCluster'
import { FIRST_REGION_ID, type Architecture, type ComputeElement } from '../sim/architecture'
import { exampleById, type ExampleId } from '../sim/examples'
import { createElement, isDeployment, seoulOnly } from '../sim/products'
import { readResult, step } from '../sim/step'
import { clusterWith, compute, ONE_SECOND, run } from '../sim/testing'
import { createInsideReader, type InsideData } from './insideView'

const unused = () => {
  throw new Error('결과에 있는 것은 결과의 모습을 쓴다')
}
const same = (architecture: Architecture): ClusterArchitectures => ({ regionId: FIRST_REGION_ID, current: architecture, stepped: architecture, nextCluster: unused })

function deploymentOf(architecture: Architecture, id: string): ComputeElement {
  const found = architecture.elements.filter(isDeployment).find((element) => element.id === id)
  if (found === undefined) throw new Error(`Deployment ${id} 가 없다`)
  return found
}

function insideAt(architecture: Architecture, seconds: number, pickedId: string | null = null): InsideData {
  const picked = pickedId === null ? null : deploymentOf(architecture, pickedId)
  const data = createInsideReader()(picked, same(architecture), readResult(run(architecture, seconds * ONE_SECOND)))
  if (data === null) throw new Error('클러스터가 없다')
  return data
}

const example = (id: ExampleId) => exampleById(id).architecture

function clusterOnly(elements: Architecture['elements'], cluster = clusterWith({})): Architecture {
  return { duration: 360, regions: seoulOnly(cluster), elements, connections: [] }
}

describe('SPEC-017 안쪽 화면의 그릴 값', () => {
  it('AC-11 Deployment 마다의 사용률이 계산의 결과와 같다', () => {
    const architecture = example('sharedNodes')
    const { elements } = readResult(run(architecture, 180 * ONE_SECOND))
    const { utilizations } = insideAt(architecture, 180)
    expect([...utilizations.keys()]).toEqual(['api', 'worker'])
    for (const [id, utilization] of utilizations) expect(utilization).toBe(elements.get(id)?.utilization)
  })

  it('이름이 같은 Deployment 둘도 id 로 갈린다', () => {
    const { elements, ...rest } = example('sharedNodes')
    const data = insideAt({ ...rest, elements: elements.map((element) => ({ ...element, name: 'EKS' })) }, 60, 'api')
    expect(data.utilizations.get('api')).not.toBe(data.utilizations.get('worker'))
    expect(data.cluster.nodes[0].pods.map(({ deployment, workload, other }) => [deployment, workload, other])).toEqual([
      ['api', 'EKS', false],
      ['api', 'EKS', false],
      ['worker', 'EKS', true],
      ['worker', 'EKS', true],
    ])
  })

  it('클러스터의 모습 · 사용률 · 까닭이 그대로면 앞의 객체를 그대로 주고, 사용률만 바뀌면 클러스터의 모습은 그대로다', () => {
    const architecture = example('sharedNodes')
    const read = createInsideReader()
    const before = run(architecture, 59 * ONE_SECOND) // 1:00 에 트래픽이 뛴다
    const [first, again, later] = [before, before, run(architecture, 5 * ONE_SECOND, before)].map((state) => read(deploymentOf(architecture, 'worker'), same(architecture), readResult(state)))
    expect(again).toBe(first)
    expect(later).not.toBe(first)
    expect(later?.cluster).toBe(first?.cluster)
  })

  it('Deployment 가 없으면 null, 결과에 아직 없는 Deployment 의 사용률은 0 이다', () => {
    const before = clusterOnly([createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 })])
    const state = run(before, 1)
    expect(createInsideReader()(null, same(before), readResult(state))).toBeNull()
    const after = clusterOnly([...before.elements, compute('api', { count: 2 })])
    const data = createInsideReader()(null, { regionId: FIRST_REGION_ID, current: after, stepped: before, nextCluster: (region) => readResult(step(after, state)).clusters.get(region) ?? null }, readResult(state))
    expect(data?.utilizations).toEqual(new Map([['api', 0]]))
    expect(data?.cluster.nodes[0].pods).toHaveLength(2)
  })

  describe('AC-12 자리 없는 파드가 기다리는 까닭', () => {
    const BIG = { cpu: 4000, memory: 1024 } // m7g.large 에 들어가지 않는다

    it('기다리는 것이 없으면 까닭도 없고, 노드가 뜨면 놓일 것이면 노드를 기다린다', () => {
      expect(insideAt(example('autoscaleApi'), 60).waitingFor).toBeNull()
      expect(insideAt(example('autoscaleApi'), 76).waitingFor).toBe('starting')
    })

    it('노드 최대에 걸리면 노드 최대, 빈 노드에도 들어가지 않으면 노드보다 큰 파드다', () => {
      expect(insideAt(clusterOnly([compute('api', { count: 12 })], clusterWith({ max: 2 })), 1).waitingFor).toBe('nodes')
      expect(insideAt(clusterOnly([compute('api', { requests: BIG })]), 1, 'api').waitingFor).toBe('oversized')
    })

    it('고른 Deployment 의 것이 기다리면 그것의 까닭, 다른 것만 기다리면 다른 것의 까닭이다', () => {
      const small = compute('api', { count: 12 })
      const big = compute('batch', { count: 1, requests: BIG })
      const both = clusterOnly([small, big], clusterWith({ max: 2 }))
      expect(insideAt(both, 1, 'api').waitingFor).toBe('nodes')
      expect(insideAt(both, 1, 'batch').waitingFor).toBe('oversized')
      expect(insideAt(clusterOnly([compute('api', { count: 2 }), big]), 1, 'api').waitingFor).toBe('oversized')
    })
  })
})
