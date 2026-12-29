// 안쪽 그림에서 처음부터 있던 것(SPEC-017 "바뀌는 순간만 움직인다"). 순수 함수.
// 들어가자마자 모두가 내려앉지 않게, 그림이 처음 본 것은 움직이지 않는다. 그 뒤에 생긴 것만 한 번 움직인다.
// 계산의 결과에는 파드의 이름이 없어 앞의 모습과 맞춰 본다: 파드는 놓인 차례로 늘어서고 상태는 한쪽으로만 가므로(뜨는 중 → 준비 전 → 도는 중 → 끝나는 중),
// 앞에서부터 이어질 수 있는 것끼리 짝지으면 남는 것이 새 파드다. 끝난 파드의 자리에 같은 걸음에 다른 파드가 놓여도 알아본다(SPEC-022).
// 버전이 다르면 다른 파드다(SPEC-024)
import type { ClusterNode, ClusterPod, PodState } from '../cluster/clusterData'

// 파드 하나. id 는 노드 안에서 다시 쓰지 않는 번호라 그림의 key 가 된다: 새 파드는 새 상자이고, 앞의 파드가 사라져도 남은 상자는 그대로다
type PodLook = Pick<ClusterPod, 'deployment' | 'version' | 'state'>
export type PodMark = PodLook & { readonly id: number; readonly settled: boolean }

// 노드의 번호 → 처음 봤을 때 뜬 노드였는가, 놓인 파드마다의 표시, 다음 파드의 id
export type Settled = ReadonlyMap<number, { readonly up: boolean; readonly pods: readonly PodMark[]; readonly nextId: number }>

type Look = Pick<ClusterNode, 'number' | 'ready'> & { readonly pods: readonly PodLook[] }

export function settledIn(before: Settled | null, nodes: readonly Look[]): Settled {
  return new Map(
    nodes.map(({ number, ready, pods }) => {
      const seen = before?.get(number) ?? { up: before === null && ready, pods: [], nextId: 0 }
      return [number, { up: seen.up, ...marksOf(seen.pods, seen.nextId, pods, before === null) }]
    }),
  )
}

function marksOf(before: readonly PodMark[], firstId: number, pods: Look['pods'], settled: boolean): { pods: PodMark[]; nextId: number } {
  let [from, nextId] = [0, firstId]
  const marks = pods.map(({ deployment, version, state }): PodMark => {
    const found = before.findIndex((mark, index) => index >= from && continues(mark, { deployment, version, state }))
    if (found < 0) return { deployment, version, state, id: nextId++, settled }
    from = found + 1
    return { ...before[found], state }
  })
  return { pods: marks, nextId }
}

const LIFE: readonly PodState[] = ['starting', 'notReady', 'running', 'terminating']

function continues(before: PodLook, { deployment, version, state }: PodLook): boolean {
  return before.deployment === deployment && before.version === version && LIFE.indexOf(before.state) <= LIFE.indexOf(state)
}
