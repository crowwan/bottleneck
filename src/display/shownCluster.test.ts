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
  current: TWO,
  stepped: TWO,
  nextCluster: () => {
    throw new Error('결과에 있는 것은 결과의 모습을 쓴다')
  },
}

describe('SPEC-018 리전 여럿 — 보일 클러스터', () => {
  it('Deployment 를 골랐으면 그것이 든 리전의 클러스터이고, 고르지 않았으면 첫 리전의 것이다. 노드 최대도 그 리전의 설정으로 본다', () => {
    const read = createShownClusterReader()
    const shownOf = (pickedId: string | null) => {
      const shown = read(pickedId, SAME, RESULT)
      return shown && [shown.region.code, shown.cluster.nodes.length, isNodeCapped(shown)]
    }
    expect(shownOf('usApi')).toEqual(['us-east-1', 1, true])
    expect(shownOf('api')).toEqual(['ap-northeast-2', 2, false])
    expect(shownOf(null)).toEqual(['ap-northeast-2', 2, false])
  })

  it('그릴 값에는 그 리전의 Deployment 만 있고 리전의 코드가 있다', () => {
    const data = createClusterReader()(deployment('usApi', 6, 'r1'), SAME, RESULT)
    expect(data).toMatchObject({ regionCode: 'us-east-1', deployments: ['usApi'], hasOthers: false, waiting: 2 })
  })

  it('요소를 다른 리전으로 옮기거나 리전의 값을 바꾸면 계산이 달라진 것이다', () => {
    expect(runsSame(TWO, { ...TWO, regions: [...TWO.regions] })).toBe(false)
    expect(runsSame(TWO, { ...TWO, elements: TWO.elements.map((element) => ({ ...element, x: element.x + 20 })) })).toBe(true)
    expect(runsSame(TWO, { ...TWO, elements: TWO.elements.map((element) => (isDeployment(element) ? { ...element, region: SEOUL.id } : element)) })).toBe(false)
  })
})
