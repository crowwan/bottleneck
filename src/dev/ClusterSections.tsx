import { Cluster } from '../cluster/Cluster'
import { MAX_WAITING_PODS, type CappedBy, type ClusterData, type ClusterNode, type ClusterPod, type PodState, type ResourceUsage } from '../cluster/clusterData'
import { summaryOf } from '../cluster/clusterText'
import { CLUSTER_NAME } from '../display/clusterHead'
import { Graph } from '../graph/Graph'
import type { GraphMarkerData, GraphNodeUp } from '../graph/graphData'
import { GraphStrip } from '../graph/GraphStrip'
import type { PodRequests } from '../sim/architecture'
import { GRAPH_LABEL, PICKED, PICKED_LEGEND, PICKED_NOW } from './graphSamples'
import { Section } from './Section'

// 클러스터 펼쳐 보기(SPEC-006, SPEC-010, SPEC-012)의 부품 견본: 클러스터 칸, 그래프의 노드가 뜬 시각. 값은 계산에서 오지 않고 여기서 적은 것이다

const API = 'api'
const WORKER = 'worker'
const API_SIZE: PodRequests = { cpu: 450, memory: 1024 }
const WORKER_SIZE: PodRequests = { cpu: 250, memory: 3072 }
const SMALL_SIZE: PodRequests = { cpu: 50, memory: 128 }
const LARGE: PodRequests = { cpu: 1930, memory: 7518 } // m7g.large
const XLARGE: PodRequests = { cpu: 3920, memory: 15_391 } // m7g.xlarge
const NONE: PodRequests = { cpu: 0, memory: 0 }

const api: ClusterPod = { workload: API, state: 'running', other: false, down: false, requests: API_SIZE }
const apiStarting: ClusterPod = { ...api, state: 'starting' }
const apiPending: ClusterPod = { ...api, state: 'waiting' }
const apiDown: ClusterPod = { ...api, down: true }
const worker: ClusterPod = { workload: WORKER, state: 'running', other: true, down: false, requests: WORKER_SIZE }
const workerStarting: ClusterPod = { ...worker, state: 'starting' }
const workerPending: ClusterPod = { ...worker, state: 'waiting' }
const small: ClusterPod = { ...api, requests: SMALL_SIZE }

function repeat<T>(count: number, value: T): T[] {
  return Array.from({ length: count }, () => value)
}

function sumOf(amounts: readonly PodRequests[]): PodRequests {
  return amounts.reduce((total, { cpu, memory }) => ({ cpu: total.cpu + cpu, memory: total.memory + memory }), NONE)
}

function up(number: number, pods: readonly ClusterPod[], allocatable = LARGE): ClusterNode {
  return { number, ready: true, usage: { used: sumOf(pods.map(({ requests }) => requests)), allocatable }, pods }
}

function booting(number: number): ClusterNode {
  return { ...up(number, []), ready: false }
}

type Extra = { name?: string; waiting?: number; othersWaiting?: number; cappedBy?: CappedBy | null }

function clusterOf(nodes: readonly ClusterNode[], { name = API, waiting = 0, othersWaiting = 0, cappedBy = null }: Extra = {}): ClusterData {
  const pods = nodes.flatMap((node) => node.pods)
  const ready = nodes.filter((node) => node.ready)
  const usage: ResourceUsage = { used: sumOf(ready.map((node) => node.usage.used)), allocatable: sumOf(ready.map((node) => node.usage.allocatable)) }
  const count = (state: PodState, workload: string) => pods.filter((pod) => pod.state === state && pod.workload === workload).length
  const workloads = [API, WORKER].map((workload) => ({ name: workload, running: count('running', workload), starting: count('starting', workload), waiting: workload === API ? waiting : othersWaiting }))
  const shown = workloads.filter(({ running, starting, waiting: pending }) => running + starting + pending > 0)
  return {
    name,
    running: pods.filter(({ state, other }) => state === 'running' && !other).length,
    readyNodes: ready.length,
    cappedBy,
    usage,
    nodes,
    waiting: waiting + othersWaiting,
    waitingPods: [...repeat(Math.min(waiting, MAX_WAITING_PODS), apiPending), ...repeat(othersWaiting, workerPending)].slice(0, MAX_WAITING_PODS),
    hasOthers: pods.some(({ other }) => other),
    summary: summaryOf({ readyNodes: ready.length, startingNodes: nodes.length - ready.length, usage, workloads: shown, cappedBy }),
  }
}

const MIXED = clusterOf([up(1, [api, api, worker]), up(2, [api, worker, worker]), up(3, [api, apiStarting]), booting(4)], { waiting: 2 })
const MANY = clusterOf(
  Array.from({ length: 12 }, (_, index) => up(index + 1, index % 3 === 2 ? [api, worker, worker] : repeat(4, api))),
  { waiting: 4, cappedBy: 'nodes' },
)
const SIX = clusterOf(Array.from({ length: 6 }, (_, index) => up(index + 1, index % 3 === 2 ? [api, worker, worker] : repeat(4, api))), { waiting: 4, cappedBy: 'nodes' })
const BIG = clusterOf([up(1, [worker, worker])], { waiting: 3, cappedBy: 'oversized' })

const CLUSTERS: ReadonlyArray<{ caption: string; data: ClusterData }> = [
  { caption: '노드 하나: 나머지 영역은 비어 있다', data: clusterOf([up(1, [api, api, api])]) },
  { caption: '크기가 다른 파드가 한 노드에 섞임, 뜨는 중인 노드, Pending', data: MIXED },
  {
    caption: '다른 워크로드의 파드는 옅게(Running·ContainerCreating·Pending)',
    data: clusterOf([up(1, [api, worker, worker]), up(2, [apiStarting, workerStarting])], { waiting: 2, othersWaiting: 2 }),
  },
  { caption: '파드 최대: 자리가 없는 파드가 없어도 줄이 있다', data: clusterOf([up(1, repeat(4, apiDown)), up(2, repeat(2, apiDown))], { cappedBy: 'pods' }) },
  { caption: 'CPU 는 남는데 메모리가 먼저 참', data: clusterOf([1, 2, 3].map((number) => up(number, repeat(2, { ...worker, other: false })))) },
  { caption: '한쪽 영역만 남음: 다시 맞추지 않는다', data: clusterOf([up(1, repeat(4, api)), up(4, repeat(2, api)), up(5, [api])]) },
  { caption: '무너진 동안: 문제 색은 고른 것의 Running 에만, 막대는 먹 그대로', data: clusterOf([up(1, repeat(4, apiDown)), up(2, [apiDown, worker, worker])], { waiting: 3 }) },
  { caption: '빈 노드에도 들어가지 않는 파드: "노드보다 큰 파드"', data: BIG },
  { caption: 'Pending 이 많음: 칸은 여덟까지, 나머지는 "+N"', data: clusterOf([up(1, repeat(4, api))], { waiting: 1200, cappedBy: 'oversized' }) },
  { caption: '작은 파드가 많음: 상자 안에서 줄을 바꾸고 32개를 넘으면 "+N"', data: clusterOf([up(1, repeat(29, small)), up(2, repeat(58, small), XLARGE), up(3, repeat(9, small))]) },
  { caption: '노드 12: 노드만 스크롤하고 Pending 과 걸린 까닭은 늘 보인다', data: MANY },
  { caption: '긴 이름과 천 단위: 이름만 말줄임', data: { ...MANY, name: '주문을 받아 결제까지 처리하는 API 서버', running: 3200, readyNodes: 100 } },
  { caption: '클러스터를 고름', data: clusterOf([up(1, [api, api, { ...worker, other: false }]), up(2, [api])], { name: CLUSTER_NAME, waiting: 1, cappedBy: 'nodes' }) },
]

// EKS 를 골랐을 때의 이름표: 파드의 수, 자리 없는 파드가 있으면 셋째 줄
const PODS_NOW: GraphMarkerData = { ...PICKED_NOW, rate: ['초당 1,200', '처리 한도 1,000 · 파드 10+2', 'Pending 3'] }

const NODE_UPS: ReadonlyArray<{ caption: string; nodeUps: readonly GraphNodeUp[] }> = [
  { caption: '하나', nodeUps: [{ at: 90, label: '노드 2', side: 'left' }] },
  {
    caption: '글자가 겹쳐 선만 남은 것(1:32)',
    nodeUps: [{ at: 90, label: '노드 2', side: 'left' }, { at: 92, label: null, side: 'left' }, { at: 128, label: '노드 4', side: 'left' }],
  },
  { caption: '축의 왼쪽 끝이면 글자가 선의 오른쪽', nodeUps: [{ at: 12, label: '노드 100', side: 'right' }] },
]

export function ClusterSections() {
  return (
    <>
      <Section title="클러스터 칸">
        <p className="catalog-caption">그래프 띠에서 Deployment 나 클러스터를 골랐을 때 클러스터의 지금 모습. 상자는 노드(실선 뜬 것, 점선 뜨는 중), 칸은 파드(채움 Running, 빗금 ContainerCreating, 주황 점선 Pending), 옅은 것은 고르지 않은 워크로드의 파드. 노드마다 놓인 파드의 요청량 합 ÷ 줄 수 있는 양을 막대의 길이와 숫자로, 노드는 가용 영역 셋의 묶음으로. 파드 칸에 올리면 요청량이, 막대에 올리면 쓴 양과 줄 수 있는 양이, 범례의 말에 올리면 설명이 뜬다</p>
        <div className="catalog-clusters">
          {CLUSTERS.map(({ caption, data }) => (
            <Sample key={caption} caption={caption} data={data} />
          ))}
        </div>
      </Section>

      <Section title="그래프 띠의 클러스터 칸">
        <p className="catalog-caption">화면 폭 1280 의 띠: 노드 여섯과 Pending 이 스크롤 없이</p>
        <div className="catalog-strip-1280">
          <StripSample data={SIX} />
        </div>
        <p className="catalog-caption">화면 폭 1024 의 띠, 노드 12</p>
        <div className="catalog-strip-1024">
          <StripSample data={MANY} />
        </div>
        <p className="catalog-caption">그래프의 아래(화면 폭 1024 바로 아래): 영역마다 상자 둘씩</p>
        <div className="catalog-strip-1024">
          <StripSample data={MANY} stacked />
        </div>
        <p className="catalog-caption">좁은 화면: 영역 셋이 그대로 나란하다</p>
        <div className="catalog-narrow">
          <StripSample data={MIXED} stacked />
        </div>
        <p className="catalog-caption">글꼴이 넓은 기기: 상자의 자리는 같고 영역은 "2a" 만 남는다</p>
        <div className="catalog-narrow catalog-wide-font">
          <StripSample data={MIXED} stacked />
        </div>
      </Section>

      <Section title="그래프의 노드가 뜬 시각">
        {NODE_UPS.map(({ caption, nodeUps }) => (
          <div key={caption}>
            <p className="catalog-caption">{caption}</p>
            <GraphStrip open onToggle={() => undefined} legend={PICKED_LEGEND}>
              <Graph label={GRAPH_LABEL} data={{ ...PICKED, nodeUps }} now={PODS_NOW} />
            </GraphStrip>
          </div>
        ))}
      </Section>
    </>
  )
}

function Sample({ caption, data }: { caption: string; data: ClusterData }) {
  return (
    <figure>
      <figcaption className="catalog-caption">{caption}</figcaption>
      <Cluster data={data} />
    </figure>
  )
}

// 고른 컴퓨트가 있을 때의 그래프는 짧아 이름표가 반에서 넘어간다
function StripSample({ data, stacked }: { data: ClusterData; stacked?: boolean }) {
  return (
    <GraphStrip open onToggle={() => undefined} legend={PICKED_LEGEND} stacked={stacked}>
      <Graph label={GRAPH_LABEL} data={{ ...PICKED, nodeUps: [{ at: 90, label: '노드 2', side: 'left' }] }} now={PODS_NOW} narrow />
      <Cluster data={data} />
    </GraphStrip>
  )
}
