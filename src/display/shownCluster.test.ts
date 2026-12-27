// @vitest-environment node
// SPEC-018 리전마다의 클러스터를 화면이 읽는 곳: 보일 클러스터 · 올리면 뜨는 정보 · 계산이 같은가
import { describe, expect, it } from 'vitest'
import { createClusterReader } from '../cluster/clusterView'
import type { Architecture, ComputeElement } from '../sim/architecture'
import { isDeployment, seoulOnly } from '../sim/products'
import { createState, readResult } from '../sim/step'
import { clusterWith, compute, connect, source } from '../sim/testing'
import { runsSame } from './runsSame'
import { createShownClusterReader, isNodeCapped } from './shownCluster'

function deployment(id: string, count: number, region: string): ComputeElement {
  const element = compute(id, { count })
  if (!isDeployment(element)) throw new Error('EKS 컴퓨트다')
  return { ...element, region }
}

const [SEOUL] = seoulOnly()
// 노드 하나에 파드 넷이 놓인다. 버지니아는 노드 최대가 1 이라 여섯 가운데 둘이 자리가 없다
const TWO: Architecture = {
  duration: 300,
  regions: [SEOUL, { id: 'r1', code: 'us-east-1', cluster: clusterWith({ max: 1 }) }],
  elements: [source('s', 1), deployment('api', 8, SEOUL.id), deployment('usApi', 6, 'r1')],
  connections: [connect('s', 'api'), connect('s', 'usApi')],
}
const RESULT = readResult(createState(TWO))
const SAME = {
  regionId: SEOUL.id,
  current: TWO,
  stepped: TWO,
  nextCluster: () => {
    throw new Error('결과에 있는 것은 결과의 모습을 쓴다')
  },
}

describe('SPEC-018 리전 여럿 — 보일 클러스터', () => {
  it('AC-18 받은 리전의 클러스터다. 다른 리전의 Deployment 를 골랐어도 그렇다. 노드 최대도 그 리전의 설정으로 본다', () => {
    const read = createShownClusterReader()
    const shownOf = (regionId: string, pickedId: string | null) => {
      const shown = read(pickedId, { ...SAME, regionId }, RESULT)
      return shown && [shown.region.code, shown.cluster.nodes.length, isNodeCapped(shown)]
    }
    for (const picked of ['usApi', 'api', null]) {
      expect(shownOf('r1', picked), String(picked)).toEqual(['us-east-1', 1, true])
      expect(shownOf(SEOUL.id, picked), String(picked)).toEqual(['ap-northeast-2', 2, false])
    }
  })

  it('AC-18 그릴 값에는 그 리전의 Deployment 만 있고, 리전이 둘 이상이면 클러스터의 이름에 리전이 든다', () => {
    const data = createClusterReader()(null, { ...SAME, regionId: 'r1' }, RESULT)
    expect(data).toMatchObject({ name: '버지니아 · EKS 클러스터', regionCode: 'us-east-1', deployments: ['usApi'], hasOthers: false, waiting: 2 })
    expect(data?.summary).toMatch(/^버지니아 · EKS 클러스터\. 노드 1\. /)
  })

  it('AC-13 멈춘 동안 옮긴 Deployment 는 새 리전의 결과에 아직 없다: 그것을 고르면, 그리고 떠난 리전은 다음 한 걸음의 모습이다', () => {
    const elements = [...TWO.elements, deployment('usWorker', 1, 'r1')]
    const before: Architecture = { ...TWO, elements }
    const moved: Architecture = { ...before, elements: elements.map((element) => (isDeployment(element) && element.id === 'usApi' ? { ...element, region: SEOUL.id } : element)) }
    const result = readResult(createState(before))
    const next = readResult(createState(moved))
    const read = createShownClusterReader()
    const shownOf = (regionId: string, pickedId: string | null) => read(pickedId, { regionId, current: moved, stepped: before, nextCluster: (id) => next.clusters.get(id) ?? null }, result)
    const deploymentsOf = (regionId: string, pickedId: string | null) => {
      const shown = shownOf(regionId, pickedId)
      if (shown === null) throw new Error('클러스터가 없다')
      expect(shown.drawn).toBe(moved)
      return [...new Set(shown.cluster.nodes.flatMap(({ pods }) => pods.map((pod) => pod.deployment)))].sort()
    }
    expect(deploymentsOf(SEOUL.id, 'usApi')).toEqual(['api', 'usApi'])
    expect(deploymentsOf('r1', null)).toEqual(['usWorker'])
    expect(deploymentsOf('r1', 'usWorker')).toEqual(['usWorker'])
    // 원래 있던 것만 보는 리전은 지금 결과 그대로다
    expect(shownOf(SEOUL.id, 'api')?.drawn).toBe(before)
  })

  it('요소를 다른 리전으로 옮기거나 리전의 값을 바꾸면 계산이 달라진 것이다', () => {
    expect(runsSame(TWO, { ...TWO, regions: [...TWO.regions] })).toBe(false)
    expect(runsSame(TWO, { ...TWO, elements: TWO.elements.map((element) => ({ ...element, x: element.x + 20 })) })).toBe(true)
    expect(runsSame(TWO, { ...TWO, elements: TWO.elements.map((element) => (isDeployment(element) ? { ...element, region: SEOUL.id } : element)) })).toBe(false)
  })
})
