// 클러스터의 걸음에 일어난 일 (SPEC-023 "남는 줄"). 값만 있다: 이름과 메시지는 계산 밖(src/events)이 만든다
// 상태를 바꾸는 함수(cluster.ts · autoscale.ts)가 바꾸는 그 자리에서 적는다. 일이 없는 걸음은 늘 NOTHING 이다
import type { NodeScaleMethod, PodScaleMethod } from './architecture'

// 이어진 번호의 파드들. 파드의 번호는 그 클러스터에서 만든 차례이고 다시 쓰지 않는다. 파드의 수에는 위 끝이 없어 하나씩 두지 않는다
export type PodRun = { readonly first: number; readonly count: number }

// 놓을 노드가 없는 까닭마다의 뜬 노드 수. 한 노드에 둘이 모자라면 둘 다 센다
export type Shortage = { readonly cpu: number; readonly memory: number; readonly pods: number }

// deployment 는 요소 id, node 는 노드의 번호, pods 는 그 일을 겪은 파드(모두 한 버전이다). version 은 ReplicaSet 을 가른다: 배포마다 1 씩 는다(SPEC-024)
export type Happening =
  | { readonly type: 'rescaled'; readonly deployment: string; readonly method: PodScaleMethod; readonly from: number; readonly to: number } // 파드 수 확인이 replicas 를 바꾸기로 했다
  // Deployment 가 그 버전의 파드를 만들거나 없앴다. from · to 는 그 버전의 수다. 배포(SPEC-024)가 한 것이면 rollout 이 있고, 새 버전의 것인지 옛 버전의 것인지다
  | { readonly type: 'replicasChanged'; readonly deployment: string; readonly version: number; readonly from: number; readonly to: number; readonly rollout?: 'new' | 'old' }
  | { readonly type: 'placed'; readonly deployment: string; readonly version: number; readonly pods: readonly PodRun[]; readonly node: number }
  | {
      readonly type: 'notPlaced'
      readonly deployment: string
      readonly version: number
      readonly pods: readonly PodRun[]
      readonly upNodes: number // 그때 뜬 노드의 수
      readonly shortage: Shortage
      readonly tooLarge: boolean // 빈 노드에도 들어가지 않는 크기인가
    }
  | { readonly type: 'started'; readonly deployment: string; readonly version: number; readonly pods: readonly PodRun[] } // 컨테이너가 떴다
  | { readonly type: 'killed'; readonly deployment: string; readonly version: number; readonly pods: readonly PodRun[] } // Terminating 이 됐다
  // 이 파드들 때문에 노드를 불렀다. from · to 는 그 부르기 전체가 바꾼 노드의 수(뜨는 중인 것도), max 는 노드 최대
  | {
      readonly type: 'nodeCalled'
      readonly deployment: string
      readonly version: number
      readonly pods: readonly PodRun[]
      readonly node: number // 이 파드들이 놓일 새 노드
      readonly method: NodeScaleMethod
      readonly from: number
      readonly to: number
      readonly max: number
    }
  | { readonly type: 'nodeCapped'; readonly deployment: string; readonly version: number; readonly pods: readonly PodRun[]; readonly method: NodeScaleMethod } // 노드 최대라 노드를 하나도 부르지 못했다
  | { readonly type: 'nodeLaunched'; readonly node: number; readonly method: NodeScaleMethod } // 인스턴스를 띄웠다. 아직 뜬 것은 아니다
  | { readonly type: 'nodeReady'; readonly node: number }
  | { readonly type: 'nodeRemoved'; readonly node: number; readonly method: NodeScaleMethod } // 빈 노드를 지웠다

export const NOTHING: readonly Happening[] = []

// 일어난 일을 받는 쪽. 적을 곳이 없으면(처음 상태를 만들 때, 함수 하나를 보는 테스트) 버린다
export type Note = (happening: Happening) => void
export const unnoted: Note = () => {}
