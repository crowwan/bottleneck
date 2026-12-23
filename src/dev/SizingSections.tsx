import { Cluster } from '../cluster/Cluster'
import { MAX_WAITING_PODS, type ResourceAmounts, type ResourceUsage, type SizedClusterData, type SizedNode, type SizedPod } from '../cluster/clusterData'
import { summaryOf } from '../cluster/clusterText'
import { CLUSTER_NAME } from '../display/clusterHead'
import { Graph } from '../graph/Graph'
import { GraphStrip } from '../graph/GraphStrip'
import { NumberField, PanelNote } from '../panel/fields'
import { allocatableText, fitText } from '../panel/sizingText'
import { GRAPH_LABEL, PICKED, PICKED_LEGEND, PICKED_NOW } from './graphSamples'
import { Section } from './Section'

// 노드의 크기(SPEC-012)의 부품 견본: 노드마다의 막대와 가용 영역 묶음이 있는 클러스터 칸, 설정 패널의 한 줄 셋. 값은 계산에서 오지 않고 여기서 적은 것이다

const noop = () => undefined
const API = 'api'
const WORKER = 'worker'
const API_SIZE: ResourceAmounts = { cpu: 450, memory: 1024 }
const WORKER_SIZE: ResourceAmounts = { cpu: 250, memory: 3072 }
const SMALL_SIZE: ResourceAmounts = { cpu: 50, memory: 128 }
const LARGE: ResourceAmounts = { cpu: 1930, memory: 7518 } // m7g.large
const XLARGE: ResourceAmounts = { cpu: 3920, memory: 15_391 } // m7g.xlarge
const NONE: ResourceAmounts = { cpu: 0, memory: 0 }

const api: SizedPod = { workload: API, state: 'running', other: false, down: false, requests: API_SIZE }
const apiStarting: SizedPod = { ...api, state: 'starting' }
const apiPending: SizedPod = { ...api, state: 'waiting' }
const apiDown: SizedPod = { ...api, down: true }
const worker: SizedPod = { workload: WORKER, state: 'running', other: true, down: false, requests: WORKER_SIZE }
const small: SizedPod = { ...api, requests: SMALL_SIZE }

function repeat<T>(count: number, value: T): T[] {
  return Array.from({ length: count }, () => value)
}

function sumOf(amounts: readonly ResourceAmounts[]): ResourceAmounts {
  return amounts.reduce((total, { cpu, memory }) => ({ cpu: total.cpu + cpu, memory: total.memory + memory }), NONE)
}

function up(number: number, pods: readonly SizedPod[], allocatable = LARGE): SizedNode {
  return { number, ready: true, usage: { used: sumOf(pods.map(({ requests }) => requests)), allocatable }, pods }
}

function booting(number: number): SizedNode {
  return { ...up(number, []), ready: false }
}

type Extra = { name?: string; waiting?: number; cappedBy?: SizedClusterData['cappedBy'] }

function sizedOf(nodes: readonly SizedNode[], { name = API, waiting = 0, cappedBy = null }: Extra = {}): SizedClusterData {
  const pods = nodes.flatMap((node) => node.pods)
  const ready = nodes.filter((node) => node.ready)
  const usage: ResourceUsage = { used: sumOf(ready.map((node) => node.usage.used)), allocatable: sumOf(ready.map((node) => node.usage.allocatable)) }
  const count = (state: SizedPod['state'], workload: string) => pods.filter((pod) => pod.state === state && pod.workload === workload).length
  const workloads = [API, WORKER].map((workload) => ({ name: workload, running: count('running', workload), starting: count('starting', workload), waiting: workload === API ? waiting : 0 }))
  const shown = workloads.filter(({ running, starting, waiting: pending }) => running + starting + pending > 0)
  return {
    name,
    running: pods.filter(({ state, other }) => state === 'running' && !other).length,
    readyNodes: ready.length,
    cappedBy,
    usage,
    nodes,
    waiting,
    waitingPods: repeat(Math.min(waiting, MAX_WAITING_PODS), apiPending),
    hasOthers: pods.some(({ other }) => other),
    summary: summaryOf({ readyNodes: ready.length, startingNodes: nodes.length - ready.length, usage, workloads: shown, cappedBy }),
  }
}

const MIXED = sizedOf([up(1, [api, api, worker]), up(2, [api, worker, worker]), up(3, [api, apiStarting]), booting(4)], { waiting: 2 })
const MANY = sizedOf(
  Array.from({ length: 12 }, (_, index) => up(index + 1, index % 3 === 2 ? [api, worker, worker] : repeat(4, api))),
  { waiting: 4, cappedBy: 'nodes' },
)
const BIG = sizedOf([up(1, [worker, worker])], { waiting: 3, cappedBy: 'oversized' })

const CLUSTERS: ReadonlyArray<{ caption: string; data: SizedClusterData }> = [
  { caption: '노드 하나: 나머지 영역은 비어 있다', data: sizedOf([up(1, [api, api, api])]) },
  { caption: '크기가 다른 파드가 한 노드에 섞임, 뜨는 중인 노드, Pending', data: MIXED },
  { caption: 'CPU 는 남는데 메모리가 먼저 참', data: sizedOf([1, 2, 3].map((number) => up(number, repeat(2, { ...worker, other: false })))) },
  { caption: '한쪽 영역만 남음: 다시 맞추지 않는다', data: sizedOf([up(1, repeat(4, api)), up(4, repeat(2, api)), up(5, [api])]) },
  { caption: '무너진 동안: 문제 색은 고른 것의 Running 에만, 막대는 먹 그대로', data: sizedOf([up(1, repeat(4, apiDown)), up(2, [apiDown, worker, worker])], { waiting: 3 }) },
  { caption: '빈 노드에도 들어가지 않는 파드: "노드보다 큰 파드"', data: BIG },
  { caption: '작은 파드가 많음: 상자 안에서 줄을 바꾸고 32개를 넘으면 "+N"', data: sizedOf([up(1, repeat(29, small)), up(2, repeat(58, small), XLARGE), up(3, repeat(9, small))]) },
  { caption: '노드 12: 가운데만 스크롤', data: MANY },
  { caption: '긴 이름과 천 단위: 이름만 말줄임', data: { ...MANY, name: '주문을 받아 결제까지 처리하는 API 서버', running: 3200, readyNodes: 100 } },
  { caption: '클러스터를 고름', data: sizedOf([up(1, [api, api, { ...worker, other: false }]), up(2, [api])], { name: CLUSTER_NAME, waiting: 1, cappedBy: 'nodes' }) },
]

// 열린 질문 1 의 두 모양. 남은 자리에 api 가 더 들어가는 수: 노드 1 은 하나(1,130m · 5,120Mi 를 씀), 노드 2 는 없음(메모리 354Mi 남음), 노드 3 은 셋
const WITHOUT_ROOM = [up(1, [api, api, worker]), up(2, [api, worker, worker]), up(3, [api])]
const ROOMS = [1, 0, 3]
const WITH_ROOM = WITHOUT_ROOM.map((node, index) => ({ ...node, room: ROOMS[index] }))

export function SizingSections() {
  return (
    <>
      <Section title="노드의 크기">
        <p className="catalog-caption">노드마다 놓인 파드의 요청량 합 ÷ 줄 수 있는 양을 막대의 길이와 숫자로, 노드는 가용 영역 셋의 묶음으로. 파드 칸에 올리면 요청량이, 막대에 올리면 쓴 양과 줄 수 있는 양이 뜬다</p>
        <div className="catalog-clusters catalog-sized">
          {CLUSTERS.map(({ caption, data }) => (
            <Sample key={caption} caption={caption} data={data} />
          ))}
        </div>
      </Section>

      <Section title="노드의 빈자리">
        <div className="catalog-clusters catalog-sized">
          <Sample caption="놓인 파드만(스펙의 모양, 앱의 기본)" data={sizedOf(WITHOUT_ROOM)} />
          <Sample caption="견줘 보기: 고른 Deployment 의 파드가 더 들어가는 수만큼 점선 칸" data={sizedOf(WITH_ROOM)} />
        </div>
      </Section>

      <Section title="그래프 띠의 노드의 크기">
        <p className="catalog-caption">그래프의 오른쪽(화면 폭 1024 이상)</p>
        <StripSample data={MIXED} />
        <p className="catalog-caption">화면 폭 1024 의 띠</p>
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

      <Section title="설정 패널의 노드의 크기">
        <div className="catalog-panels">
          <aside className="settings-panel" aria-label="요청량">
            <NumberField label="requests.cpu" unit="m" {...fieldOf('450')} />
            <NumberField label="requests.memory" unit="Mi" {...fieldOf('1024')} />
            <PanelNote>{fitText({ fits: true, instance: 'm7g.large', count: 4, first: 'cpu' })}</PanelNote>
          </aside>
          <aside className="settings-panel" aria-label="놓이는 수의 다른 문장">
            <PanelNote>{fitText({ fits: true, instance: 'm7g.large', count: 2, first: 'memory' })}</PanelNote>
            <PanelNote>{fitText({ fits: true, instance: 'm7g.2xlarge', count: 58, first: 'maxPods' })}</PanelNote>
            <PanelNote>{fitText({ fits: false, instance: 'm7g.large', over: 'cpu', allocatable: LARGE.cpu })}</PanelNote>
            <PanelNote>{fitText({ fits: false, instance: 'm7g.large', over: 'memory', allocatable: LARGE.memory })}</PanelNote>
          </aside>
          <aside className="settings-panel" aria-label="줄 수 있는 양">
            <PanelNote>{allocatableText(LARGE, 29)}</PanelNote>
          </aside>
        </div>
      </Section>
    </>
  )
}

function fieldOf(text: string) {
  return { text, alert: null, onTextChange: noop, onCommit: noop }
}

function Sample({ caption, data }: { caption: string; data: SizedClusterData }) {
  return (
    <figure>
      <figcaption className="catalog-caption">{caption}</figcaption>
      <Cluster data={data} />
    </figure>
  )
}

function StripSample({ data, stacked }: { data: SizedClusterData; stacked?: boolean }) {
  return (
    <GraphStrip open onToggle={noop} legend={PICKED_LEGEND} stacked={stacked}>
      <Graph label={GRAPH_LABEL} data={PICKED} now={PICKED_NOW} narrow />
      <Cluster data={data} />
    </GraphStrip>
  )
}
