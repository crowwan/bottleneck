import { Cluster } from '../cluster/Cluster'
import { MAX_WAITING_PODS, type ClusterData, type ClusterNode, type ClusterPod, type PodState } from '../cluster/clusterData'
import { summaryOf } from '../cluster/clusterText'
import { CLUSTER_NAME } from '../display/clusterHead'
import { Graph } from '../graph/Graph'
import type { GraphMarkerData, GraphNodeUp } from '../graph/graphData'
import { GraphStrip } from '../graph/GraphStrip'
import { GRAPH_LABEL, PICKED, PICKED_LEGEND, PICKED_NOW } from './graphSamples'
import { Section } from './Section'

// 클러스터 펼쳐 보기(SPEC-006, SPEC-010)의 부품 견본: 클러스터 칸, 그래프의 노드가 뜬 시각. 값은 계산에서 오지 않고 여기서 적은 것이다

type Counts = { running?: number; starting?: number; others?: number; othersStarting?: number; perNode?: number }

const API = 'API 서버'
const WORKER = '워커'

function pod(state: PodState, { other = false, down = false } = {}): ClusterPod {
  return { workload: other ? WORKER : API, state, other, down }
}

function repeat<T>(count: number, value: T): T[] {
  return Array.from({ length: count }, () => value)
}

// 뜬 노드 하나: 고른 것의 도는 중·뜨는 중, 다른 워크로드의 것, 나머지는 빈자리
function up(number: number, { running = 0, starting = 0, others = 0, othersStarting = 0, perNode = 4 }: Counts): ClusterNode {
  const pods = [
    ...repeat(running, pod('running')),
    ...repeat(starting, pod('starting')),
    ...repeat(others, pod('running', { other: true })),
    ...repeat(othersStarting, pod('starting', { other: true })),
  ]
  return { number, ready: true, slots: [...pods, ...repeat(perNode - pods.length, null)] }
}

// 뜨는 중인 노드: 모두 빈자리
function booting(number: number, perNode = 4): ClusterNode {
  return { ...up(number, { perNode }), ready: false }
}

function fullNodes(count: number, perNode = 4): ClusterNode[] {
  return Array.from({ length: count }, (_, index) => up(index + 1, { running: perNode, perNode }))
}

type Extra = { waiting?: number; othersWaiting?: number; down?: boolean; cappedBy?: ClusterData['cappedBy'] }

function clusterOf(drawn: readonly ClusterNode[], { waiting = 0, othersWaiting = 0, down = false, cappedBy = null }: Extra = {}): ClusterData {
  const nodes = drawn.map((node) => ({ ...node, slots: node.slots.map((slot) => (slot?.state === 'running' && !slot.other ? pod('running', { down }) : slot)) }))
  const slots = nodes.flatMap((node) => node.slots)
  const count = (state: PodState, other: boolean) => slots.filter((slot) => slot?.state === state && slot.other === other).length
  const readyNodes = nodes.filter(({ ready }) => ready).length
  const picked = { name: API, running: count('running', false), starting: count('starting', false), waiting }
  const others = { name: WORKER, running: count('running', true), starting: count('starting', true), waiting: othersWaiting }
  const hasOthers = others.running + others.starting + others.waiting > 0
  const waitingPods = [...repeat(waiting, pod('waiting')), ...repeat(othersWaiting, pod('waiting', { other: true }))].slice(0, MAX_WAITING_PODS)
  const summary = summaryOf({ readyNodes, startingNodes: nodes.length - readyNodes, workloads: hasOthers ? [picked, others] : [picked], cappedBy })
  return { name: API, running: picked.running, readyNodes, cappedBy, nodes, waiting: waiting + othersWaiting, waitingPods, hasOthers, summary }
}

const GROWING = clusterOf([up(1, { running: 4 }), up(2, { running: 1, starting: 2 }), booting(3)], { waiting: 3, down: true })
const DEFAULT_RANGE = clusterOf(fullNodes(10), { waiting: 4, down: true, cappedBy: 'nodes' })

// 클러스터를 골랐을 때(SPEC-010): API 서버만 무너졌다
const WHOLE: ClusterData = {
  name: CLUSTER_NAME,
  running: 7,
  readyNodes: 2,
  cappedBy: 'nodes',
  nodes: [
    { number: 1, ready: true, slots: [...repeat(3, pod('running', { down: true })), { ...pod('running'), workload: WORKER }] },
    { number: 2, ready: true, slots: [...repeat(3, { ...pod('running'), workload: WORKER }), pod('starting')] },
  ],
  waiting: 2,
  waitingPods: repeat(2, pod('waiting')),
  hasOthers: false,
  summary: summaryOf({
    readyNodes: 2,
    startingNodes: 0,
    workloads: [{ name: API, running: 3, starting: 1, waiting: 2 }, { name: WORKER, running: 4, starting: 0, waiting: 0 }],
    cappedBy: 'nodes',
  }),
}

const CLUSTERS: ReadonlyArray<{ caption: string; data: ClusterData }> = [
  { caption: '노드 하나, 빈자리 하나', data: clusterOf([up(1, { running: 3 })]) },
  { caption: '노드 여럿, 뜨는 중인 파드(ContainerCreating)', data: clusterOf([up(1, { running: 4 }), up(2, { running: 1, starting: 2 })]) },
  { caption: '무너진 동안: 뜨는 중인 노드, Pending', data: GROWING },
  {
    caption: '다른 워크로드의 파드는 옅게(Running·ContainerCreating·Pending)',
    data: clusterOf([up(1, { running: 2, others: 2 }), up(2, { running: 1, starting: 1, others: 1, othersStarting: 1 }), up(3, { othersStarting: 2 })], { waiting: 2, othersWaiting: 2 }),
  },
  {
    caption: '고른 것이 무너진 동안: 문제 색은 고른 것의 Running 에만',
    data: clusterOf([up(1, { running: 2, others: 2 }), up(2, { others: 3, othersStarting: 1 }), booting(3)], { waiting: 3, othersWaiting: 1, down: true }),
  },
  { caption: '클러스터를 고름: 모두 진하고 머리는 전체의 수, 문제 색은 무너진 Deployment 의 Running 에만', data: WHOLE },
  { caption: '파드 최대', data: clusterOf([...fullNodes(2), up(3, { running: 2 })], { down: true, cappedBy: 'pods' }) },
  { caption: '노드 최대, 기본값의 범위(노드 10 × 4 + Pending 4): 스크롤 없이', data: DEFAULT_RANGE },
  { caption: '긴 이름과 천 단위: 이름만 말줄임', data: { ...DEFAULT_RANGE, name: '주문을 받아 결제까지 처리하는 API 서버', running: 3200, readyNodes: 100 } },
  { caption: '넘침: 노드 30, 노드당 파드 8. 가운데만 스크롤', data: clusterOf(fullNodes(30, 8), { waiting: 12, down: true, cappedBy: 'nodes' }) },
  { caption: '자리 없는 파드가 32개를 넘음: 칸은 32개까지, 나머지는 "+N"', data: clusterOf(fullNodes(1), { waiting: 1200, down: true, cappedBy: 'nodes' }) },
  { caption: '노드당 파드 1', data: clusterOf([...fullNodes(3, 1), up(4, { starting: 1, perNode: 1 }), booting(5, 1)], { waiting: 1 }) },
  { caption: '노드당 파드 32: 한 줄에 여덟', data: clusterOf([up(1, { running: 32, perNode: 32 }), up(2, { running: 9, starting: 5, perNode: 32 })]) },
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
        <p className="catalog-caption">그래프 띠에서 Deployment 나 클러스터를 골랐을 때 클러스터의 지금 모습. 상자는 노드(실선 뜬 것, 점선 뜨는 중), 칸은 파드(채움 Running, 빗금 ContainerCreating, 테두리만 빈자리, 주황 점선 Pending), 옅은 것은 고르지 않은 워크로드의 파드. 칸에 올리면 이름과 상태가, 범례의 말에 올리면 설명이 뜬다</p>
        <div className="catalog-clusters">
          {CLUSTERS.map(({ caption, data }) => (
            <figure key={caption}>
              <figcaption className="catalog-caption">{caption}</figcaption>
              <Cluster data={data} />
            </figure>
          ))}
        </div>
      </Section>

      <Section title="그래프 띠의 클러스터 칸">
        <p className="catalog-caption">그래프의 오른쪽(화면 폭 1024 이상)</p>
        <StripSample data={DEFAULT_RANGE} />
        <p className="catalog-caption">그래프의 아래(화면 폭 1024 미만): 낮고 넓게</p>
        <StripSample data={GROWING} stacked />
        <p className="catalog-caption">좁은 폭: 기본값의 범위</p>
        <div className="catalog-narrow">
          <StripSample data={DEFAULT_RANGE} stacked />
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

// 고른 컴퓨트가 있을 때의 그래프는 짧아 이름표가 반에서 넘어간다
function StripSample({ data, stacked }: { data: ClusterData; stacked?: boolean }) {
  return (
    <GraphStrip open onToggle={() => undefined} legend={PICKED_LEGEND} stacked={stacked}>
      <Graph label={GRAPH_LABEL} data={{ ...PICKED, nodeUps: [{ at: 90, label: '노드 2', side: 'left' }] }} now={PODS_NOW} narrow />
      <Cluster data={data} />
    </GraphStrip>
  )
}
