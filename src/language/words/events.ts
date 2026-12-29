// 카드의 Events(SPEC-023): 묶음의 글자와 줄마다의 풀이. 줄의 reason · 오브젝트 · 메시지는 쿠버네티스가 남기는 글자 그대로라 여기에 없다(src/events/lines.ts)
import { wordsOf } from '../language'

// 숫자 뒤의 조사는 읽는 소리를 따른다: "8 로" · "3 으로", "노드 2 가" · "노드 3 이"
const to = (count: number) => `${count} ${/[036]$/.test(String(count)) ? '으로' : '로'}`
const endsInVowel = (count: number) => /[2459]$/.test(String(count))

const ko = {
  none: '없음',
  older: '앞의 것 더 보기',
  scaledUp: {
    utilization: (replicas: number) => `HPA 가 replicas 를 ${to(replicas)} 올렸다: CPU 사용률이 기준을 넘었다`,
    queue: (replicas: number) => `HPA 가 replicas 를 ${to(replicas)} 올렸다: 큐에 쌓인 것이 파드가 맡을 양을 넘었다`,
  },
  scaledDown: (replicas: number) => `HPA 가 replicas 를 ${to(replicas)} 내렸다: 모든 지표가 기준 아래다`,
  woken: (replicas: number) => `KEDA 가 쉬던 Deployment 를 깨웠다(0 → ${replicas})`,
  putToSleep: (replicas: number) => `KEDA 가 Deployment 를 재웠다(${replicas} → 0)`,
  podsAdded: (before: number, after: number) => `Deployment 가 파드를 ${before} 에서 ${to(after)} 늘렸다`,
  podsRemoved: (before: number, after: number) => `Deployment 가 파드를 ${before} 에서 ${to(after)} 줄였다`,
  // 배포가 바꾼 것(SPEC-024). 수가 그 버전의 것이라 어느 버전인지 말한다
  rollout: {
    newAdded: (before: number, after: number) => `배포: 새 버전의 파드를 ${before} 에서 ${to(after)} 늘렸다`,
    newRemoved: (before: number, after: number) => `배포: 새 버전의 파드를 ${before} 에서 ${to(after)} 줄였다`,
    oldRemoved: (before: number, after: number) => `배포: 옛 버전의 파드를 ${before} 에서 ${to(after)} 줄였다`,
  },
  placed: (node: number) => `스케줄러가 파드를 노드 ${node} 에 놓았다`,
  // 못 놓은 까닭
  noNodeUp: '놓을 노드가 없다: 뜬 노드가 하나도 없다',
  notPlaced: (why: string, rest: string) => `놓을 노드가 없다: ${why}. ${rest}`,
  everyNode: { cpu: 'CPU 가 모자란다', memory: '메모리가 모자란다', pods: '파드 수가 상한에 닿았다' },
  onEveryNode: (nodes: number, short: string) => (nodes === 1 ? `뜬 노드 1대에 ${short}` : `뜬 노드 ${nodes}대 모두 ${short}`),
  someNodes: {
    cpu: (count: number) => `CPU 가 모자란 것 ${count}대`,
    memory: (count: number) => `메모리가 모자란 것 ${count}대`,
    pods: (count: number) => `파드 수가 상한에 닿은 것 ${count}대`,
  },
  onSomeNodes: (nodes: number, shorts: string) => `뜬 노드 ${nodes}대 가운데 ${shorts}`,
  noVictims: '내보낼 파드도 없다',
  tooLarge: '빈 노드에도 들어가지 않는 크기다',
  started: '컨테이너가 떴다. 준비 확인을 지나면 요청을 받는다',
  killed: '컨테이너를 끝낸다. 사라질 때까지 Terminating 이다',
  nodeCalled: {
    karpenter: () => 'Karpenter 가 이 파드를 놓을 새 노드를 불렀다',
    clusterAutoscaler: (before: number, after: number) => `Cluster Autoscaler 가 이 파드 때문에 노드를 ${before} 에서 ${to(after)} 늘린다`,
  },
  nodeCapped: '노드가 최대라 Cluster Autoscaler 가 더 부르지 못했다',
  nodeLaunched: 'Karpenter 가 인스턴스를 띄웠다. 노드로 뜨기까지는 더 걸린다',
  nodeReady: (node: number) => `노드 ${node} ${endsInVowel(node) ? '가' : '이'} 떠서 파드를 받을 수 있다`,
  nodeRemoved: {
    karpenter: (node: number) => `Karpenter 가 빈 노드 ${node} ${endsInVowel(node) ? '를' : '을'} 지운다`,
    clusterAutoscaler: (node: number) => `Cluster Autoscaler 가 빈 노드 ${node} ${endsInVowel(node) ? '를' : '을'} 지우려고 표시했다`,
  },
}

const en = {
  none: 'None',
  older: 'Show older events',
  scaledUp: {
    utilization: (replicas) => `The HPA raised replicas to ${replicas}: CPU utilization is above target`,
    queue: (replicas) => `The HPA raised replicas to ${replicas}: the queue backlog is above the target per pod`,
  },
  scaledDown: (replicas) => `The HPA lowered replicas to ${replicas}: all metrics are below target`,
  woken: (replicas) => `KEDA woke the idle Deployment (0 → ${replicas})`,
  putToSleep: (replicas) => `KEDA scaled the Deployment to zero (${replicas} → 0)`,
  podsAdded: (before, after) => `The Deployment scaled its pods up from ${before} to ${after}`,
  podsRemoved: (before, after) => `The Deployment scaled its pods down from ${before} to ${after}`,
  rollout: {
    newAdded: (before, after) => `Rollout: scaled the new version up from ${before} to ${after}`,
    newRemoved: (before, after) => `Rollout: scaled the new version down from ${before} to ${after}`,
    oldRemoved: (before, after) => `Rollout: scaled the old version down from ${before} to ${after}`,
  },
  placed: (node) => `The scheduler placed the pod on Node ${node}`,
  noNodeUp: 'No node for this pod: no node is ready',
  notPlaced: (why, rest) => `No node for this pod: ${why}. ${rest}`,
  everyNode: { cpu: 'short of CPU', memory: 'short of memory', pods: 'at max pods per node' },
  onEveryNode: (nodes, short) => (nodes === 1 ? `the only ready node is ${short}` : `${nodes === 2 ? 'both' : `all ${nodes}`} ready nodes are ${short}`),
  someNodes: {
    cpu: (count) => `${count} short of CPU`,
    memory: (count) => `${count} short of memory`,
    pods: (count) => `${count} at max pods per node`,
  },
  onSomeNodes: (nodes, shorts) => (nodes === 1 ? `the only ready node: ${shorts}` : `of ${nodes} ready nodes, ${shorts}`),
  noVictims: 'There is no pod to evict either',
  tooLarge: 'The pod does not fit even on an empty node',
  started: 'The container started. It receives requests once it passes the readiness probe',
  killed: 'The container is being stopped. The pod stays Terminating until it is gone',
  nodeCalled: {
    karpenter: () => 'Karpenter requested a new node for this pod',
    clusterAutoscaler: (before, after) => `Cluster Autoscaler is scaling the nodes from ${before} to ${after} for this pod`,
  },
  nodeCapped: 'Cluster Autoscaler could not add a node: the cluster is at max nodes',
  nodeLaunched: 'Karpenter launched the instance. It still has to start up as a node',
  nodeReady: (node) => `Node ${node} is ready and can take pods`,
  nodeRemoved: {
    karpenter: (node) => `Karpenter is removing the empty Node ${node}`,
    clusterAutoscaler: (node) => `Cluster Autoscaler marked the empty Node ${node} for removal`,
  },
} satisfies typeof ko

export const eventsWords = wordsOf({ ko, en })
