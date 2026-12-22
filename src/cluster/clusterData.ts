// 클러스터 칸이 그릴 값의 타입(SPEC-006 "클러스터 칸"). 칸은 이 값만 받고 계산(src/sim)을 모른다.
// 숫자와 상태만 넘긴다: "파드 N · 노드 N"·"파드 최대"·"뜨는 중"·"자리 없음 N" 같은 글자는 칸이 붙이고, 요약 문장만 받는 쪽(clusterView.ts)이 만든다

// 노드 안의 칸 하나: 도는 중 / 뜨는 중 / 빈자리. 자리 없는 파드는 노드 밖이라 수로만 받는다(waiting)
export type PodSlot = 'running' | 'starting' | 'empty'

export type ClusterNode = {
  readonly number: number // 뜬 차례의 번호("노드 2")
  readonly ready: boolean // 뜬 것인가. 뜨는 중이면 번호 대신 "뜨는 중"
  readonly slots: readonly PodSlot[] // 노드당 파드 수만큼, 놓인 파드가 앞
}

export type ClusterData = {
  readonly name: string // 고른 Deployment 의 이름
  readonly running: number // 머리의 "파드 N": 고른 Deployment 의 도는 중인 파드 수
  readonly readyNodes: number // 머리의 "노드 N": 클러스터의 뜬 노드 수
  readonly cappedBy: 'pods' | 'nodes' | null // 더 늘 수 없어 걸린 까닭("파드 최대"·"노드 최대")
  readonly nodes: readonly ClusterNode[] // 클러스터의 모든 노드, 번호 차례. 칸은 모든 Deployment 의 파드다(SPEC-010)
  readonly waiting: number // 클러스터의 자리 없는 파드 수(모든 Deployment)
  readonly down: boolean // 고른 Deployment 가 무너짐인가. 도는 중인 칸이 문제 색
  readonly summary: string // 칸의 이름표("API 서버 클러스터. 노드 2, 뜨는 중 1. 파드 도는 중 4, 뜨는 중 2, 자리 없음 1")
}

// 걸린 까닭의 글자. 칸의 머리와 요약 문장이 같이 쓴다
export const CAP_LABELS = { pods: '파드 최대', nodes: '노드 최대' } as const
