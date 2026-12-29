import { Cluster } from '../cluster/Cluster'
import { MAX_WAITING_PODS, type CappedBy, type ClusterData, type ClusterNode, type ClusterPod, type PodState, type ResourceUsage } from '../cluster/clusterData'
import { summaryOf } from '../cluster/clusterText'
import { ALL_STATES, PLAIN_STATES } from '../cluster/podStates'
import { clusterNameOf } from '../display/clusterHead'
import { ElementGraph } from '../graph/ElementGraph'
import type { GraphNodeUp } from '../graph/graphData'
import { GraphStrip } from '../graph/GraphStrip'
import { OverviewGraph } from '../graph/OverviewGraph'
import type { PodRequests } from '../sim/architecture'
import { BROKEN, BROKEN_NOW, ELEMENT, ELEMENT_LABEL, ELEMENT_NOW, OVERVIEW_LABEL } from './graphSamples'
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

const api: ClusterPod = { deployment: API, workload: API, state: 'running', version: 1, fresh: false, other: false, down: false, requests: API_SIZE }
const apiStarting: ClusterPod = { ...api, state: 'starting' }
const apiNotReady: ClusterPod = { ...api, state: 'notReady' }
const apiTerminating: ClusterPod = { ...api, state: 'terminating' }
const apiPending: ClusterPod = { ...api, state: 'waiting' }
const apiDown: ClusterPod = { ...api, down: true }
const worker: ClusterPod = { deployment: WORKER, workload: WORKER, state: 'running', version: 1, fresh: false, other: true, down: false, requests: WORKER_SIZE }
const workerStarting: ClusterPod = { ...worker, state: 'starting' }
const workerNotReady: ClusterPod = { ...worker, state: 'notReady' }
const workerTerminating: ClusterPod = { ...worker, state: 'terminating' }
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

type Extra = { name?: string; waiting?: number; othersWaiting?: number; cappedBy?: CappedBy | null; states?: ClusterData['states'] }

function clusterOf(nodes: readonly ClusterNode[], { name = API, waiting = 0, othersWaiting = 0, cappedBy = null, states = PLAIN_STATES }: Extra = {}): ClusterData {
  const pods = nodes.flatMap((node) => node.pods)
  const ready = nodes.filter((node) => node.ready)
  const usage: ResourceUsage = { used: sumOf(ready.map((node) => node.usage.used)), allocatable: sumOf(ready.map((node) => node.usage.allocatable)) }
  const count = (state: PodState, workload: string) => pods.filter((pod) => pod.state === state && pod.workload === workload).length
  const workloads = [API, WORKER].map((workload) => ({ id: workload, name: workload, running: count('running', workload), starting: count('starting', workload), notReady: count('notReady', workload), waiting: workload === API ? waiting : othersWaiting, terminating: count('terminating', workload) }))
  const shown = workloads.filter(({ running, starting, notReady, waiting: pending, terminating }) => running + starting + notReady + pending + terminating > 0)
  return {
    regionCode: 'ap-northeast-2',
    name,
    running: pods.filter(({ state, other }) => state === 'running' && !other).length,
    readyNodes: ready.length,
    cappedBy,
    instanceType: 'm7g.large',
    usage,
    nodes,
    waiting: waiting + othersWaiting,
    waitingPods: [...repeat(Math.min(waiting, MAX_WAITING_PODS), apiPending), ...repeat(othersWaiting, workerPending)].slice(0, MAX_WAITING_PODS),
    states,
    rolling: pods.some(({ fresh }) => fresh),
    deployments: [API, WORKER],
    workloads,
    hasOthers: pods.some(({ other }) => other),
    summary: summaryOf({ readyNodes: ready.length, startingNodes: nodes.length - ready.length, usage, workloads: shown, states, cappedBy }),
  }
}

const MIXED = clusterOf([up(1, [api, api, worker]), up(2, [api, worker, worker]), up(3, [api, apiStarting]), booting(4)], { waiting: 2 })
// 다섯 상태(SPEC-022)가 고른 것과 다른 워크로드에 모두 있다
const LIFECYCLE = clusterOf([up(1, [api, apiNotReady, apiStarting, apiTerminating]), up(2, [worker, workerNotReady, workerStarting, workerTerminating].map((pod) => ({ ...pod, requests: API_SIZE })))], { waiting: 2, othersWaiting: 1, states: ALL_STATES })
// 배포가 진행 중(SPEC-024): 새 버전은 어느 상태든 위 변이 굵다. 노드 1 은 옛 버전, 2 는 새 버전, 3 은 다른 워크로드의 새 버전
const fresh = (pod: ClusterPod): ClusterPod => ({ ...pod, version: 2, fresh: true, requests: API_SIZE })
const ROLLING_BASE = clusterOf(
  [up(1, [api, api, api, apiTerminating]), up(2, [api, apiNotReady, apiStarting, apiTerminating].map(fresh)), up(3, [worker, workerNotReady, workerStarting, workerTerminating].map(fresh)), up(4, [apiDown, apiDown].map(fresh))],
  { waiting: 2, states: ALL_STATES },
)
const ROLLING: ClusterData = { ...ROLLING_BASE, waitingPods: ROLLING_BASE.waitingPods.map(fresh) }
// 좁은 화면에는 고르기가 없어 "다른 워크로드"가 없다
const vivid = (pod: ClusterPod): ClusterPod => ({ ...pod, other: false })
const ROLLING_IN_STRIP: ClusterData = { ...ROLLING, name: clusterNameOf(null), nodes: ROLLING.nodes.map((node) => ({ ...node, pods: node.pods.map(vivid) })), hasOthers: false }
const MANY = clusterOf(
  Array.from({ length: 12 }, (_, index) => up(index + 1, index % 3 === 2 ? [api, worker, worker] : repeat(4, api))),
  { waiting: 4, cappedBy: 'nodes' },
)
const BIG = clusterOf([up(1, [worker, worker])], { waiting: 3, cappedBy: 'oversized' })

const CLUSTERS: ReadonlyArray<{ caption: string; data: ClusterData }> = [
  { caption: '노드 하나: 나머지 영역은 비어 있다', data: clusterOf([up(1, [api, api, api])]) },
  { caption: '다섯 상태: Running 1/1(채움) · Running 0/1(빈 실선) · ContainerCreating(빗금) · Terminating(회색 점선) · Pending(주황 점선). 노드 2 는 다른 워크로드의 것', data: LIFECYCLE },
  { caption: '배포가 진행 중: 새 버전은 위 변이 굵고 범례에 "새 버전"이 있다. 노드 1 은 옛 버전, 2 는 새 버전, 3 은 다른 워크로드의 새 버전, 4 는 무너진 새 버전', data: ROLLING },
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
  { caption: '클러스터를 고름', data: clusterOf([up(1, [api, api, { ...worker, other: false }]), up(2, [api])], { name: clusterNameOf(null), waiting: 1, cappedBy: 'nodes' }) },
]

const NODE_UPS: ReadonlyArray<{ caption: string; nodeUps: readonly GraphNodeUp[] }> = [
  { caption: '하나', nodeUps: [{ at: 90, label: '노드 2', side: 'left' }] },
  {
    caption: '글자가 겹쳐 선만 남은 것(1:02)',
    nodeUps: [{ at: 60, label: '노드 2', side: 'left' }, { at: 62, label: null, side: 'left' }, { at: 125, label: '노드 4', side: 'left' }],
  },
  { caption: '축의 왼쪽 끝이면 글자가 선의 오른쪽', nodeUps: [{ at: 12, label: '노드 100', side: 'right' }] },
]

export function ClusterSections() {
  return (
    <>
      <Section title="클러스터 칸">
        <p className="catalog-caption">클러스터의 지금 모습. 상자는 노드(실선 뜬 것, 점선 뜨는 중), 칸은 파드(채움 Running, 빗금 ContainerCreating, 주황 점선 Pending. 준비까지나 끝나는 시간이 있는 문서면 빈 실선 Running 0/1, 회색 점선 Terminating 이 더 있다), 옅은 것은 고르지 않은 워크로드의 파드. 노드마다 놓인 파드의 요청량 합 ÷ 줄 수 있는 양을 막대의 길이와 숫자로, 노드는 가용 영역 셋의 묶음으로. 파드 칸에 올리면 요청량이, 막대에 올리면 쓴 양과 줄 수 있는 양이, 범례의 말에 올리면 설명이 뜬다</p>
        <div className="catalog-clusters">
          {CLUSTERS.map(({ caption, data }) => (
            <Sample key={caption} caption={caption} data={data} />
          ))}
        </div>
      </Section>

      <Section title="그래프 띠의 클러스터 칸">
        <p className="catalog-caption">그래프의 아래(화면 폭 760 바로 아래), 노드 12</p>
        <div className="catalog-strip-759">
          <StripSample data={MANY} />
        </div>
        <p className="catalog-caption">좁은 화면: 영역 셋이 그대로 나란하다</p>
        <div className="catalog-narrow">
          <StripSample data={MIXED} />
        </div>
        <p className="catalog-caption">좁은 화면의 다섯 상태: 범례가 세 줄이고 칸의 높이는 그대로다</p>
        <div className="catalog-narrow">
          <StripSample data={LIFECYCLE} />
        </div>
        <p className="catalog-caption">좁은 화면의 배포 중: 범례의 말이 여섯이면 차례대로 감기고 막대 둘의 이름은 그 아래 한 줄이다. 줄은 셋, 칸의 높이는 그대로다</p>
        <div className="catalog-narrow">
          <StripSample data={ROLLING_IN_STRIP} />
        </div>
        <p className="catalog-caption">글꼴이 넓은 기기: 상자의 자리는 같고 영역은 "2a" 만 남는다</p>
        <div className="catalog-narrow catalog-wide-font">
          <StripSample data={MIXED} />
        </div>
      </Section>

      <Section title="그래프의 노드가 뜬 시각">
        {NODE_UPS.map(({ caption, nodeUps }) => (
          <div key={caption}>
            <p className="catalog-caption">{caption}</p>
            <div className="catalog-graph-card">
              <ElementGraph label={ELEMENT_LABEL} data={{ ...ELEMENT, nodeUps }} now={ELEMENT_NOW} />
            </div>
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

// 좁은 화면의 띠: 그래프는 시험 전체뿐이고 그 아래에 칸이 온다
function StripSample({ data }: { data: ClusterData }) {
  return (
    <GraphStrip open onToggle={() => undefined}>
      <OverviewGraph label={OVERVIEW_LABEL} data={BROKEN} now={{ ...BROKEN_NOW, rate: [{ text: '초당 1,200' }] }} />
      <Cluster data={data} />
    </GraphStrip>
  )
}
