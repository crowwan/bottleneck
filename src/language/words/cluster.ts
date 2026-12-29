// 클러스터: 캔버스 틀의 머리와 영역 띠, 클러스터 칸, 안쪽 화면. 파드의 상태(Running · Pending)는 두 언어가 같다(src/display/k8sWords.ts)
import { wordsOf } from '../language'

const ko = {
  name: 'EKS 클러스터',
  nodes: (count: string) => `노드 ${count}`,
  pods: (count: string) => `파드 ${count}`,
  nodeName: (number: number) => `노드 ${number}`,
  starting: '뜨는 중', // 노드의 상태
  notReady: '준비 전', // 수 앞에 붙는 Running 0/1 의 말(SPEC-022)
  // 카드의 접는 묶음
  clusterGroup: '클러스터',
  nodesGroup: '노드',
  // 접힌 묶음 "노드"의 한 줄: "2개 · 뜨는 중 1개"
  readyCount: (count: string) => `${count}개`,
  startingCount: (count: string) => `뜨는 중 ${count}개`,
  deployments: (count: string) => `Deployment ${count}개`,
  others: '다른 워크로드',
  // 걸린 까닭
  caps: { pods: '파드 최대', nodes: '노드 최대', oversized: '노드보다 큰 파드' },
  waitingForNode: '노드를 기다림',
  noNodes: '노드가 없습니다',
  resources: { cpu: 'CPU', memory: '메모리' },
  topBar: (resource: string) => `위 막대 ${resource}`,
  bottomBar: (resource: string) => `아래 막대 ${resource}`,
  moreNodes: (count: string) => `+${count} 노드`,
  // 요약 문장
  workload: (name: string, counts: string) => `${name} 파드 ${counts}`,
  moreWorkloads: (count: string) => `외 ${count}개`,
  // 영역 띠의 읽히는 이름: "가용 영역마다의 노드: 2a 1 뜨는 중 1, 2b 1, 2c 0"
  zoneNodes: (zones: string) => `가용 영역마다의 노드: ${zones}`,
  zoneStarting: (count: string) => ` 뜨는 중 ${count}`,
  enter: '클러스터 안으로 들어가기',
  enterNamed: (region: string) => `${region} 클러스터 안으로 들어가기`,
  leave: '흐름으로',
}

const en = {
  name: 'EKS cluster',
  nodes: (count) => `Nodes ${count}`,
  pods: (count) => `Pods ${count}`,
  nodeName: (number) => `Node ${number}`,
  starting: 'Starting',
  notReady: 'Not ready',
  clusterGroup: 'Cluster',
  nodesGroup: 'Nodes',
  readyCount: (count) => `Ready ${count}`,
  startingCount: (count) => `Starting ${count}`,
  deployments: (count) => `Deployments ${count}`,
  others: 'Other workloads',
  caps: { pods: 'Max replicas', nodes: 'Max nodes', oversized: 'Pod too large for a node' },
  waitingForNode: 'Waiting for a node',
  noNodes: 'No nodes',
  resources: { cpu: 'CPU', memory: 'Memory' },
  topBar: (resource) => `Top bar: ${resource}`,
  bottomBar: (resource) => `Bottom bar: ${resource}`,
  moreNodes: (count) => `+${count} ${count === '1' ? 'node' : 'nodes'}`,
  workload: (name, counts) => `${name} pods ${counts}`,
  moreWorkloads: (count) => `${count} more`,
  zoneNodes: (zones) => `Nodes per Availability Zone: ${zones}`,
  zoneStarting: (count) => ` (${count} starting)`,
  enter: 'Enter cluster',
  enterNamed: (region) => `Enter cluster in ${region}`,
  leave: 'Back to diagram',
} satisfies typeof ko

export const clusterWords = wordsOf({ ko, en })
