// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { settledIn, type Settled } from './settled'

type Seen = { number: number; ready: boolean; pods: number }
const nodesOf = (seen: readonly Seen[]) => seen.map(({ number, ready, pods }) => ({ number, ready, pods: Array.from({ length: pods }) }))
const after = (...looks: ReadonlyArray<readonly Seen[]>) => looks.reduce<Settled | null>((before, look) => settledIn(before, nodesOf(look)), null)

const ONE: Seen = { number: 1, ready: true, pods: 3 }

describe('SPEC-017 AC-13 바뀐 것만 움직인다: 처음부터 있던 것을 가린다', () => {
  it('처음 본 모습은 모두 그대로 있던 것이다. 뜨는 중이던 노드는 아직 뜬 것이 아니다', () => {
    expect(after([ONE, { number: 2, ready: false, pods: 0 }])).toEqual(new Map([[1, { up: true, pods: 3 }], [2, { up: false, pods: 0 }]]))
  })

  it('늘어난 파드는 그 수를 넘는 자리라 내려앉고, 나중에 뜬 노드와 그 위의 파드는 모두 새것이다', () => {
    const settled = after([ONE, { number: 2, ready: false, pods: 0 }], [{ ...ONE, pods: 4 }, { number: 2, ready: true, pods: 4 }, { number: 3, ready: true, pods: 1 }])
    expect(settled).toEqual(new Map([[1, { up: true, pods: 3 }], [2, { up: false, pods: 0 }], [3, { up: false, pods: 0 }]]))
  })

  it('빠졌다가 다시 놓인 자리는 새것이다', () => {
    expect(after([ONE], [{ ...ONE, pods: 1 }], [{ ...ONE, pods: 3 }])?.get(1)).toEqual({ up: true, pods: 1 })
  })

  it('사라진 노드는 잊는다. 같은 번호가 다시 뜨면 새것이다', () => {
    expect(after([ONE], [])).toEqual(new Map())
    expect(after([ONE], [], [ONE])?.get(1)).toEqual({ up: false, pods: 0 })
  })
})
