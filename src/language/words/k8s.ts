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
}

const en = {
  replicas: 'Number of pods in the Deployment',
  minReplicas: 'Fewest pods that pod scaling keeps',
  maxReplicas: 'Most pods that pod scaling allows',
  requestsCpu: 'CPU one pod reserves on a node (1,000m = 1 vCPU)',
  requestsMemory: 'Memory one pod reserves on a node',
  running: 'Pods that count toward capacity',
  containerCreating: 'Placed on a node, pod startup time still passing',
} satisfies typeof ko

export const k8sWords = wordsOf({ ko, en })
