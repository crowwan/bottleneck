import { describe, expect, it } from 'vitest'
import { createConnection, DEFAULT_DURATION, FIRST_REGION_ID, type Architecture, type AutoscaleSettings, type ComputeElement, type InstanceType, type NodeSettings, type PodRequests } from '../sim/architecture'
import type { ClusterResult, PodPhase, PodResult } from '../sim/cluster'
import { createElement, PRODUCTS, DEFAULT_CLUSTER, seoulOnly } from '../sim/products'
import { createState, readResult, step, withRollout, type SimResult, type SimState } from '../sim/step'
import { clusterOf } from '../sim/testing'
import { createClusterHeadReader } from '../display/clusterHead'
import type { ShownCluster } from '../display/shownCluster'
import { MAX_WAITING_PODS, type ClusterData, type ClusterPod } from './clusterData'
import { cappedByOf, clusterDataOf, createClusterReader, createRunningPodsReader, pickedClusterOf, type Workload } from './clusterView'

const EKS = PRODUCTS.eks.settings
// 기본 요청량(450m · 1,024Mi)의 파드 count 개가 쓴 양
const usedBy = (count: number): PodRequests => ({ cpu: EKS.requests.cpu * count, memory: EKS.requests.memory * count })
// 도는 중 4(노드 1) + 도는 중 1·뜨는 중 2(노드 2) + 뜨는 중인 노드 3, 자리 없음 1
const GROWING: ClusterResult = {
  instanceType: 'm7g.large',
  nodes: [
    { number: 1, up: true, upAt: 0, used: usedBy(4), pods: podsOf('api', 'running', 'running', 'running', 'running') },
    { number: 2, up: true, upAt: 60, used: usedBy(3), pods: podsOf('api', 'running', 'starting', 'starting') },
    { number: 3, up: false, upAt: 120, used: usedBy(0), pods: [] },
  ],
  pending: [{ deployment: 'api', version: 1, count: 1 }],
}

function podsOf(deployment: string, ...phases: PodPhase[]): PodResult[] {
  return phases.map((phase) => ({ deployment, version: 1, phase }))
}

const API: Workload = { id: 'api', name: 'API 서버', down: false, requests: EKS.requests, newVersion: null }
const WORKER: Workload = { id: 'worker', name: '워커', down: false, requests: EKS.requests, newVersion: null }

// 칸마다의 상태만
function statesOf(data: ClusterData | null): string[][] {
  return data?.nodes.map(({ pods }) => pods.map(({ state }) => state)) ?? []
}

// 받은 Deployment 들의 문서가 낸 모습
function shownOf(cluster: ClusterResult, elements: readonly ComputeElement[], nodes: Partial<NodeSettings> = {}): ShownCluster {
  const regions = seoulOnly({ nodes: { ...DEFAULT_CLUSTER.nodes, ...nodes } })
  const drawn: Architecture = { duration: DEFAULT_DURATION, regions, elements, connections: [] }
  return { cluster, region: regions[0], result: readResult(createState(drawn)), drawn }
}

type Change = { count?: number; requests?: PodRequests; autoscale?: Partial<AutoscaleSettings> }

function eks(id: string, { count = 3, requests = EKS.requests, autoscale }: Change = {}): ComputeElement {
  return {
    id,
    name: id,
    x: 0,
    y: 0,
    region: FIRST_REGION_ID,
    product: 'eks',
    kind: 'compute',
    settings: { ...EKS, count, requests, autoscale: { ...EKS.autoscale, enabled: true, ...autoscale } },
  }
}

// 사용자(초당 600) → 컴퓨트. 파드 하나의 처리 한도는 초당 약 133
function architectureWith(compute: ComputeElement): Architecture {
  const user = createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 })
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  return {
    duration: DEFAULT_DURATION,
    regions: seoulOnly(),
    elements: [{ ...user, settings: { ...user.settings, requestsPerSecond: 600 } }, compute],
    connections: [createConnection('c1', 'user', compute.id)],
  }
}

function run(architecture: Architecture, seconds: number, from: SimState = createState(architecture)): SimState {
  let state = from
  for (let count = 0; count < Math.round(seconds / 0.05); count += 1) state = step(architecture, state)
  return state
}

// 고친 것이 없는 때: 지금 아키텍처가 결과를 낸 아키텍처다
const same = (architecture: Architecture) => ({ regionId: FIRST_REGION_ID, current: architecture, stepped: architecture, nextResult: unused })

// 결과에 있는 Deployment 는 다음 걸음을 미리 보지 않는다
function unused(): never {
  throw new Error('결과에 있는 것은 결과의 모습을 쓴다')
}

// 멈춘 동안 고친 때: state 는 stepped 로 걸은 상태, current 는 고친 것
const edited = (current: Architecture, stepped: Architecture, state: SimState) => ({
  current,
  stepped,
  regionId: FIRST_REGION_ID,
  nextResult: () => readResult(step(current, state)),
})

describe('SPEC-006 클러스터 칸의 그릴 값', () => {
  it('AC-18 AC-19·SPEC-012 노드마다 놓인 파드만 있고(빈자리 칸은 없다), 자리 없는 수는 따로다', () => {
    const data = clusterDataOf(GROWING, [API], 'api', null, 'ap-northeast-2')

    expect(statesOf(data)).toEqual([
      ['running', 'running', 'running', 'running'],
      ['running', 'starting', 'starting'],
      [],
    ])
    expect(data.nodes.map(({ number, ready }) => [number, ready])).toEqual([[1, true], [2, true], [3, false]])
    expect(data).toMatchObject({ name: 'API 서버', running: 5, readyNodes: 2, waiting: 1, hasOthers: false })
  })

  it('SPEC-022 AC-11 AC-14 준비 전과 Terminating 인 파드도 놓인 차례에 저마다의 상태로 있고, 노드의 막대는 Terminating 의 요청량까지 찬 것이다', () => {
    const nodes = [{ number: 1, up: true, upAt: 0, used: usedBy(4), pods: podsOf('api', 'running', 'terminating', 'notReady', 'starting') }]
    const data = clusterDataOf({ instanceType: 'm7g.large', nodes, pending: [] }, [API], 'api', null, 'ap-northeast-2')

    expect(statesOf(data)).toEqual([['running', 'terminating', 'notReady', 'starting']])
    expect(data.nodes[0].usage.used).toEqual(usedBy(4))
    expect(data.running).toBe(1)
    expect(data.workloads).toEqual([{ id: 'api', name: 'API 서버', running: 1, starting: 1, notReady: 1, waiting: 0, terminating: 1 }])
  })

  it('SPEC-022 AC-12 멈춘 동안 준비까지와 끝나는 시간을 바꾸면 범례의 상태가 바로 따라 바뀐다. 바뀌지 않으면 앞의 객체 그대로다', () => {
    const before = architectureWith(eks('api', { autoscale: { readyTime: 0, terminationTime: 0 } }))
    const after = architectureWith(eks('api'))
    const state = run(before, 1)
    const read = createClusterReader()
    const plain = read(null, same(before), readResult(state))
    expect(plain?.states).toEqual(['running', 'starting', 'waiting'])
    expect(read(null, same(before), readResult(state))).toBe(plain)
    expect(read(null, edited(after, before, state), readResult(state))?.states).toEqual(['waiting', 'starting', 'notReady', 'running', 'terminating'])
  })

  it('AC-26 요약 문장에 노드와 파드의 수가 있고, 0 인 것은 빼고, 걸린 까닭은 뒤에 붙는다', () => {
    const summary = (cluster: ClusterResult, cappedBy: ClusterData['cappedBy'] = null) => clusterDataOf(cluster, [API], 'api', cappedBy, 'ap-northeast-2').summary
    expect(summary(GROWING)).toBe('EKS 클러스터. 노드 2, 뜨는 중 1. CPU 82%, 메모리 48%. API 서버 파드 Running 5, ContainerCreating 2, Pending 1')
    expect(summary({ ...GROWING, pending: [], nodes: GROWING.nodes.slice(0, 1) })).toBe('EKS 클러스터. 노드 1. CPU 93%, 메모리 54%. API 서버 파드 Running 4')
    expect(summary({ ...GROWING, pending: [{ deployment: 'api', version: 1, count: 999_968 }], nodes: [] }, 'nodes')).toBe(
      'EKS 클러스터. 노드 0. CPU 0%, 메모리 0%. API 서버 파드 Pending 999,968. 노드 최대',
    )
  })

  describe('AC-20 걸린 까닭', () => {
    const cappedBy = (cluster: ClusterResult, change: Change, utilization: number | null, nodes: Partial<NodeSettings> = {}) =>
      cappedByOf(shownOf(cluster, [eks('api', change)], nodes), eks('api', change), utilization)

    it('세 상태를 모두 센 파드 수가 파드 최대이고 사용률이 기준을 넘으면 파드 최대', () => {
      const change: Change = { autoscale: { max: 8 } }
      expect(cappedBy(GROWING, change, 0.71)).toBe('pods')
      expect(cappedBy(GROWING, change, 0.7)).toBeNull()
      expect(cappedBy(GROWING, change, null)).toBeNull()
      expect(cappedBy(GROWING, { autoscale: { max: 9 } }, 1.5)).toBeNull()
      expect(cappedBy(GROWING, { autoscale: { max: 8, enabled: false } }, 1.5)).toBeNull()
    })

    it('자리 없는 파드가 있는데 노드 수(뜨는 중 포함)가 노드 최대면 노드 최대. 둘 다면 노드 최대다', () => {
      expect(cappedBy(GROWING, {}, 0.1, { max: 3 })).toBe('nodes')
      expect(cappedBy(GROWING, {}, 1.5, { max: 4 })).toBeNull()
      expect(cappedBy({ ...GROWING, pending: [] }, {}, 1.5, { max: 3 })).toBeNull()
      expect(cappedBy(GROWING, { autoscale: { max: 8 } }, 1.5, { max: 3 })).toBe('nodes')
      // 자동 확장을 꺼도 처음 파드가 다 들어가지 않으면 걸린 것이다
      expect(cappedBy(GROWING, { autoscale: { enabled: false } }, null, { max: 3 })).toBe('nodes')
    })
  })

  describe('SPEC-010 한 클러스터에 Deployment 가 둘일 때', () => {
    // 노드 1 은 api 둘과 worker 둘, 노드 2 는 worker 하나(뜨는 중). 자리 없는 것은 api 3, worker 2
    const SHARED: ClusterResult = {
      instanceType: 'm7g.large',
      nodes: [
        { number: 1, up: true, upAt: 0, used: usedBy(4), pods: [...podsOf('api', 'running', 'running'), ...podsOf('worker', 'running', 'running')] },
        { number: 2, up: true, upAt: 60, used: usedBy(1), pods: podsOf('worker', 'starting') },
      ],
      pending: [{ deployment: 'api', version: 1, count: 3 }, { deployment: 'worker', version: 1, count: 2 }],
    }

    // 칸마다 "이름:상태", 옅으면 뒤에 "-", 문제 색이면 "!"
    const marksOf = (pods: readonly ClusterPod[]) => pods.map(({ workload, state, other, down }) => `${workload}:${state}${other ? '-' : ''}${down ? '!' : ''}`)
    const nodeMarks = (data: ClusterData | null) => data?.nodes.map(({ pods }) => marksOf(pods))

    it('AC-24 어느 것을 골라도 모든 Deployment 의 파드가 놓인 노드에 있고, 머리의 파드 수는 고른 것의 것이다', () => {
      const api = clusterDataOf(SHARED, [API, WORKER], 'api', null, 'ap-northeast-2')
      expect(statesOf(api)).toEqual([
        ['running', 'running', 'running', 'running'],
        ['starting'],
      ])
      expect(api).toMatchObject({ name: 'API 서버', running: 2, readyNodes: 2, waiting: 5, hasOthers: true })
      const worker = clusterDataOf(SHARED, [API, WORKER], 'worker', null, 'ap-northeast-2')
      expect(worker).toMatchObject({ name: '워커', running: 2, waiting: 5, hasOthers: true })
      expect(statesOf(worker)).toEqual(statesOf(api))
    })

    it('AC-25 고른 Deployment 의 파드만 진하고 다른 것은 옅다. 자리 없는 파드도 만든 차례 그대로 갈린다', () => {
      const api = clusterDataOf(SHARED, [API, WORKER], 'api', null, 'ap-northeast-2')
      expect(nodeMarks(api)).toEqual([
        ['API 서버:running', 'API 서버:running', '워커:running-', '워커:running-'],
        ['워커:starting-'],
      ])
      expect(marksOf(api.waitingPods)).toEqual(['API 서버:waiting', 'API 서버:waiting', 'API 서버:waiting', '워커:waiting-', '워커:waiting-'])

      const worker = clusterDataOf(SHARED, [API, WORKER], 'worker', null, 'ap-northeast-2')
      expect(nodeMarks(worker)?.[0]).toEqual(['API 서버:running-', 'API 서버:running-', '워커:running', '워커:running'])
      expect(marksOf(worker.waitingPods)).toEqual(['API 서버:waiting-', 'API 서버:waiting-', 'API 서버:waiting-', '워커:waiting', '워커:waiting'])
    })

    it('AC-25 고른 Deployment 가 없으면(클러스터를 고름) 모두 진하고, 머리의 파드 수는 모두를 더한 것이다', () => {
      const data = clusterDataOf(SHARED, [API, WORKER], null, null, 'ap-northeast-2')
      const pods = [...data.nodes.flatMap((node) => node.pods), ...data.waitingPods]
      expect(pods.some(({ other }) => other)).toBe(false)
      expect(data).toMatchObject({ name: 'EKS 클러스터', running: 4, readyNodes: 2, waiting: 5, hasOthers: false })
    })

    it('문제 색은 진하게 그리는 파드 가운데 무너진 Deployment 의 Running 에만 있다', () => {
      const downWorker = { ...WORKER, down: true }
      const downsOf = (picked: string | null) =>
        clusterDataOf(SHARED, [API, downWorker], picked, null, 'ap-northeast-2').nodes.map(({ pods }) => marksOf(pods).filter((mark) => mark.endsWith('!')))
      expect(downsOf('worker')).toEqual([['워커:running!', '워커:running!'], []])
      expect(downsOf('api')).toEqual([[], []])
      expect(downsOf(null)).toEqual([['워커:running!', '워커:running!'], []])
    })

    it(`자리 없는 파드가 아주 많아도 칸으로 그릴 것은 앞의 ${MAX_WAITING_PODS}개까지다`, () => {
      const pending = [{ deployment: 'worker', version: 1, count: 6 }, { deployment: 'api', version: 1, count: 1_000_000 }]
      const data = clusterDataOf({ ...SHARED, pending }, [API, WORKER], 'api', null, 'ap-northeast-2')
      expect(data.waiting).toBe(1_000_006)
      expect(data.waitingPods.map(({ other }) => other)).toEqual([...Array.from({ length: 6 }, () => true), false, false])
    })

    it('AC-30 요약 문장은 고른 것과 상관없이 Deployment 마다의 수를 요소 목록의 차례로 읽는다', () => {
      const text = 'EKS 클러스터. 노드 2. CPU 58%, 메모리 34%. API 서버 파드 Running 2, Pending 3. 워커 파드 Running 2, ContainerCreating 1, Pending 2'
      for (const picked of ['api', 'worker', null]) expect(clusterDataOf(SHARED, [API, WORKER], picked, null, 'ap-northeast-2').summary).toBe(text)
      expect(clusterDataOf(SHARED, [WORKER, API], 'api', 'nodes', 'ap-northeast-2').summary).toBe(
        'EKS 클러스터. 노드 2. CPU 58%, 메모리 34%. 워커 파드 Running 2, ContainerCreating 1, Pending 2. API 서버 파드 Running 2, Pending 3. 노드 최대',
      )
    })

    it('노드 최대는 다른 Deployment 의 파드만 자리가 없어도 걸린 것이고, 파드 최대는 고른 Deployment 의 수로 본다', () => {
      const [api, worker] = [eks('api', { autoscale: { max: 5 } }), eks('worker', { autoscale: { max: 6 } })]
      const cappedBy = (picked: ComputeElement, max: number, cluster = SHARED) => cappedByOf(shownOf(cluster, [api, worker], { max }), picked, 1.5)
      expect(cappedBy(api, 2, { ...SHARED, pending: [{ deployment: 'worker', version: 1, count: 2 }] })).toBe('nodes')
      expect(cappedBy(api, 3)).toBe('pods')
      expect(cappedBy(worker, 3)).toBeNull()
      expect(cappedBy(eks('worker', { autoscale: { max: 5 } }), 3)).toBe('pods')
    })

    it('다른 Deployment 를 고르면 이름이 같아도 그 Deployment 의 수로 다시 만든다', () => {
      const [first, second] = [{ ...eks('api', { count: 2 }), name: 'EKS' }, { ...eks('worker', { count: 5 }), name: 'EKS' }]
      const architecture = architectureWith(first)
      const both: Architecture = { ...architecture, elements: [...architecture.elements, second] }
      const read = createClusterReader()
      const result = readResult(createState(both))
      expect(read(first, same(both), result)?.running).toBe(2)
      expect(read(second, same(both), result)?.running).toBe(5)
    })

    it('고르지 않은 Deployment 의 이름을 바꾸면 바로 바뀌고, 멈춘 동안 지운 것은 앞의 이름, 놓은 것은 아직 없다', () => {
      const [api, worker] = [eks('api'), eks('worker')]
      const architecture = architectureWith(api)
      const both: Architecture = { ...architecture, elements: [...architecture.elements, worker] }
      const result = readResult(createState(both))
      const read = createClusterReader()
      const summaryAfter = (elements: Architecture['elements']) => read(api, { ...same(both), current: { ...both, elements } }, result)?.summary
      expect(summaryAfter(both.elements)).toMatch(/\. api 파드 Ready 3\. worker 파드 Ready 3$/)
      expect(summaryAfter([...architecture.elements, { ...worker, name: '워커' }])).toMatch(/\. 워커 파드 Ready 3$/)
      expect(summaryAfter(architecture.elements)).toMatch(/\. worker 파드 Ready 3$/)
      expect(summaryAfter([...both.elements, eks('added')])).not.toContain('added')
    })

    it('고르지 않은 Deployment 가 무너져도 앞의 객체를 그대로 주고, 고른 것이 무너지면 새로 만든다', () => {
      const [api, worker] = [eks('api'), eks('worker')]
      const architecture = architectureWith(api)
      const both: Architecture = { ...architecture, elements: [...architecture.elements, worker] }
      const result = readResult(createState(both))
      const withDown = (id: string): SimResult => {
        const values = result.elements.get(id)
        if (values === undefined) throw new Error(`${id} 가 결과에 없다`)
        return { ...result, elements: new Map([...result.elements, [id, { ...values, status: 'down' }]]) }
      }
      const read = createClusterReader()
      const before = read(api, same(both), result)
      expect(read(api, same(both), withDown('worker'))).toBe(before)
      expect(nodeMarks(read(api, same(both), withDown('api')))?.[0]).toEqual(['api:running!', 'api:running!', 'api:running!', 'worker:running-'])
    })
  })

  describe('SPEC-012 노드의 크기', () => {
    const LARGE = { cpu: 1930, memory: 7518 } // m7g.large 가 줄 수 있는 양
    const SMALL = { cpu: 250, memory: 3072 }
    const HUGE = { cpu: 2000, memory: 1024 } // m7g.large 에는 하나도 들어가지 않는다

    // 처음 상태의 결과. 요소의 차례대로 담긴다
    function sized(elements: readonly ComputeElement[], nodes: Partial<NodeSettings> = {}): { architecture: Architecture; result: SimResult } {
      const { drawn: architecture } = shownOf(GROWING, elements, { min: 1, ...nodes })
      return { architecture, result: readResult(createState(architecture)) }
    }

    function dataOf(picked: ComputeElement | null, elements: readonly ComputeElement[], nodes: Partial<NodeSettings> = {}): ClusterData {
      const { architecture, result } = sized(elements, nodes)
      const data = createClusterReader()(picked, same(architecture), result)
      if (data === null) throw new Error('클러스터가 없다')
      return data
    }

    it('AC-17 AC-18 노드마다의 막대가 놓인 파드의 요청량 합과 줄 수 있는 양이고, 크기가 다른 파드가 한 노드에 섞인다', () => {
      const [api, worker] = [eks('api', { count: 2 }), eks('worker', { count: 3, requests: SMALL })]
      const { nodes } = dataOf(api, [api, worker])

      // 노드 1: 900m · 2,048Mi 에 워커 하나(3,072Mi)를 더하면 다음 것은 메모리가 모자란다
      expect(nodes.map(({ pods, usage }) => [pods.map(({ workload }) => workload), usage])).toEqual([
        [['api', 'api', 'worker'], { used: { cpu: 1150, memory: 5120 }, allocatable: LARGE }],
        [['worker', 'worker'], { used: { cpu: 500, memory: 6144 }, allocatable: LARGE }],
      ])
      expect(nodes[0].pods.map(({ requests }) => requests)).toEqual([EKS.requests, EKS.requests, SMALL])
    })

    it.each<[InstanceType, PodRequests]>([['m7g.large', LARGE], ['r7g.large', { cpu: 1930, memory: 15_710 }], ['m7g.xlarge', { cpu: 3920, memory: 15_391 }]])('AC-17 줄 수 있는 양은 고른 인스턴스 종류 %s 의 것이다', (instanceType, allocatable) => {
      const api = eks('api', { count: 1 })
      expect(dataOf(api, [api], { instanceType }).nodes[0].usage.allocatable).toEqual(allocatable)
    })

    it('AC-20 클러스터의 채움은 뜬 노드만 더한다: 뜨는 중인 노드의 줄 수 있는 양은 들지 않는다. 고른 것과 상관없다', () => {
      for (const picked of ['api', null]) {
        expect(clusterDataOf(GROWING, [API], picked, null, 'ap-northeast-2').usage).toEqual({ used: usedBy(7), allocatable: { cpu: 3860, memory: 15_036 } })
      }
      expect(clusterDataOf({ ...GROWING, nodes: [] }, [API], 'api', null, 'ap-northeast-2').usage).toEqual({ used: usedBy(0), allocatable: usedBy(0) })
    })

    it('AC-22 고른 Deployment 의 파드가 빈 노드에도 들어가지 않으면 "노드보다 큰 파드", 클러스터를 골랐으면 그런 것이 하나라도 있을 때다', () => {
      const [api, huge] = [eks('api', { count: 2 }), eks('huge', { requests: HUGE })]
      expect(dataOf(huge, [api, huge])).toMatchObject({ cappedBy: 'oversized', waiting: 3 })
      expect(dataOf(null, [api, huge])).toMatchObject({ cappedBy: 'oversized' })
      expect(dataOf(null, [api, huge]).summary).toMatch(/\. 노드보다 큰 파드$/)
      expect(dataOf(api, [api, huge]).cappedBy).toBeNull()
      // 메모리만 넘어도 같고, 파드가 하나도 없으면 까닭도 없다
      const heavy = eks('heavy', { requests: { cpu: 10, memory: 7519 } })
      expect(dataOf(heavy, [heavy]).cappedBy).toBe('oversized')
      const none = eks('none', { count: 0, requests: HUGE, autoscale: { min: 0 } })
      expect(dataOf(none, [api, none]).cappedBy).toBeNull()
      expect(dataOf(null, [eks('api', { count: 5 }), none], { max: 1 }).cappedBy).toBe('nodes')
    })

    it('AC-22 노드 수가 노드 최대여도 자리 없는 것이 노드보다 큰 파드뿐이면 "노드 최대"가 아니다. 틀의 머리도 같다', () => {
      const [api, huge] = [eks('api', { count: 4 }), eks('huge', { requests: HUGE })]
      const headCapped = (elements: readonly ComputeElement[]) => {
        const { architecture, result } = sized(elements, { max: 1 })
        return createClusterHeadReader()(null, same(architecture), result)?.capped
      }
      expect(dataOf(api, [api, huge], { max: 1 }).cappedBy).toBeNull()
      expect(headCapped([api, huge])).toBe(false)
      // 노드가 더 있으면 놓일 파드도 있으면 노드 최대다. 고른 것이 큰 쪽이면 그쪽의 까닭이다
      const more = eks('api', { count: 5 })
      expect(dataOf(more, [more, huge], { max: 1 }).cappedBy).toBe('nodes')
      expect(dataOf(huge, [more, huge], { max: 1 }).cappedBy).toBe('oversized')
      expect(headCapped([more, huge])).toBe(true)
    })

    it('AC-21 모두 자리가 없어 클러스터의 모습이 그대로여도, 요청량을 바꾸면 칸의 요청량이 바뀐다', () => {
      const huge = eks('huge', { requests: HUGE })
      const { architecture, result } = sized([huge])
      const read = createClusterReader()
      expect(read(huge, same(architecture), result)?.waitingPods[0].requests).toEqual(HUGE)

      const bigger = eks('huge', { requests: { cpu: 3000, memory: 1024 } })
      const next = { ...architecture, elements: [bigger] }
      expect(read(bigger, same(next), result)?.waitingPods[0].requests).toEqual(bigger.settings.requests)
    })
  })

  describe('SPEC-010 클러스터를 골랐을 때(picked 가 null)', () => {
    const nodes = (max: number) => ({ nodes: { ...DEFAULT_CLUSTER.nodes, max } })
    // 파드 최대 셋에 걸린 api 와 파드 확장을 끈 worker
    const api = eks('api', { autoscale: { max: 3 } })
    const worker = eks('worker', { count: 6, autoscale: { enabled: false } })

    function shared(max: number): Architecture {
      const architecture = architectureWith(api)
      return { ...architecture, regions: seoulOnly(nodes(max)), elements: [...architecture.elements, worker] }
    }

    it('AC-27 머리는 클러스터의 이름과 모두를 더한 파드 수이고, 걸린 까닭은 노드 최대만이다. 파드 최대는 그 Deployment 를 골랐을 때만 붙는다', () => {
      const [roomy, tight] = [shared(10), shared(2)]
      const [free, capped] = [roomy, tight].map((architecture) => readResult(run(architecture, 20)))

      expect(createClusterReader()(api, same(roomy), free)).toMatchObject({ name: 'api', running: 3, readyNodes: 3, cappedBy: 'pods' })
      expect(createClusterReader()(null, same(roomy), free)).toMatchObject({ name: 'EKS 클러스터', running: 9, readyNodes: 3, cappedBy: null, hasOthers: false })
      // 노드 둘(여덟 자리)에 아홉 파드
      for (const [picked, name, running] of [[null, 'EKS 클러스터', 8], [api, 'api', 3], [worker, 'worker', 5]] as const) {
        expect(createClusterReader()(picked, same(tight), capped)).toMatchObject({ name, running, readyNodes: 2, cappedBy: 'nodes' })
      }
    })

    it('AC-25 어느 Deployment 가 무너져도 그 파드가 문제 색으로 다시 그려지고, 그대로인 걸음에는 같은 객체다', () => {
      const architecture = shared(10)
      const result = readResult(createState(architecture))
      const values = result.elements.get('worker')
      if (values === undefined) throw new Error('worker 가 결과에 없다')
      const down: SimResult = { ...result, elements: new Map([...result.elements, ['worker', { ...values, status: 'down' }]]) }
      const read = createClusterReader()
      const before = read(null, same(architecture), result)

      expect(read(null, same(architecture), { ...result })).toBe(before)
      const pods = read(null, same(architecture), down)?.nodes.flatMap((node) => node.pods) ?? []
      expect(pods.filter(({ down }) => down).map(({ workload }) => workload)).toEqual(Array.from({ length: 6 }, () => 'worker'))
    })

    it('AC-16 AC-27 틀의 머리와 칸의 머리, 패널의 파드 수가 늘 같은 모습에서 나온다: 도는 동안, 설정을 고친 채 멈춘 동안, 멈춘 채 놓은 Deployment 를 골랐을 때', () => {
      const [readHead, readCluster, readPods] = [createClusterHeadReader(), createClusterReader(), createRunningPodsReader()]
      const expectAgree = (picked: ComputeElement | null, architectures: ReturnType<typeof edited>, result: SimResult) => {
        const head = readHead(picked?.id ?? null, architectures, result)
        const cluster = readCluster(picked, architectures, result)
        expect(cluster).not.toBeNull()
        expect(head).toEqual({ up: cluster?.readyNodes, starting: cluster?.nodes.filter(({ ready }) => !ready).length, capped: cluster?.cappedBy === 'nodes' })
        if (picked === null) expect(readPods(architectures, result)).toBe(cluster?.running)
        return head
      }
      // 노드가 뜨고 노드 최대에 걸리기까지
      const growing: Architecture = { ...architectureWith(eks('api')), regions: seoulOnly(nodes(2)) }
      const seen = new Set<string>()
      let state = createState(growing)
      for (let capped = false; !capped; ) {
        if (state.steps > 300 / 0.05) throw new Error('5분 안에 노드 최대에 걸리지 않았다')
        state = step(growing, state)
        const head = expectAgree(null, same(growing), readResult(state))
        seen.add(JSON.stringify(head))
        capped = head?.capped ?? false
      }
      expect(seen.size).toBeGreaterThan(1)

      const result = readResult(state)
      // 멈춘 채 노드 최대를 올려도 이어 가기 전에는 걸린 채다
      expect(expectAgree(null, edited({ ...growing, regions: seoulOnly(nodes(5)) }, growing, state), result)?.capped).toBe(true)
      // 멈춘 채 놓은 것을 고르면 둘 다 다음 걸음의 모습이다
      const added = eks('added', { count: 6 })
      const next: Architecture = { ...growing, regions: seoulOnly(nodes(5)), elements: [...growing.elements, added] }
      expect(expectAgree(null, edited(next, growing, state), result)).toMatchObject({ up: 1, starting: 1 })
      expect(expectAgree(added, edited(next, growing, state), result)?.up).toBeGreaterThan(1)
    })
  })

  describe('다시 만드는 때', () => {
    const api = eks('api')
    const architecture = architectureWith(api)

    it('AC-18 계산이 도는 동안 노드·칸·자리 없음의 수가 결과와 같고, 모습이 그대로인 걸음에는 같은 객체다', () => {
      const read = createClusterReader()
      const clusters = new Set<ClusterResult>()
      const drawn = new Set<unknown>()
      const marks = new Set<string>()
      let state = createState(architecture)
      for (let count = 0; count < 150 / 0.05; count += 1) {
        state = step(architecture, state)
        const result = readResult(state)
        const cluster = clusterOf(result)
        const data = read(api, same(architecture), result)
        clusters.add(cluster)
        drawn.add(data)
        marks.add(`${result.elements.get('api')?.status === 'down'} ${data?.cappedBy} ${clusters.size}`)
        const drawnPods = data?.nodes.flatMap((node) => node.pods) ?? []
        expect(drawnPods).toHaveLength(cluster.nodes.reduce((total, { pods }) => total + pods.length, 0))
        expect(drawnPods.filter(({ state }) => state === 'running')).toHaveLength(result.elements.get('api')?.count ?? -1)
        expect(drawnPods.filter(({ state }) => state === 'starting')).toHaveLength(result.elements.get('api')?.starting ?? -1)
        expect(drawnPods.filter(({ state }) => state === 'notReady')).toHaveLength(result.elements.get('api')?.notReady ?? -1)
        expect(data?.waiting).toBe(result.elements.get('api')?.unplaced)
      }
      // 노드가 늘 만큼 돌았고, 새로 만든 것은 모습·걸린 까닭·무너짐이 바뀐 때뿐이다
      expect(clusterOf(readResult(state)).nodes.length).toBeGreaterThan(1)
      expect(drawn.size).toBe(marks.size)
    })

    it('이름을 바꾸면 멈춘 동안에도(같은 결과) 바로 바뀐다', () => {
      const read = createClusterReader()
      const result = readResult(run(architecture, 1))
      const before = read(api, same(architecture), result)

      expect(read(api, same(architecture), result)).toBe(before)
      const renamed = { ...api, name: '주문 API' }
      expect(read(renamed, { ...same(architecture), current: architectureWith(renamed) }, result)?.name).toBe('주문 API')
    })

    it('멈춘 동안 바꾼 설정은 걸음이 있기 전까지 걸린 까닭도 칸의 수도 바꾸지 않는다', () => {
      const read = createClusterReader()
      const state = run(architecture, 20)
      const result = readResult(state)
      const before = read(api, same(architecture), result)
      expect(before?.cappedBy).toBeNull()

      const limited = eks('api', { autoscale: { max: 4 } })
      const next = architectureWith(limited)
      expect(read(limited, edited(next, architecture, state), result)).toBe(before)

      expect(read(limited, same(next), readResult(step(next, state)))?.cappedBy).toBe('pods')
    })

    it('결과에 아직 없는 컴퓨트(멈춘 동안 놓거나 되돌린 것)와 막 EKS 로 바꾼 것은 다음 걸음의 모습이다: 그것만 처음 상태로 들어오고 다른 것은 그대로다', () => {
      // 30초: api 의 셋과 뜨는 중인 하나가 노드 1 을 채우고, 자리 없는 것이 노드 2 를 기다린다
      const state = run(architecture, 30)
      const result = readResult(state)
      const api = result.elements.get('api')
      expect(api?.unplaced).toBeGreaterThan(0)
      const added = eks('added', { count: 6 })
      const next: Architecture = { ...architecture, elements: [...architecture.elements, added] }
      const read = createClusterReader()
      const data = read(added, edited(next, architecture, state), result)
      expect(data).toMatchObject({ running: 6, hasOthers: true })
      expect(data?.nodes.some((node) => node.pods.some(({ down }) => down))).toBe(false)
      const pods = data?.nodes.flatMap((node) => node.pods) ?? []
      expect(pods.filter(({ state, other }) => state === 'running' && !other)).toHaveLength(6)
      expect(pods.filter(({ state, other }) => state === 'running' && other)).toHaveLength(api?.count ?? NaN)
      expect(read(added, edited(next, architecture, state), result)).toBe(data)

      // 이어 가서 한 걸음 간 뒤의 칸과 같다(노드 번호까지)
      const stepped = readResult(step(next, state))
      expect(createClusterReader()(added, same(next), stepped)).toEqual(data)

      const lambda = createElement('lambda', { id: 'api', name: 'api', x: 0, y: 0 })
      const before: Architecture = { ...architecture, elements: [architecture.elements[0], lambda] }
      const back = architectureWith(eks('api', { count: 6 }))
      const paused = run(before, 1)
      expect(createClusterReader()(eks('api', { count: 6 }), edited(back, before, paused), readResult(paused))).toMatchObject({ running: 6, readyNodes: 2 })
    })
  })

  describe('어느 것을 고르면 칸이 있는가', () => {
    const lambda = createElement('lambda', { id: 'lambda', name: 'lambda', x: 0, y: 0 })
    const off = eks('off', { autoscale: { enabled: false } })

    it('AC-17 고른 것이 EKS 일 때만(자동 확장을 꺼도) 있고 Lambda·다른 종류·없음이면 없다', () => {
      expect(pickedClusterOf(off)).toBe(off)
      for (const other of [lambda, createElement('rdsSmall', { id: 'db', name: 'db', x: 0, y: 0 }), null]) expect(pickedClusterOf(other)).toBeNull()
    })
  })
})

describe('SPEC-024 롤링 배포 — 새 버전의 파드', () => {
  const ROLLOUT = { enabled: true, start: 1, maxSurge: 25, maxUnavailable: 25 }
  const rolling = (change: Change = {}): Architecture => {
    const api = eks('api', { count: 8, autoscale: { enabled: false }, ...change })
    return architectureWith({ ...api, settings: { ...api.settings, rollout: ROLLOUT } })
  }
  const podsIn = (data: ClusterData | null) => [...(data?.nodes ?? []).flatMap(({ pods }) => pods), ...(data?.waitingPods ?? [])]
  const pickedIn = (architecture: Architecture) => pickedClusterOf(architecture.elements[1])

  it('AC-14 진행 중인 동안 새 버전의 파드만 새것이다. 자리를 기다리는 것도 그렇고, 끝나면 모두 아니다', () => {
    const architecture = rolling()
    const read = createClusterReader()
    const at = (seconds: number) => read(pickedIn(architecture), same(architecture), readResult(run(architecture, seconds)))
    expect(at(0.5)).toMatchObject({ rolling: false })
    const started = at(1)
    expect(started?.rolling).toBe(true)
    expect(podsIn(started).filter(({ fresh }) => fresh).map(({ state, version }) => [state, version])).toEqual([['waiting', 2], ['waiting', 2]])
    const during = podsIn(at(40))
    expect(during.some(({ fresh }) => fresh)).toBe(true)
    for (const { fresh, version } of during) expect(fresh).toBe(version === 2)
    const done = at(200)
    expect(done?.rolling).toBe(false)
    expect(podsIn(done)).toHaveLength(8)
    expect(podsIn(done).filter(({ fresh }) => fresh)).toEqual([])
    expect(new Set(podsIn(done).map(({ version }) => version))).toEqual(new Set([2]))
  })

  it('AC-14 멈춘 동안 "지금 배포"를 누르면 다음 한 걸음의 새 파드가 새것이다', () => {
    const architecture = architectureWith(eks('api', { count: 8, autoscale: { enabled: false } }))
    const state = withRollout(run(architecture, 3), 'api')
    const data = createClusterReader()(pickedIn(architecture), edited(architecture, architecture, state), readResult(state))
    expect(data?.rolling).toBe(true)
    expect(data?.waitingPods.map(({ fresh }) => fresh)).toEqual([true, true])
  })

  it('AC-14 고른 것이 아닌 Deployment 의 배포도 범례와 옅은 파드에 보인다', () => {
    const architecture = rolling()
    const both: Architecture = { ...architecture, elements: [...architecture.elements, eks('worker', { count: 1, autoscale: { enabled: false } })] }
    const data = createClusterReader()(pickedClusterOf(both.elements[2]), same(both), readResult(run(both, 1)))
    expect(data?.rolling).toBe(true)
    expect(podsIn(data).filter(({ fresh }) => fresh).map(({ other }) => other)).toEqual([true, true])
  })

  it('배포가 파드를 더 띄워도 replicas 가 파드 최대에 못 미치면 "파드 최대"가 아니다', () => {
    // 파드 여덟, 최대 아홉: 배포 중에는 열까지 뜬다
    const api = eks('api', { count: 8, autoscale: { min: 8, max: 9, interval: 300, targetUtilization: 0.1 } })
    const architecture = architectureWith({ ...api, settings: { ...api.settings, rollout: ROLLOUT } })
    const result = readResult(run(architecture, 1))
    expect(result.elements.get('api')).toMatchObject({ count: 8, unplaced: 2, rollout: { state: 'running', replicas: 8 } })
    const read = createClusterReader()
    expect(read(pickedIn(architecture), same(architecture), result)?.cappedBy).toBeNull()
    // 최대가 replicas 와 같으면 배포 중에도 걸린 것이다
    const full = { ...architecture, elements: architecture.elements.map((element) => (element.kind === 'compute' && element.settings.autoscale !== null ? { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, max: 8 } } } : element)) }
    expect(read(pickedIn(full), same(full), readResult(run(full, 1)))?.cappedBy).toBe('pods')
  })
})
