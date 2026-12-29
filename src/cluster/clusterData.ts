// 클러스터 칸이 그릴 값의 타입(SPEC-006 "클러스터 칸", SPEC-010, SPEC-012). 칸은 이 값만 받고 계산의 결과를 읽지 않는다.
// 숫자와 상태만 넘긴다: 화면의 글자는 clusterText.ts 가 만들고, 요약 문장만 받는 쪽(clusterView.ts)이 채운다
import type { InstanceType, PodRequests, RegionCode } from '../sim/architecture'

// 파드의 다섯 상태(SPEC-022): Running 1/1 / ContainerCreating / Running 0/1 / Pending(노드 밖) / Terminating
export type PodState = 'running' | 'starting' | 'notReady' | 'waiting' | 'terminating'

// 파드 칸 하나. 같은 Deployment 의 같은 버전의 같은 상태면 같은 객체다
export type ClusterPod = {
  readonly deployment: string // 어느 Deployment 의 것인가(요소 id). 이름은 같을 수 있어 가르는 것은 늘 이것이다
  readonly workload: string // 그 Deployment 의 이름
  readonly state: PodState
  readonly version: number // 몇째 버전인가(SPEC-024). 배포마다 하나씩 는다
  readonly fresh: boolean // 진행 중인 배포의 새 버전인가. 띠를 그린다
  readonly other: boolean // 고른 Deployment 의 것이 아닌가. 옅게 그린다
  readonly down: boolean // 문제 색인가: 진하게 그리는 파드 가운데 무너진 Deployment 의 도는 중
  readonly requests: PodRequests
}

// 막대 둘의 값: 놓인 파드의 요청량 합과 줄 수 있는 양. 나누는 것은 칸이 한다
export type ResourceUsage = { readonly used: PodRequests; readonly allocatable: PodRequests }

export type ClusterNode = {
  readonly number: number // 뜬 차례의 번호("노드 2"). 가용 영역도 이 번호로 정해진다
  readonly ready: boolean // 뜬 것인가. 뜨는 중이면 번호 대신 "뜨는 중"
  readonly usage: ResourceUsage
  readonly pods: readonly ClusterPod[] // 놓인 파드 모두(Terminating 도), 놓인 차례. 칸은 MAX_NODE_PODS 개까지 그린다
}

// 걸린 까닭: 파드 최대 / 노드 최대 / 빈 노드에도 들어가지 않는 파드가 있다
export type CappedBy = 'pods' | 'nodes' | 'oversized'

// Deployment 하나의 파드 수, 상태마다
export type WorkloadCounts = { readonly name: string } & Readonly<Record<PodState, number>>

export type ClusterData = {
  readonly name: string // 고른 Deployment 의 이름, 클러스터를 골랐으면 "EKS 클러스터"
  readonly running: number // 머리의 "파드 N": 고른 Deployment 의 도는 중인 파드 수, 클러스터를 골랐으면 모두를 더한 수
  readonly readyNodes: number // 머리의 "노드 N": 클러스터의 뜬 노드 수
  readonly usage: ResourceUsage // 머리의 채움: 뜬 노드에 놓인 파드의 요청량 합과 뜬 노드의 줄 수 있는 양 합
  readonly cappedBy: CappedBy | null
  readonly regionCode: RegionCode // 클러스터가 있는 리전(SPEC-018). 가용 영역의 이름이 여기서 나온다
  readonly instanceType: InstanceType // 모든 노드가 같다
  readonly nodes: readonly ClusterNode[] // 클러스터의 모든 노드, 번호 차례. 칸은 모든 Deployment 의 파드다(SPEC-010)
  readonly waiting: number // 클러스터의 자리 없는 파드 수(모든 Deployment)
  readonly waitingPods: readonly ClusterPod[] // 그 가운데 칸으로 그릴 것, 만든 차례. MAX_WAITING_PODS 개까지
  readonly states: readonly PodState[] // 이 문서의 파드에 있을 수 있는 상태, 범례의 차례(SPEC-022). notReady 가 없으면 running 의 말은 "Running 1/1"이 아니라 "Running"이다
  readonly rolling: boolean // 진행 중인 배포가 있는가. 범례에 "새 버전"(SPEC-024)
  readonly deployments: readonly string[] // 클러스터의 Deployment 들의 id, 요소 목록의 차례. 파드가 없는 것도 있다
  readonly workloads: ReadonlyArray<WorkloadCounts & { readonly id: string }> // 그 Deployment 들의 파드 수, 같은 차례
  readonly hasOthers: boolean // 고른 것 말고 다른 Deployment 가 있는가. 범례에 "다른 워크로드"
  readonly summary: string // 칸의 이름표("EKS 클러스터. 노드 2, 뜨는 중 1. CPU 78%, 메모리 41%. API 서버 파드 Running 4, Pending 1")
}

// 노드 상자 하나에 그리는 파드 칸의 끝. 넘는 것은 "+N"
export const MAX_NODE_PODS = 32
// Pending 줄에 그리는 칸의 끝. 노드 아래에 늘 보이는 한 줄이라 적게 두고, 넘는 것은 "+N"
export const MAX_WAITING_PODS = 8
