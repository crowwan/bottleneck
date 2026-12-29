// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Architecture } from '../sim/architecture'
import type { ClusterResult, PodPhase } from '../sim/cluster'
import { exampleById } from '../sim/examples'
import { ALL_STATES, PLAIN_STATES, podStatesOf } from './podStates'

// 예시의 Deployment 가 모두 이 값인 문서
function withLifecycle(readyTime: number, terminationTime: number): Architecture {
  const { architecture } = exampleById('sharedNodes')
  return {
    ...architecture,
    elements: architecture.elements.map((element) =>
      element.kind === 'compute' && element.settings.autoscale !== null ? { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, readyTime, terminationTime } } } : element,
    ),
  }
}

function clusterWith(...phases: PodPhase[]): ClusterResult {
  const pods = phases.map((phase) => ({ deployment: 'api', version: 1, phase }))
  return { instanceType: 'm7g.large', nodes: [{ number: 1, up: true, upAt: 0, used: { cpu: 0, memory: 0 }, pods }], pending: [] }
}

describe('SPEC-022 AC-12 이 문서에 있을 수 있는 파드의 상태', () => {
  it('준비까지와 끝나는 시간이 모두 0초면 앞 버전의 셋, 있는 것만큼 는다', () => {
    const states = (readyTime: number, terminationTime: number) => podStatesOf(withLifecycle(readyTime, terminationTime), clusterWith('running'))
    expect(states(0, 0)).toEqual(['running', 'starting', 'waiting'])
    expect(states(10, 0)).toEqual(['waiting', 'starting', 'notReady', 'running'])
    expect(states(0, 5)).toEqual(['waiting', 'starting', 'running', 'terminating'])
    expect(states(10, 5)).toEqual(['waiting', 'starting', 'notReady', 'running', 'terminating'])
  })

  it('Deployment 하나만 값이 있어도 는다', () => {
    const plain = withLifecycle(0, 0)
    const [first] = plain.elements.filter(({ kind }) => kind === 'compute')
    const elements = plain.elements.map((element) => (element.id === first.id ? (withLifecycle(10, 5).elements.find(({ id }) => id === first.id) ?? element) : element))
    expect(podStatesOf({ ...plain, elements }, clusterWith())).toBe(ALL_STATES)
  })

  it('도는 중에 0초로 바꿔도 준비 전이거나 끝나는 중인 파드가 남은 동안은 그 말이 있고, 사라지면 없다', () => {
    const plain = withLifecycle(0, 0)
    expect(podStatesOf(plain, clusterWith('running', 'notReady', 'terminating'))).toBe(ALL_STATES)
    expect(podStatesOf(plain, clusterWith('running', 'terminating'))).toEqual(['waiting', 'starting', 'running', 'terminating'])
    expect(podStatesOf(plain, clusterWith('running'))).toBe(PLAIN_STATES)
  })
})
