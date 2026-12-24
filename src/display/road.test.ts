// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { roadOf } from './road'

describe('SPEC-015 길의 굵기', () => {
  it.each([
    [100, 5],
    [500, 8.7],
    [1000, 11.5],
    [2000, 15.4],
    [10_000, 16],
  ])('AC-1 초당 %d 이 흐르는 길의 굵기는 %d px 이다', (flow, width) => {
    expect(roadOf({ mode: 'call', flow })).toEqual({ width })
  })

  it('AC-1 흐르지 않는 연결은 길이 없다(가는 선)', () => {
    expect(roadOf({ mode: 'call', flow: 0 })).toEqual({ width: null })
    expect(roadOf(undefined)).toEqual({ width: null })
  })

  it('굵기는 방식과 상관없이 같은 자다: 넣기 · 꺼내기도 양이 같으면 호출과 같다', () => {
    for (const mode of ['enqueue', 'dequeue'] as const) expect(roadOf({ mode, flow: 500 })).toEqual(roadOf({ mode: 'call', flow: 500 }))
  })
})
