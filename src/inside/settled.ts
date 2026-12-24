// 안쪽 그림에서 처음부터 있던 것(SPEC-017 "바뀌는 순간만 움직인다"). 순수 함수.
// 들어가자마자 모두가 내려앉지 않게, 그림이 처음 본 것은 움직이지 않는다. 그 뒤에 생긴 것만 한 번 움직인다.
// 파드는 놓인 차례의 자리로 센다: 앞에서부터 pods 개는 처음부터 있던 것이고, 그 뒤는 나중에 놓인 것이다
import type { ClusterNode } from '../cluster/clusterData'

// 노드의 번호 → 처음 봤을 때 뜬 노드였는가, 처음부터 빠지지 않고 있던 파드의 수
export type Settled = ReadonlyMap<number, { readonly up: boolean; readonly pods: number }>

type Look = Pick<ClusterNode, 'number' | 'ready'> & { readonly pods: readonly unknown[] }

export function settledIn(before: Settled | null, nodes: readonly Look[]): Settled {
  return new Map(
    nodes.map(({ number, ready, pods }) => {
      if (before === null) return [number, { up: ready, pods: pods.length }]
      const { up, pods: kept } = before.get(number) ?? { up: false, pods: 0 }
      return [number, { up, pods: Math.min(kept, pods.length) }]
    }),
  )
}
