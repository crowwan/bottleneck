// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { PodState } from '../cluster/clusterData'
import { settledIn, type Settled } from './settled'

type Look = { number: number; ready: boolean; pods: { deployment: string; version: number; state: PodState }[] }

// 파드는 'api:running' 처럼 적는다. 상태를 적지 않으면 도는 중이고, 둘째 버전이면 'api@2:running' 이다
const STATES: readonly PodState[] = ['running', 'starting', 'notReady', 'terminating']
function podOf(text: string) {
  const [pod, name] = text.split(':')
  const [deployment, version = '1'] = pod.split('@')
  return { deployment, version: Number(version), state: STATES.find((state) => state === name) ?? 'running' }
}
const node = (number: number, pods: readonly string[] = [], ready = true): Look => ({ number, ready, pods: pods.map(podOf) })
const after = (...looks: ReadonlyArray<readonly Look[]>) => looks.reduce<Settled | null>(settledIn, null)
// 파드마다: 처음부터 있던 것이면 "-", 새것이면 "새"
const marksOf = (settled: Settled | null, number = 1) => settled?.get(number)?.pods.map((pod) => (pod.settled ? '-' : '새')).join('')
const idsOf = (settled: Settled | null, number = 1) => settled?.get(number)?.pods.map(({ id }) => id)

const THREE = ['api', 'api', 'api']

describe('SPEC-017 AC-13 바뀐 것만 움직인다: 처음부터 있던 것을 가린다', () => {
  it('처음 본 모습은 모두 그대로 있던 것이다. 뜨는 중이던 노드는 아직 뜬 것이 아니다', () => {
    const settled = after([node(1, THREE), node(2, [], false)])
    expect(marksOf(settled)).toBe('---')
    expect([1, 2].map((number) => settled?.get(number)?.up)).toEqual([true, false])
  })

  it('늘어난 파드만 내려앉고, 나중에 뜬 노드와 그 위의 파드는 모두 새것이다', () => {
    const settled = after([node(1, THREE), node(2, [], false)], [node(1, [...THREE, 'api:starting']), node(2, THREE), node(3, ['api'])])
    expect([1, 2, 3].map((number) => marksOf(settled, number))).toEqual(['---새', '새새새', '새'])
    expect([1, 2, 3].map((number) => settled?.get(number)?.up)).toEqual([true, false, false])
  })

  it('빠졌다가 다시 놓인 자리는 새것이다', () => {
    expect(marksOf(after([node(1, THREE)], [node(1, ['api'])], [node(1, THREE)]))).toBe('-새새')
  })

  it('사라진 노드는 잊는다. 같은 번호가 다시 뜨면 새것이다', () => {
    expect(after([node(1, THREE)], [])).toEqual(new Map())
    const again = after([node(1, THREE)], [], [node(1, THREE)])
    expect(marksOf(again)).toBe('새새새')
    expect(again?.get(1)?.up).toBe(false)
  })
})

describe('SPEC-022 상태가 바뀌고 끝난 자리에 다른 파드가 놓일 때', () => {
  it('상태만 바뀌면 같은 파드다', () => {
    const settled = after([node(1, ['api:starting', 'api'])], [node(1, ['api:notReady', 'api:terminating'])])
    expect(marksOf(settled)).toBe('--')
    expect(idsOf(settled)).toEqual([0, 1])
  })

  it('끝난 파드가 사라진 걸음에 다른 파드가 놓이면 수가 같아도 그 파드는 새것이고, 번호를 다시 쓰지 않는다', () => {
    const settled = after([node(1, ['api', 'api:terminating'])], [node(1, ['api', 'api:starting'])], [node(1, ['api', 'api:terminating'])], [node(1, ['api', 'worker:starting'])])
    expect(marksOf(settled)).toBe('-새')
    expect(idsOf(settled)).toEqual([0, 3])
  })

  it('가운데의 파드가 끝나 사라져도 뒤의 것은 그대로 있던 것이다', () => {
    const settled = after([node(1, ['api', 'api:terminating', 'worker'])], [node(1, ['api', 'worker'])])
    expect(marksOf(settled)).toBe('--')
    expect(idsOf(settled)).toEqual([0, 2])
  })
})

describe('SPEC-024 배포 중에 옛 파드가 있던 자리에 새 버전의 파드가 놓일 때', () => {
  it('상태가 이어질 수 있어도 버전이 다르면 다른 파드다: 새 상자가 내려앉고 번호가 새것이다', () => {
    const settled = after([node(1, ['api', 'api'])], [node(1, ['api', 'api@2'])])
    expect(marksOf(settled)).toBe('-새')
    expect(idsOf(settled)).toEqual([0, 2])
  })

  it('두 버전이 섞여 있어도 저마다의 앞 모습과 이어진다', () => {
    const settled = after([node(1, ['api', 'api', 'api@2:starting'])], [node(1, ['api:terminating', 'api@2:notReady', 'api@2:starting'])])
    expect(marksOf(settled)).toBe('--새')
    expect(idsOf(settled)).toEqual([0, 2, 3])
  })
})
