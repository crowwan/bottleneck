import { describe, expect, it } from 'vitest'
import { createConnection, DEFAULT_DURATION, type Architecture, type AutoscaleSettings, type ComputeElement, type NodeSettings } from '../sim/architecture'
import type { ClusterResult, PodPhase, PodResult } from '../sim/cluster'
import { createElement, PRODUCTS, DEFAULT_CLUSTER } from '../sim/products'
import { createState, readResult, step, type SimResult, type SimState } from '../sim/step'
import { MAX_WAITING_PODS, type ClusterData, type ClusterPod } from './clusterData'
import { cappedByOf, clusterDataOf, createClusterReader, firstClusterOf, pickedClusterOf, type Workload } from './clusterView'

const EKS = PRODUCTS.eks.settings
// 도는 중 4(노드 1) + 도는 중 1·뜨는 중 2(노드 2) + 뜨는 중인 노드 3, 자리 없음 1
const GROWING: ClusterResult = {
  podsPerNode: 4,
  nodes: [
    { number: 1, up: true, upAt: 0, pods: podsOf('api', 'running', 'running', 'running', 'running') },
    { number: 2, up: true, upAt: 60, pods: podsOf('api', 'running', 'starting', 'starting') },
    { number: 3, up: false, upAt: 120, pods: [] },
  ],
  pending: [{ deployment: 'api', count: 1 }],
}

function podsOf(deployment: string, ...phases: PodPhase[]): PodResult[] {
  return phases.map((phase) => ({ deployment, phase }))
}

const API: Workload = { id: 'api', name: 'API 서버', down: false }
const WORKER: Workload = { id: 'worker', name: '워커', down: false }

// 칸마다의 상태만. 빈자리는 empty
function statesOf(data: ClusterData | null): string[][] {
  return data?.nodes.map(({ slots }) => slots.map((pod) => pod?.state ?? 'empty')) ?? []
}

type Change = { count?: number; autoscale?: Partial<AutoscaleSettings> }

function eks(id: string, { count = 3, autoscale }: Change = {}): ComputeElement {
  return {
    id,
    name: id,
    x: 0,
    y: 0,
    product: 'eks',
    kind: 'compute',
    settings: { ...EKS, count, autoscale: { ...EKS.autoscale, enabled: true, ...autoscale } },
  }
}

// 사용자(초당 600) → 컴퓨트. 파드 하나의 처리 한도는 초당 약 133
function architectureWith(compute: ComputeElement): Architecture {
  const user = createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 })
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  return {
    duration: DEFAULT_DURATION,
    cluster: DEFAULT_CLUSTER,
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
const same = (architecture: Architecture) => ({ current: architecture, stepped: architecture, nextCluster: unused })

// 결과에 있는 Deployment 는 다음 걸음을 미리 보지 않는다
function unused(): never {
  throw new Error('결과에 있는 것은 결과의 모습을 쓴다')
}

// 멈춘 동안 고친 때: state 는 stepped 로 걸은 상태, current 는 고친 것
const edited = (current: Architecture, stepped: Architecture, state: SimState) => ({
  current,
  stepped,
  nextCluster: () => readResult(step(current, state)).cluster,
})

describe('SPEC-006 클러스터 칸의 그릴 값', () => {
  it('AC-18 AC-19 노드마다 놓인 파드가 앞, 빈자리가 뒤이고, 자리 없는 수는 따로다', () => {
    const data = clusterDataOf(GROWING, [API], 'api', null)

    expect(statesOf(data)).toEqual([
      ['running', 'running', 'running', 'running'],
      ['running', 'starting', 'starting', 'empty'],
      ['empty', 'empty', 'empty', 'empty'],
    ])
    expect(data.nodes.map(({ number, ready }) => [number, ready])).toEqual([[1, true], [2, true], [3, false]])
    expect(data).toMatchObject({ name: 'API 서버', running: 5, readyNodes: 2, waiting: 1, hasOthers: false })
  })

  it('AC-26 요약 문장에 노드와 파드의 수가 있고, 0 인 것은 빼고, 걸린 까닭은 뒤에 붙는다', () => {
    const summary = (cluster: ClusterResult, cappedBy: ClusterData['cappedBy'] = null) => clusterDataOf(cluster, [API], 'api', cappedBy).summary
    expect(summary(GROWING)).toBe('EKS 클러스터. 노드 2, 뜨는 중 1. API 서버 파드 도는 중 5, 뜨는 중 2, 자리 없음 1')
    expect(summary({ ...GROWING, pending: [], nodes: GROWING.nodes.slice(0, 1) })).toBe('EKS 클러스터. 노드 1. API 서버 파드 도는 중 4')
    expect(summary({ ...GROWING, pending: [{ deployment: 'api', count: 999_968 }], nodes: [] }, 'nodes')).toBe(
      'EKS 클러스터. 노드 0. API 서버 파드 자리 없음 999,968. 노드 최대',
    )
  })

  describe('AC-20 걸린 까닭', () => {
    const cappedBy = (cluster: ClusterResult, change: Change, utilization: number | null, nodes: Partial<NodeSettings> = {}) =>
      cappedByOf(cluster, 'api', eks('api', change).settings, { ...DEFAULT_CLUSTER.nodes, ...nodes }, utilization)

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
      podsPerNode: 4,
      nodes: [
        { number: 1, up: true, upAt: 0, pods: [...podsOf('api', 'running', 'running'), ...podsOf('worker', 'running', 'running')] },
        { number: 2, up: true, upAt: 60, pods: podsOf('worker', 'starting') },
      ],
      pending: [{ deployment: 'api', count: 3 }, { deployment: 'worker', count: 2 }],
    }

    // 칸마다 "이름:상태", 옅으면 뒤에 "-", 문제 색이면 "!"
    const marksOf = (pods: readonly (ClusterPod | null)[]) => pods.map((pod) => (pod === null ? '빈자리' : `${pod.workload}:${pod.state}${pod.other ? '-' : ''}${pod.down ? '!' : ''}`))
    const nodeMarks = (data: ClusterData | null) => data?.nodes.map(({ slots }) => marksOf(slots))

    it('AC-24 어느 것을 골라도 모든 Deployment 의 파드가 놓인 노드에 있고, 머리의 파드 수는 고른 것의 것이다', () => {
      const api = clusterDataOf(SHARED, [API, WORKER], 'api', null)
      expect(statesOf(api)).toEqual([
        ['running', 'running', 'running', 'running'],
        ['starting', 'empty', 'empty', 'empty'],
      ])
      expect(api).toMatchObject({ name: 'API 서버', running: 2, readyNodes: 2, waiting: 5, hasOthers: true })
      const worker = clusterDataOf(SHARED, [API, WORKER], 'worker', null)
      expect(worker).toMatchObject({ name: '워커', running: 2, waiting: 5, hasOthers: true })
      expect(statesOf(worker)).toEqual(statesOf(api))
    })

    it('AC-25 고른 Deployment 의 파드만 진하고 다른 것은 옅다. 자리 없는 파드도 만든 차례 그대로 갈린다', () => {
      const api = clusterDataOf(SHARED, [API, WORKER], 'api', null)
      expect(nodeMarks(api)).toEqual([
        ['API 서버:running', 'API 서버:running', '워커:running-', '워커:running-'],
        ['워커:starting-', '빈자리', '빈자리', '빈자리'],
      ])
      expect(marksOf(api.waitingPods)).toEqual(['API 서버:waiting', 'API 서버:waiting', 'API 서버:waiting', '워커:waiting-', '워커:waiting-'])

      const worker = clusterDataOf(SHARED, [API, WORKER], 'worker', null)
      expect(nodeMarks(worker)?.[0]).toEqual(['API 서버:running-', 'API 서버:running-', '워커:running', '워커:running'])
      expect(marksOf(worker.waitingPods)).toEqual(['API 서버:waiting-', 'API 서버:waiting-', 'API 서버:waiting-', '워커:waiting', '워커:waiting'])
    })

    it('AC-25 고른 Deployment 가 없으면(클러스터를 고름) 모두 진하고, 머리의 파드 수는 모두를 더한 것이다', () => {
      const data = clusterDataOf(SHARED, [API, WORKER], null, null)
      const pods = [...data.nodes.flatMap(({ slots }) => slots), ...data.waitingPods]
      expect(pods.some((pod) => pod?.other)).toBe(false)
      expect(data).toMatchObject({ name: 'EKS 클러스터', running: 4, readyNodes: 2, waiting: 5, hasOthers: false })
    })

    it('문제 색은 진하게 그리는 파드 가운데 무너진 Deployment 의 도는 중에만 있다', () => {
      const downWorker = { ...WORKER, down: true }
      const downsOf = (picked: string | null) =>
        clusterDataOf(SHARED, [API, downWorker], picked, null).nodes.map(({ slots }) => marksOf(slots).filter((mark) => mark.endsWith('!')))
      expect(downsOf('worker')).toEqual([['워커:running!', '워커:running!'], []])
      expect(downsOf('api')).toEqual([[], []])
      expect(downsOf(null)).toEqual([['워커:running!', '워커:running!'], []])
    })

    it(`자리 없는 파드가 아주 많아도 칸으로 그릴 것은 앞의 ${MAX_WAITING_PODS}개까지다`, () => {
      const pending = [{ deployment: 'worker', count: 30 }, { deployment: 'api', count: 1_000_000 }]
      const data = clusterDataOf({ ...SHARED, pending }, [API, WORKER], 'api', null)
      expect(data.waiting).toBe(1_000_030)
      expect(data.waitingPods.map(({ other }) => other)).toEqual([...Array.from({ length: 30 }, () => true), false, false])
    })

    it('AC-30 요약 문장은 고른 것과 상관없이 Deployment 마다의 수를 요소 목록의 차례로 읽는다', () => {
      const text = 'EKS 클러스터. 노드 2. API 서버 파드 도는 중 2, 자리 없음 3. 워커 파드 도는 중 2, 뜨는 중 1, 자리 없음 2'
      for (const picked of ['api', 'worker', null]) expect(clusterDataOf(SHARED, [API, WORKER], picked, null).summary).toBe(text)
      expect(clusterDataOf(SHARED, [WORKER, API], 'api', 'nodes').summary).toBe(
        'EKS 클러스터. 노드 2. 워커 파드 도는 중 2, 뜨는 중 1, 자리 없음 2. API 서버 파드 도는 중 2, 자리 없음 3. 노드 최대',
      )
    })

    it('노드 최대는 다른 Deployment 의 파드만 자리가 없어도 걸린 것이고, 파드 최대는 고른 Deployment 의 수로 본다', () => {
      const { settings } = eks('api', { autoscale: { max: 5 } })
      const nodes = { ...DEFAULT_CLUSTER.nodes, max: 2 }
      expect(cappedByOf({ ...SHARED, pending: [{ deployment: 'worker', count: 2 }] }, 'api', settings, nodes, 1.5)).toBe('nodes')
      expect(cappedByOf(SHARED, 'api', settings, { ...nodes, max: 3 }, 1.5)).toBe('pods')
      expect(cappedByOf(SHARED, 'worker', settings, { ...nodes, max: 3 }, 1.5)).toBe('pods')
      expect(cappedByOf(SHARED, 'worker', eks('worker', { autoscale: { max: 6 } }).settings, { ...nodes, max: 3 }, 1.5)).toBeNull()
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
      expect(summaryAfter(both.elements)).toMatch(/\. api 파드 도는 중 3\. worker 파드 도는 중 3$/)
      expect(summaryAfter([...architecture.elements, { ...worker, name: '워커' }])).toMatch(/\. 워커 파드 도는 중 3$/)
      expect(summaryAfter(architecture.elements)).toMatch(/\. worker 파드 도는 중 3$/)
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
        const { cluster } = result
        if (cluster === null) throw new Error('클러스터가 없다')
        const data = read(api, same(architecture), result)
        clusters.add(cluster)
        drawn.add(data)
        marks.add(`${result.elements.get('api')?.status === 'down'} ${data?.cappedBy} ${clusters.size}`)
        const slots = data?.nodes.flatMap((node) => node.slots) ?? []
        expect(slots).toHaveLength(cluster.nodes.length * 4)
        expect(slots.filter((slot) => slot?.state === 'running')).toHaveLength(result.elements.get('api')?.count ?? -1)
        expect(slots.filter((slot) => slot?.state === 'starting')).toHaveLength(result.elements.get('api')?.starting ?? -1)
        expect(data?.waiting).toBe(result.elements.get('api')?.unplaced)
      }
      // 노드가 늘 만큼 돌았고, 새로 만든 것은 모습·걸린 까닭·무너짐이 바뀐 때뿐이다
      expect(readResult(state).cluster?.nodes.length).toBeGreaterThan(1)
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
      expect(data?.nodes.some(({ slots }) => slots.some((pod) => pod?.down))).toBe(false)
      const pods = data?.nodes.flatMap(({ slots }) => slots) ?? []
      expect(pods.filter((pod) => pod?.state === 'running' && !pod.other)).toHaveLength(6)
      expect(pods.filter((pod) => pod?.state === 'running' && pod.other)).toHaveLength(api?.count ?? NaN)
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

  describe('어느 컴퓨트의 칸인가', () => {
    const lambda = createElement('lambda', { id: 'lambda', name: 'lambda', x: 0, y: 0 })
    const off = eks('off', { autoscale: { enabled: false } })

    it('AC-17 고른 것이 EKS 일 때만(자동 확장을 꺼도) 있고 Lambda·다른 종류·없음이면 없다', () => {
      expect(pickedClusterOf(off)).toBe(off)
      for (const other of [lambda, createElement('rdsSmall', { id: 'db', name: 'db', x: 0, y: 0 }), null]) expect(pickedClusterOf(other)).toBeNull()
    })

    it('AC-25 좁은 화면은 자동 확장을 켠 EKS 가운데 연결 방향 순서로 첫째다', () => {
      const front = eks('front')
      const back = eks('back')
      const architecture: Architecture = {
        duration: DEFAULT_DURATION,
        cluster: DEFAULT_CLUSTER,
        elements: [back, lambda, off, front],
        connections: [createConnection('c1', 'off', 'front'), createConnection('c2', 'front', 'back')],
      }
      expect(firstClusterOf(architecture)).toBe(front)
      expect(firstClusterOf({ ...architecture, elements: [lambda, off], connections: [] })).toBeNull()
    })
  })
})
