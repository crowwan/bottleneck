// 클러스터 칸의 글자(SPEC-006 "클러스터 칸", SPEC-010 "말"). 칸의 말은 모두 여기에 모은다. React 를 모르는 순수 함수
import { CLUSTER_NAME, NODE_CAP_LABEL } from '../display/clusterHead'
import { formatCount } from '../display/format'
import { K8S_WORDS, type K8sWord } from '../display/k8sWords'
import { formatWhole } from '../display/tipFormat'
import type { ClusterData, ClusterNode, ClusterPod, PodState } from './clusterData'

// 파드의 상태. 범례(설명도)·올리면 뜨는 정보·요약 문장·"Pending N" 이 같이 쓴다
export const POD_WORDS: Readonly<Record<PodState, K8sWord>> = { running: K8S_WORDS.running, starting: K8S_WORDS.containerCreating, waiting: K8S_WORDS.pending }
export const OTHERS_LABEL = '다른 워크로드'
// 걸린 까닭. 칸의 머리와 요약 문장이 같이 쓴다
export const CAP_LABELS = { pods: '파드 최대', nodes: NODE_CAP_LABEL } as const

const NBSP = '\u00a0' // 줄이 바뀌지 않는 빈칸
const EMPTY_LABEL = '빈자리'
const NODE_STARTING_LABEL = '뜨는 중' // 노드의 상태. 파드의 상태와 달리 한글 그대로다
const ZONES = ['a', 'b', 'c'] as const
const MAX_SUMMARY_WORKLOADS = 4 // 요약 문장이 수를 읽는 Deployment 의 끝

// 노드 상자의 머리: "노드 3 · c". 가용 영역은 번호 차례로 돌아간다. 그림만이고 계산에는 쓰지 않는다
// 줄이 바뀔 수 있는 자리는 하나뿐이다(나머지는 줄이 바뀌지 않는 빈칸): 상자보다 길면 앞의 낱말이 빠지고 "3 · c"·"c" 가 남는다(Cluster.css)
export function nodeLabelOf({ number, ready }: Pick<ClusterNode, 'number' | 'ready'>): string {
  const zone = ZONES[(number - 1) % ZONES.length]
  return ready ? `노드 ${number}${NBSP}·${NBSP}${zone}` : `${NODE_STARTING_LABEL.replaceAll(' ', NBSP)}${NBSP}· ${zone}`
}

// 파드 칸에 올리면 뜨는 정보: "api · Running", 빈자리는 "빈자리"
export function podTipOf(pod: ClusterPod | null): string {
  return pod === null ? EMPTY_LABEL : `${pod.workload} · ${POD_WORDS[pod.state].word}`
}

// 클러스터를 고른 패널의 제목 아래 한 줄. 파드 수는 칸의 머리와 같은 표기다
export function clusterCountsText(deployments: number, pods: number): string {
  return `${K8S_WORDS.deployment.word} ${deployments}개 · 파드 ${formatCount(pods)}`
}

export type WorkloadCounts = { readonly name: string } & Readonly<Record<PodState, number>>
type SummaryCounts = { readonly readyNodes: number; readonly startingNodes: number; readonly workloads: readonly WorkloadCounts[]; readonly cappedBy: ClusterData['cappedBy'] }

// 요약 문장. Deployment 는 받은 차례로 넷까지 읽고 나머지는 "외 N개"
export function summaryOf({ readyNodes, startingNodes, workloads, cappedBy }: SummaryCounts): string {
  const rest = workloads.length - MAX_SUMMARY_WORKLOADS
  return [
    CLUSTER_NAME,
    `노드 ${formatWhole(readyNodes)}${startingNodes > 0 ? `, ${NODE_STARTING_LABEL} ${formatWhole(startingNodes)}` : ''}`,
    ...workloads.slice(0, MAX_SUMMARY_WORKLOADS).map((workload) => `${workload.name} 파드 ${podCountsText(workload)}`),
    ...(rest > 0 ? [`외 ${rest}개`] : []),
    ...(cappedBy === null ? [] : [CAP_LABELS[cappedBy]]),
  ].join('. ')
}

// "Running 4, Pending 2". 0 인 것은 빼고, 파드가 하나도 없으면 "0"
function podCountsText(counts: WorkloadCounts): string {
  const states = (['running', 'starting', 'waiting'] as const).filter((state) => counts[state] > 0)
  return states.length === 0 ? '0' : states.map((state) => `${POD_WORDS[state].word} ${formatWhole(counts[state])}`).join(', ')
}
