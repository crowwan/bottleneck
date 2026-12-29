import type { ClusterData } from '../cluster/clusterData'
import { clusterDataOf, type Workload } from '../cluster/clusterView'
import { ALL_STATES } from '../cluster/podStates'
import { createInsideReader, type InsideData, type WaitingFor } from '../inside/insideView'
import { FIRST_REGION_ID, type PodRequests } from '../sim/architecture'
import type { ClusterResult, PodPhase } from '../sim/cluster'
import { exampleById, type ExampleId } from '../sim/examples'
import { isDeployment } from '../sim/products'
import { readResult } from '../sim/step'
import { ONE_SECOND, run } from '../sim/testing'

// 안쪽 그림의 견본(SPEC-017). 클러스터의 모습을 적거나 예시를 돌려서 만들고, 그릴 값은 앱과 같은 함수가 만든다
export type InsideSample = { readonly caption: string; readonly data: InsideData; readonly pickedNode?: number }

const API = 'api'
const WORKER = 'worker'
const REQUESTS: Readonly<Record<string, PodRequests>> = { [API]: { cpu: 450, memory: 1024 }, [WORKER]: { cpu: 250, memory: 2048 } }
const SMALL: PodRequests = { cpu: 180, memory: 512 } // m7g.large 에 열까지
const TINY: PodRequests = { cpu: 90, memory: 256 } // m7g.large 에 스물하나까지

// 노드에 놓인 파드 하나를 적는 말: 'api' 는 도는 중, 'api~' 는 ContainerCreating, 'api?' 는 Running 0/1, 'api!' 는 Terminating. 끝에 '+' 가 붙으면 진행 중인 배포의 새 버전이다('api~+'). 노드가 STARTING 이면 뜨는 중이다
const STARTING = 'starting'
type NodeLine = readonly string[] | typeof STARTING

type Look = {
  readonly requests?: Readonly<Record<string, PodRequests>>
  readonly pending?: ClusterResult['pending']
  readonly waitingFor?: WaitingFor | null
  readonly picked?: string | null
  readonly down?: string // 무너진 Deployment
  readonly utilizations?: readonly [api: number, worker: number]
  readonly states?: ClusterData['states'] // 새 상태를 보이는 견본만
}

function clusterOf(lines: readonly NodeLine[], { requests = REQUESTS, pending = [], waitingFor = null, picked = API, down, utilizations = [0.83, 0.33], states }: Look = {}): InsideData {
  const placed = lines.map((line) => (line === STARTING ? [] : line.map(podOf)))
  const usedBy = (pods: ReturnType<typeof podOf>[], of: keyof PodRequests) => pods.reduce((total, { deployment }) => total + requests[deployment][of], 0)
  const cluster: ClusterResult = {
    instanceType: 'm7g.large',
    nodes: placed.map((pods, index) => ({ number: index + 1, up: lines[index] !== STARTING, upAt: 0, used: { cpu: usedBy(pods, 'cpu'), memory: usedBy(pods, 'memory') }, pods })),
    pending,
  }
  const workloads = [API, WORKER].map((id): Workload => ({ id, name: id, down: id === down, requests: requests[id], newVersion: [...placed.flat(), ...pending].some(({ deployment, version }) => deployment === id && version === NEW_VERSION) ? NEW_VERSION : null }))
  return { cluster: clusterDataOf(cluster, workloads, picked, null, 'ap-northeast-2', undefined, states), utilizations: new Map([[API, utilizations[0]], [WORKER, utilizations[1]]]), waitingFor }
}

const PHASE_MARKS: ReadonlyMap<string, PodPhase> = new Map([['~', 'starting'], ['?', 'notReady'], ['!', 'terminating']])

const NEW_VERSION = 2

function podOf(mark: string): { deployment: string; version: number; phase: PodPhase } {
  const [line, version] = mark.endsWith('+') ? [mark.slice(0, -1), NEW_VERSION] : [mark, 1]
  const phase = PHASE_MARKS.get(line.slice(-1))
  return phase === undefined ? { deployment: line, version, phase: 'running' } : { deployment: line.slice(0, -1), version, phase }
}

function repeat<T>(count: number, value: T): T[] {
  return Array.from({ length: count }, () => value)
}

// 예시를 seconds 초까지 돌린 모습. picked 가 null 이면 클러스터를 고른 것이다
function exampleAt(id: ExampleId, seconds: number, caption: string, picked: string | null = null): InsideSample {
  const { name, architecture } = exampleById(id)
  const deployment = architecture.elements.filter(isDeployment).find((element) => element.id === picked) ?? null
  const result = readResult(run(architecture, seconds * ONE_SECOND))
  const data = createInsideReader()(deployment, { regionId: FIRST_REGION_ID, current: architecture, stepped: architecture, nextResult: () => result }, result)
  if (data === null) throw new Error('예시에 클러스터가 없다')
  return { caption: `예시 "${name}" ${caption}`, data }
}

export const SMALL_SAMPLE: InsideSample = {
  caption: '노드 셋 · 파드 아홉: api 83%, worker 33%. api 를 골라 worker 가 옅다',
  data: clusterOf(repeat(3, [API, API, WORKER])),
}

// 파드의 상태와 고른 것
export const STATE_SAMPLES: readonly InsideSample[] = [
  {
    caption: '다섯 상태: 노드 1 의 앞에서부터 Running 1/1(찬 상자) · Running 0/1(빈 상자) · ContainerCreating(빗금) · Terminating(회색 점선), 떠 있는 것이 Pending. 클러스터를 골라 모두 진하다',
    data: clusterOf([[API, 'api?', 'api~', 'api!'], [API, API, API, WORKER]], { picked: null, pending: [{ deployment: API, version: 1, count: 2 }], waitingFor: 'nodes', states: ALL_STATES }),
  },
  {
    caption: '다섯 상태의 옅은 것: api 를 골라 노드 1 의 worker 가 옅고, 노드 2 의 api 는 진하다',
    data: clusterOf([[WORKER, 'worker?', 'worker~', 'worker!'], [API, 'api?', 'api~', 'api!']], { requests: { [API]: REQUESTS[API], [WORKER]: { cpu: 250, memory: 1024 } }, pending: [{ deployment: API, version: 1, count: 1 }, { deployment: WORKER, version: 1, count: 1 }], waitingFor: 'nodes', states: ALL_STATES }),
  },
  {
    caption: '배포가 진행 중: 새 버전의 파드는 어느 상태든 윗면에 굵은 띠가 있다. 노드 1 은 진하고(api 를 고름) 노드 2 의 worker 는 옅다. 노드 3 은 옛 버전이다',
    data: clusterOf([['api+', 'api?+', 'api~+', 'api!+'], ['worker+', 'worker?+', 'worker~+', 'worker!+'], [API, API, 'api!', WORKER]], { requests: { [API]: REQUESTS[API], [WORKER]: { cpu: 250, memory: 1024 } }, pending: [{ deployment: API, version: 2, count: 2 }], waitingFor: 'nodes', states: ALL_STATES }),
  },
  { caption: '배포 중에 무너짐: 띠도 무너진 상자의 선의 색이다', data: clusterOf([[API, API, 'api+', 'api~+'], [API, 'api!', 'api+', WORKER]], { down: API, utilizations: [1.3, 0.33], states: ALL_STATES }) },
  { caption: 'ContainerCreating 은 빗금의 빈 상자다. 클러스터를 골라 모두 진하다', data: clusterOf([[API, 'api~', 'worker~'], [API, WORKER], [WORKER, WORKER, 'worker~']], { picked: null }) },
  { caption: 'api 가 무너짐: 도는 파드만 빨갛다', data: clusterOf([[API, API, WORKER], [API, 'api~', WORKER], [API, WORKER]], { down: API, utilizations: [1.8, 0.33] }) },
  {
    caption: '노드 셋째가 뜨는 중: 기다리는 파드가 떠 있다(api 셋은 진하게, worker 둘은 옅게)',
    data: clusterOf([[API, API, API, API], [API, WORKER, WORKER], STARTING], { pending: [{ deployment: API, version: 1, count: 3 }, { deployment: WORKER, version: 1, count: 2 }], waitingFor: 'starting' }),
  },
  { caption: '노드 최대에 걸림', data: clusterOf(repeat(3, repeat(4, API)), { pending: [{ deployment: API, version: 1, count: 12 }], waitingFor: 'nodes', utilizations: [1, 0] }) },
  { caption: '노드보다 큰 파드 하나', data: clusterOf([[API, API]], { pending: [{ deployment: WORKER, version: 1, count: 1 }], waitingFor: 'oversized', picked: null }) },
  { caption: '노드 2 를 고름: 판의 둘레에 선, 다른 노드와 떠 있는 파드는 옅다', data: clusterOf([[API, API, WORKER], [API, WORKER, WORKER], [API, API, API, API]], { picked: null, pending: [{ deployment: API, version: 1, count: 2 }], waitingFor: 'nodes' }), pickedNode: 2 },
  { caption: '노드가 하나도 없음', data: clusterOf([]) },
]

export const EXAMPLE_SAMPLES: readonly InsideSample[] = [
  exampleAt('sharedNodes', 100, '1:40: api 를 골라 worker 가 옅고, 늘린 api 넷이 떠 있다', API),
  exampleAt('sharedNodes', 180, '3:00: 셋째 노드가 뜨고 api 넷이 그 위에 있다', API),
  exampleAt('autoscaleApi', 76, '1:15: 둘째 노드가 뜨는 중이고 셋이 떠 있다'),
  exampleAt('autoscaleApi', 166, '2:45: 여덟이 돌고 아홉째가 셋째 노드에서 뜨는 중이다'),
  exampleAt('apiDb', 10, '("캐시를 둔 API"와 "큐로 나눈 비동기 작업"도 노드 넷에 파드 넷씩으로 같은 꼴)'),
  exampleAt('idleWorker', 140, '2:20'),
  exampleAt('memoryWorker', 155, '2:35: 메모리 막대가 먼저 찬다'),
]

// 작은 파드는 노드에 많이 들어가 판이 깊다. 파드가 몇 개뿐이면 빈 자리가 넓다
export const ROOMY_SAMPLE: InsideSample = {
  caption: '작은 파드(180m · 512Mi, 노드 하나에 열까지)가 둘씩뿐인 노드',
  data: clusterOf(repeat(3, [API, WORKER]), { requests: { [API]: SMALL, [WORKER]: SMALL } }),
}

export const LARGE_SAMPLE: InsideSample = {
  caption: '노드 서른 · 파드 삼백: 노드마다 하나는 ContainerCreating',
  data: clusterOf(repeat(30, [...repeat(6, API), 'api~', ...repeat(3, WORKER)]), { requests: { [API]: SMALL, [WORKER]: SMALL }, utilizations: [0.72, 0.4] }),
}

export const LARGE_GONE_SAMPLE: InsideSample = {
  caption: '노드 서른 · 파드 삼백: 노드마다 넷이 Terminating. 줄여도 점선과 실선이 갈린다',
  data: clusterOf(repeat(30, [...repeat(4, API), 'api?', 'api~', ...repeat(4, 'api!')]), { requests: { [API]: SMALL, [WORKER]: SMALL }, utilizations: [0.72, 0], states: ALL_STATES }),
}

export const OVER_SAMPLE: InsideSample = {
  caption: '그리는 끝을 넘음: 파드 스물인 노드, 노드 마흔, 자리 없는 파드 열둘',
  data: clusterOf([repeat(20, API), ...repeat(39, [API, API, WORKER, WORKER])], { requests: { [API]: TINY, [WORKER]: TINY }, pending: [{ deployment: API, version: 1, count: 12 }], waitingFor: 'nodes', utilizations: [1, 0.55] }),
}

// "노드가 뜸 → 파드가 놓임"의 앞과 뒤
export const MOVE_BEFORE = clusterOf([[API, API, API, API], [API, API, API, WORKER], STARTING, STARTING], { pending: [{ deployment: API, version: 1, count: 6 }], waitingFor: 'starting', utilizations: [1, 0.33] })
export const MOVE_AFTER = clusterOf([[API, API, API, API], [API, API, API, WORKER], repeat(4, 'api~'), repeat(2, 'api~')], { utilizations: [0.6, 0.33] })

