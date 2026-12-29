// 쿠버네티스의 말의 한 줄 설명. 말 자체는 두 언어가 같아 src/display/k8sWords.ts 에 있고, Deployment · Pending 은 알아보기의 한 줄을 읽는다
import { wordsOf } from '../language'

const ko = {
  replicas: 'Deployment 의 파드 수',
  minReplicas: '파드 확장이 지키는 가장 적은 파드 수',
  maxReplicas: '파드 확장이 지키는 가장 많은 파드 수',
  requestsCpu: '파드 하나가 노드에서 차지하는 CPU 의 자리(1,000m = vCPU 하나)',
  requestsMemory: '파드 하나가 노드에서 차지하는 메모리의 자리',
  running: '처리 한도에 드는 파드',
  containerCreating: '노드에 놓였고 파드가 뜨는 시간이 지나는 중',
  notReady: '컨테이너는 떴지만 준비 확인(readinessProbe)을 지나기 전이다. Service 가 아직 요청을 보내지 않는다',
  ready: '준비 확인을 지났다(Ready). Service 가 요청을 보낸다',
  terminating: '지워지는 중이다. 요청은 받지 않고, 끝날 때까지 노드의 자리를 차지한다',
  maxSurge: '배포 중에 replicas 보다 더 띄울 수 있는 파드의 수. 비율은 올림한다',
  maxUnavailable: '배포 중에 준비되지 않아도 되는 파드의 수. 비율은 내림한다',
}

const en = {
  replicas: 'Number of pods in the Deployment',
  minReplicas: 'Fewest pods that pod scaling keeps',
  maxReplicas: 'Most pods that pod scaling allows',
  requestsCpu: 'CPU one pod reserves on a node (1,000m = 1 vCPU)',
  requestsMemory: 'Memory one pod reserves on a node',
  running: 'Pods that count toward capacity',
  containerCreating: 'Placed on a node, pod startup time still passing',
  notReady: 'The container is running but has not passed its readiness probe. The Service does not send it requests yet',
  ready: 'Passed its readiness probe (Ready). The Service sends it requests',
  terminating: 'Being deleted. It receives no requests and holds its room on the node until it is gone',
  maxSurge: 'How many pods a rollout may run above replicas. The percentage rounds up',
  maxUnavailable: 'How many pods may be not ready during a rollout. The percentage rounds down',
} satisfies typeof ko

export const k8sWords = wordsOf({ ko, en })
