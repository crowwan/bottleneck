// 클러스터 칸의 글자(SPEC-006 "클러스터 칸", SPEC-010 "말"). 칸의 말은 모두 여기에 모은다. React 를 모르는 순수 함수
import { clusterNameOf } from '../display/clusterHead'
import { formatCount } from '../display/format'
import { K8S_WORDS, type K8sWord } from '../display/k8sWords'
import { resourceLabel, resourceText, type Resource } from '../display/resourceText'
import { formatUsage, formatWhole } from '../display/tipFormat'
import { clusterWords } from '../language/words/cluster'
import type { RegionCode } from '../sim/architecture'
import { REGION_INFO, zonePrefixOf } from '../sim/regions'
import type { CappedBy, ClusterData, ClusterNode, ClusterPod, PodState, ResourceUsage, WorkloadCounts } from './clusterData'
import { PLAIN_STATES } from './podStates'

const POD_WORDS: Readonly<Record<PodState, K8sWord>> = { running: K8S_WORDS.ready, starting: K8S_WORDS.containerCreating, notReady: K8S_WORDS.notReady, waiting: K8S_WORDS.pending, terminating: K8S_WORDS.terminating }

// 파드의 상태. 범례(설명도)·올리면 뜨는 정보·"Pending N" 이 같이 쓴다. 준비 확인이 없는 문서의 도는 파드는 "Running 1/1"이 아니라 "Running"이다(SPEC-022)
export function podWordOf(state: PodState, states: ClusterData['states']): K8sWord {
  return state === 'running' && !states.includes('notReady') ? K8S_WORDS.running : POD_WORDS[state]
}
// 걸린 까닭. Pending 줄과 요약 문장이 같이 쓴다
export function capLabel(cappedBy: CappedBy): string {
  return clusterWords().caps[cappedBy]
}

const NBSP = '\u00a0' // 줄이 바뀌지 않는 빈칸
export const ZONES = ['a', 'b', 'c'] as const // 리전마다 쓰는 영역의 첫째 · 둘째 · 셋째 자리. 화면의 이름은 zoneNameOf
export type Zone = (typeof ZONES)[number]
const MAX_SUMMARY_WORKLOADS = 4 // 요약 문장이 수를 읽는 Deployment 의 끝

// 가용 영역은 번호 차례로 돌아간다. 그림만이고 계산에는 쓰지 않는다
export function zoneOf(number: number): Zone {
  return ZONES[(number - 1) % ZONES.length]
}

// 가용 영역의 줄인 이름: 서울은 "2a", 도쿄의 둘째는 "1c"(SPEC-018)
export function zoneNameOf(code: RegionCode, zone: Zone): string {
  return REGION_INFO[code].zones[ZONES.indexOf(zone)]
}

// 가용 영역의 온 이름: "ap-northeast-2a"
export function fullZoneNameOf(code: RegionCode, zone: Zone): string {
  return `${zonePrefixOf(code)}${zoneNameOf(code, zone)}`
}

// 노드 상자의 머리: "노드 3"·"뜨는 중". 영역은 묶음의 이름표가 말한다
export function nodeLabelOf({ number, ready }: Pick<ClusterNode, 'number' | 'ready'>): string {
  return ready ? nodeNameOf(number) : clusterWords().starting.replaceAll(' ', NBSP)
}

// 노드의 이름. 카드에서는 뜨는 중이어도 번호로 부른다(뜨는 중인 것이 둘이면 "뜨는 중"만으로 갈리지 않는다)
export function nodeNameOf(number: number): string {
  return clusterWords().nodeName(number)
}

// 노드의 카드에서 이름 아래: "ap-northeast-2a", 뜨는 중이면 "ap-northeast-2a · 뜨는 중"
export function nodePlaceText({ number, ready }: Pick<ClusterNode, 'number' | 'ready'>, code: RegionCode): string {
  const zone = fullZoneNameOf(code, zoneOf(number))
  return ready ? zone : `${zone} · ${clusterWords().starting}`
}

// 노드 목록의 줄에서 이름 뒤의 값: "CPU 93% · 메모리 54%", "뜨는 중"
export function nodeValueOf({ ready, usage }: Pick<ClusterNode, 'ready' | 'usage'>): string {
  return ready ? usageTexts(usage).join(' · ') : clusterWords().starting
}

// 접힌 묶음 "노드"의 한 줄: "3개", "2개 · 뜨는 중 1개"
export function nodeCountsText(nodes: readonly Pick<ClusterNode, 'ready'>[]): string {
  const ready = nodes.filter((node) => node.ready).length
  const starting = nodes.length - ready
  const words = clusterWords()
  return [words.readyCount(formatWhole(ready)), ...(starting > 0 ? [words.startingCount(formatWhole(starting))] : [])].join(' · ')
}

// 노드에 놓인 파드를 Deployment 마다 센 것(뜨는 중인 파드도 놓인 것이다). Terminating 은 파드의 수에 들지 않지만 자리를 쥐고 있어 따로 센다. 차례는 먼저 놓인 것부터
export function podsPerDeployment(pods: readonly ClusterPod[]): { id: string; name: string; count: number; terminating: number }[] {
  const counts = new Map<string, { id: string; name: string; count: number; terminating: number }>()
  for (const { deployment, workload, state } of pods) {
    const { count, terminating } = counts.get(deployment) ?? { count: 0, terminating: 0 }
    const gone = state === 'terminating'
    counts.set(deployment, { id: deployment, name: workload, count: count + (gone ? 0 : 1), terminating: terminating + (gone ? 1 : 0) })
  }
  return [...counts.values()]
}

// 노드의 카드에서 Deployment 이름 뒤의 값: "파드 3", "파드 3 · Terminating 1"
export function placedPodsText({ count, terminating }: { count: number; terminating: number }): string {
  const placed = clusterWords().pods(formatWhole(count))
  return terminating === 0 ? placed : `${placed} · ${K8S_WORDS.terminating.word} ${formatWhole(terminating)}`
}

// 파드 칸에 올리면 뜨는 정보: "api · Running 1/1 · 450m · 1,024Mi"
export function podTipOf({ workload, state, requests }: ClusterPod, states: ClusterData['states']): string {
  return [workload, podWordOf(state, states).word, resourceText('cpu', requests.cpu), resourceText('memory', requests.memory)].join(' · ')
}

// 쓴 양과 줄 수 있는 양: "1,800m / 1,930m"
export function usageAmountOf(resource: Resource, { used, allocatable }: ResourceUsage): string {
  return `${resourceText(resource, used[resource])} / ${resourceText(resource, allocatable[resource])}`
}

// 막대에 올리면 뜨는 정보: "CPU 1,800m / 1,930m"
export function usageTipOf(resource: Resource, usage: ResourceUsage): string {
  return `${resourceLabel(resource)} ${usageAmountOf(resource, usage)}`
}

// 막대의 값: 요청량 합 ÷ 줄 수 있는 양. 뜬 노드가 없어 줄 수 있는 양이 0 이면 0
export function shareOf(resource: Resource, { used, allocatable }: ResourceUsage): number {
  return allocatable[resource] === 0 ? 0 : used[resource] / allocatable[resource]
}

// 클러스터 전체의 채움 둘: "CPU 78%"·"메모리 41%". 머리는 " · ", 요약 문장은 ", " 로 잇는다
export function usageTexts(usage: ResourceUsage): string[] {
  return (['cpu', 'memory'] as const).map((resource) => `${resourceLabel(resource)} ${formatUsage(shareOf(resource, usage))}`)
}

// 칸의 머리와 카드의 접힌 묶음이 같이 쓰는 글자: "파드 4 · 노드 3"
export function podNodeText({ running, readyNodes }: Pick<ClusterData, 'running' | 'readyNodes'>): string {
  return `${clusterWords().pods(formatCount(running))} · ${clusterWords().nodes(formatCount(readyNodes))}`
}

// 카드의 접힌 묶음 "클러스터"의 한 줄(SPEC-014): 걸린 까닭이 있으면 뒤에
export function clusterLineOf(data: Pick<ClusterData, 'running' | 'readyNodes' | 'cappedBy'>): string {
  return data.cappedBy === null ? podNodeText(data) : `${podNodeText(data)} · ${capLabel(data.cappedBy)}`
}

// 클러스터를 고른 패널의 제목 아래 한 줄. 파드 수는 칸의 머리와 같은 표기다
export function clusterCountsText(deployments: number, pods: number): string {
  return `${clusterWords().deployments(String(deployments))} · ${clusterWords().pods(formatCount(pods))}`
}

type SummaryCounts = {
  readonly name?: string // 클러스터의 이름(clusterNameOf). 없으면 리전이 하나일 때의 이름
  readonly readyNodes: number
  readonly startingNodes: number
  readonly usage: ResourceUsage // 클러스터 전체의 채움(SPEC-012)
  readonly workloads: readonly WorkloadCounts[]
  readonly states?: ClusterData['states'] // 없으면 준비 확인도 끝나는 시간도 없는 문서의 것
  readonly cappedBy: CappedBy | null
}

// 요약 문장. Deployment 는 받은 차례로 넷까지 읽고 나머지는 "외 N개"
export function summaryOf({ name = clusterNameOf(null), readyNodes, startingNodes, usage, workloads, states = PLAIN_STATES, cappedBy }: SummaryCounts): string {
  const words = clusterWords()
  const rest = workloads.length - MAX_SUMMARY_WORKLOADS
  return [
    name,
    `${words.nodes(formatWhole(readyNodes))}${startingNodes > 0 ? `, ${words.starting} ${formatWhole(startingNodes)}` : ''}`,
    usageTexts(usage).join(', '),
    ...workloads.slice(0, MAX_SUMMARY_WORKLOADS).map((workload) => words.workload(workload.name, podCountsText(workload, states))),
    ...(rest > 0 ? [words.moreWorkloads(String(rest))] : []),
    ...(cappedBy === null ? [] : [capLabel(cappedBy)]),
  ].join('. ')
}

// "Ready 4, 준비 전 1, Pending 2". 0 인 것은 빼고, 파드가 하나도 없으면 "0". 뒤에 수가 붙어 "Running 0/1 2"로 읽히지 않게 두 Running 은 말이 다르다. 준비 확인이 없는 문서는 "Running 4"다
export function podCountsText(counts: Readonly<Record<PodState, number>>, states: ClusterData['states']): string {
  const labels: Readonly<Record<PodState, string>> = {
    running: states.includes('notReady') ? 'Ready' : K8S_WORDS.running.word,
    starting: K8S_WORDS.containerCreating.word,
    notReady: clusterWords().notReady,
    waiting: K8S_WORDS.pending.word,
    terminating: K8S_WORDS.terminating.word,
  }
  const shown = (['running', 'starting', 'notReady', 'waiting', 'terminating'] as const).filter((state) => counts[state] > 0)
  return shown.length === 0 ? '0' : shown.map((state) => `${labels[state]} ${formatWhole(counts[state])}`).join(', ')
}
