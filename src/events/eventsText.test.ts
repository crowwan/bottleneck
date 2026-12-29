// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getLanguage, setLanguage } from '../language/language'
import { FIRST_VERSION } from '../sim/cluster'
import type { Happening } from '../sim/happenings'
import { eventTimeText, explain, humanDuration } from './eventsText'

const PODS = { deployment: 'api', version: FIRST_VERSION, pods: [{ first: 1, count: 1 }] } as const
const NONE = { cpu: 0, memory: 0, pods: 0 }
const failed = (upNodes: number, shortage: Partial<typeof NONE>, tooLarge = false): Happening => ({ type: 'notPlaced', ...PODS, upNodes, shortage: { ...NONE, ...shortage }, tooLarge })
const called = (method: 'karpenter' | 'clusterAutoscaler'): Happening => ({ type: 'nodeCalled', ...PODS, node: 4, method, from: 3, to: 4, max: 10 })

// 일 하나, 한국어 풀이, 영어 풀이
const TEXTS: ReadonlyArray<readonly [Happening, string, string]> = [
  [{ type: 'rescaled', deployment: 'api', method: 'utilization', from: 4, to: 8 }, 'HPA 가 replicas 를 8 로 올렸다: CPU 사용률이 기준을 넘었다', 'The HPA raised replicas to 8: CPU utilization is above target'],
  [{ type: 'rescaled', deployment: 'api', method: 'queue', from: 1, to: 3 }, 'HPA 가 replicas 를 3 으로 올렸다: 큐에 쌓인 것이 파드가 맡을 양을 넘었다', 'The HPA raised replicas to 3: the queue backlog is above the target per pod'],
  [{ type: 'rescaled', deployment: 'api', method: 'utilization', from: 8, to: 5 }, 'HPA 가 replicas 를 5 로 내렸다: 모든 지표가 기준 아래다', 'The HPA lowered replicas to 5: all metrics are below target'],
  [{ type: 'rescaled', deployment: 'api', method: 'queue', from: 0, to: 1 }, 'KEDA 가 쉬던 Deployment 를 깨웠다(0 → 1)', 'KEDA woke the idle Deployment (0 → 1)'],
  [{ type: 'rescaled', deployment: 'api', method: 'queue', from: 8, to: 0 }, 'KEDA 가 Deployment 를 재웠다(8 → 0)', 'KEDA scaled the Deployment to zero (8 → 0)'],
  [{ type: 'replicasChanged', deployment: 'api', version: FIRST_VERSION, from: 4, to: 8 }, 'Deployment 가 파드를 4 에서 8 로 늘렸다', 'The Deployment scaled its pods up from 4 to 8'],
  [{ type: 'replicasChanged', deployment: 'api', version: FIRST_VERSION, from: 8, to: 6 }, 'Deployment 가 파드를 8 에서 6 으로 줄였다', 'The Deployment scaled its pods down from 8 to 6'],
  [{ type: 'replicasChanged', deployment: 'api', version: 2, rollout: 'new', from: 0, to: 2 }, '배포: 새 버전의 파드를 0 에서 2 로 늘렸다', 'Rollout: scaled the new version up from 0 to 2'],
  [{ type: 'replicasChanged', deployment: 'api', version: 2, rollout: 'new', from: 8, to: 6 }, '배포: 새 버전의 파드를 8 에서 6 으로 줄였다', 'Rollout: scaled the new version down from 8 to 6'],
  [{ type: 'replicasChanged', deployment: 'api', version: FIRST_VERSION, rollout: 'old', from: 8, to: 6 }, '배포: 옛 버전의 파드를 8 에서 6 으로 줄였다', 'Rollout: scaled the old version down from 8 to 6'],
  [{ type: 'placed', ...PODS, node: 1 }, '스케줄러가 파드를 노드 1 에 놓았다', 'The scheduler placed the pod on Node 1'],
  [failed(3, { cpu: 3 }), '놓을 노드가 없다: 뜬 노드 3대 모두 CPU 가 모자란다. 내보낼 파드도 없다', 'No node for this pod: all 3 ready nodes are short of CPU. There is no pod to evict either'],
  [failed(1, { memory: 1 }), '놓을 노드가 없다: 뜬 노드 1대에 메모리가 모자란다. 내보낼 파드도 없다', 'No node for this pod: the only ready node is short of memory. There is no pod to evict either'],
  [failed(3, { cpu: 2, pods: 1 }), '놓을 노드가 없다: 뜬 노드 3대 가운데 CPU 가 모자란 것 2대, 파드 수가 상한에 닿은 것 1대. 내보낼 파드도 없다', 'No node for this pod: of 3 ready nodes, 2 short of CPU, 1 at max pods per node. There is no pod to evict either'],
  [failed(2, { cpu: 2 }, true), '놓을 노드가 없다: 뜬 노드 2대 모두 CPU 가 모자란다. 빈 노드에도 들어가지 않는 크기다', 'No node for this pod: both ready nodes are short of CPU. The pod does not fit even on an empty node'],
  [failed(0, {}), '놓을 노드가 없다: 뜬 노드가 하나도 없다', 'No node for this pod: no node is ready'],
  [{ type: 'started', ...PODS }, '컨테이너가 떴다. 준비 확인을 지나면 요청을 받는다', 'The container started. It receives requests once it passes the readiness probe'],
  [{ type: 'killed', ...PODS }, '컨테이너를 끝낸다. 사라질 때까지 Terminating 이다', 'The container is being stopped. The pod stays Terminating until it is gone'],
  [called('karpenter'), 'Karpenter 가 이 파드를 놓을 새 노드를 불렀다', 'Karpenter requested a new node for this pod'],
  [called('clusterAutoscaler'), 'Cluster Autoscaler 가 이 파드 때문에 노드를 3 에서 4 로 늘린다', 'Cluster Autoscaler is scaling the nodes from 3 to 4 for this pod'],
  [{ type: 'nodeCapped', ...PODS, method: 'clusterAutoscaler' }, '노드가 최대라 Cluster Autoscaler 가 더 부르지 못했다', 'Cluster Autoscaler could not add a node: the cluster is at max nodes'],
  [{ type: 'nodeLaunched', node: 2, method: 'karpenter' }, 'Karpenter 가 인스턴스를 띄웠다. 노드로 뜨기까지는 더 걸린다', 'Karpenter launched the instance. It still has to start up as a node'],
  [{ type: 'nodeReady', node: 2 }, '노드 2 가 떠서 파드를 받을 수 있다', 'Node 2 is ready and can take pods'],
  [{ type: 'nodeReady', node: 10 }, '노드 10 이 떠서 파드를 받을 수 있다', 'Node 10 is ready and can take pods'],
  [{ type: 'nodeRemoved', node: 2, method: 'karpenter' }, 'Karpenter 가 빈 노드 2 를 지운다', 'Karpenter is removing the empty Node 2'],
  [{ type: 'nodeRemoved', node: 3, method: 'clusterAutoscaler' }, 'Cluster Autoscaler 가 빈 노드 3 을 지우려고 표시했다', 'Cluster Autoscaler marked the empty Node 3 for removal'],
]

describe('SPEC-023 Events — 풀이와 시각', () => {
  it('AC-14 AC-21 줄마다의 풀이에 그 일의 값이 들어가고, 지금 언어로 적힌다', () => {
    expect(getLanguage()).toBe('ko')
    expect(TEXTS.map(([happening]) => explain(happening))).toEqual(TEXTS.map(([, korean]) => korean))
    setLanguage('en')
    expect(TEXTS.map(([happening]) => explain(happening))).toEqual(TEXTS.map(([, , english]) => english))
  })

  it('AC-13 시각은 화면의 분:초이고, 되풀이한 줄은 마지막 시각과 횟수와 처음부터의 시간이다', () => {
    expect(eventTimeText({ first: 75, last: 75, count: 1 })).toBe('1:15')
    expect(eventTimeText({ first: 60, last: 135, count: 3 })).toBe('2:15 (x3 over 75s)')
    expect(eventTimeText({ first: 90, last: 215, count: 13 })).toBe('3:35 (x13 over 2m5s)')
    // 걸음의 시각은 0.05 를 더한 것이라 끝자리가 흔들린다
    expect(eventTimeText({ first: 0.1 + 0.2, last: 75 - 1e-12, count: 2 })).toBe('1:15 (x2 over 74s)')
  })

  it('AC-13 시간의 표기는 kubectl 과 같다', () => {
    const TIMES = [[0, '0s'], [0.95, '0s'], [59, '59s'], [60, '60s'], [119.9, '119s'], [120, '2m'], [125, '2m5s'], [599, '9m59s'], [600, '10m'], [659, '10m'], [3600, '60m'], [10_799, '179m'], [10_800, '3h'], [11_100, '3h5m'], [28_799, '7h59m'], [28_800, '8h'], [36_000, '10h']] as const
    expect(TIMES.map(([seconds]) => humanDuration(seconds))).toEqual(TIMES.map(([, text]) => text))
  })
})
