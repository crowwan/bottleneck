// 클러스터 칸이 그릴 값의 타입(SPEC-006 "클러스터 칸", SPEC-010). 칸은 이 값만 받고 계산(src/sim)을 모른다.
// 숫자와 상태만 넘긴다: 화면의 글자는 clusterText.ts 가 만들고, 요약 문장만 받는 쪽(clusterView.ts)이 채운다

// 파드의 세 상태: Running / ContainerCreating / Pending(노드 밖)
export type PodState = 'running' | 'starting' | 'waiting'

// 파드 칸 하나. 같은 Deployment 의 같은 상태면 같은 객체다
export type ClusterPod = {
  readonly workload: string // 어느 Deployment 의 것인가(이름)
  readonly state: PodState
  readonly other: boolean // 고른 Deployment 의 것이 아닌가. 옅게 그린다
  readonly down: boolean // 문제 색인가: 진하게 그리는 파드 가운데 무너진 Deployment 의 도는 중
}

export type ClusterNode = {
  readonly number: number // 뜬 차례의 번호("노드 2")
  readonly ready: boolean // 뜬 것인가. 뜨는 중이면 번호 대신 "뜨는 중"
  readonly slots: readonly (ClusterPod | null)[] // 놓인 파드, 놓인 차례. null 은 빈자리인데 앱에서는 넣지 않는다(SPEC-012 #269)
}

export type ClusterData = {
  readonly name: string // 고른 Deployment 의 이름, 클러스터를 골랐으면 "EKS 클러스터"
  readonly running: number // 머리의 "파드 N": 고른 Deployment 의 도는 중인 파드 수, 클러스터를 골랐으면 모두를 더한 수
  readonly readyNodes: number // 머리의 "노드 N": 클러스터의 뜬 노드 수
  readonly cappedBy: 'pods' | 'nodes' | null // 더 늘 수 없어 걸린 까닭("파드 최대"·"노드 최대")
  readonly nodes: readonly ClusterNode[] // 클러스터의 모든 노드, 번호 차례. 칸은 모든 Deployment 의 파드다(SPEC-010)
  readonly waiting: number // 클러스터의 자리 없는 파드 수(모든 Deployment)
  readonly waitingPods: readonly ClusterPod[] // 그 가운데 칸으로 그릴 것, 만든 차례. MAX_WAITING_PODS 개까지
  readonly hasOthers: boolean // 고른 것 말고 다른 Deployment 가 있는가. 범례에 "다른 워크로드"
  readonly summary: string // 칸의 이름표("EKS 클러스터. 노드 2, 뜨는 중 1. API 서버 파드 Running 4, Pending 1")
}

// "Pending" 묶음에 그리는 칸의 끝(여덟씩 네 줄). 개수에는 위 끝이 없어(100만도 된다) 다 그리면 화면이 멈춘다. 넘는 것은 칸 아래에 "+N" 으로
export const MAX_WAITING_PODS = 32

// 노드의 크기(SPEC-012). 칸은 이 값(SizedClusterData)을 받으면 노드마다의 막대와 가용 영역 묶음을 그리고, ClusterData 를 받으면 앞의 모양 그대로다

// 자리를 재는 두 가지. CPU 는 m, 메모리는 Mi
export type Resource = 'cpu' | 'memory'
export type ResourceAmounts = Readonly<Record<Resource, number>>

// 막대 둘의 값: 놓인 파드의 요청량 합과 줄 수 있는 양. 나누는 것은 칸이 한다
export type ResourceUsage = { readonly used: ResourceAmounts; readonly allocatable: ResourceAmounts }

export type SizedPod = ClusterPod & { readonly requests: ResourceAmounts }

export type SizedNode = {
  readonly number: number // 뜬 차례의 번호. 가용 영역도 이 번호로 정해진다
  readonly ready: boolean
  readonly usage: ResourceUsage
  readonly pods: readonly SizedPod[] // 놓인 파드만, 모두. 칸은 MAX_NODE_PODS 개까지 그린다
}

export type SizedClusterData = Omit<ClusterData, 'cappedBy' | 'nodes' | 'waitingPods'> & {
  readonly cappedBy: ClusterData['cappedBy'] | 'oversized' // oversized: 빈 노드에도 들어가지 않는 파드가 있다("노드보다 큰 파드")
  readonly usage: ResourceUsage // 머리의 채움: 뜬 노드에 놓인 파드의 요청량 합과 뜬 노드의 줄 수 있는 양 합
  readonly nodes: readonly SizedNode[]
  readonly waitingPods: readonly SizedPod[]
}

// 노드 상자 하나에 그리는 파드 칸의 끝. 넘는 것은 "+N"
export const MAX_NODE_PODS = 32
// 막대가 있는 칸의 Pending 줄에 그리는 칸의 끝. 노드 아래에 늘 보이는 한 줄이라 적게 두고, 넘는 것은 "+N"
export const MAX_PENDING_CELLS = 8
