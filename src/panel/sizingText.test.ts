// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { allocatableText, fitText } from './sizingText'

describe('SPEC-012 설정 패널의 한 줄', () => {
  it.each([
    ['cpu', 4, 'm7g.large 하나에 4개 — CPU 가 먼저 찬다'],
    ['memory', 2, 'm7g.large 하나에 2개 — 메모리가 먼저 찬다'],
    ['maxPods', 29, 'm7g.large 하나에 29개 — 파드 수 상한에 먼저 닿는다'],
  ] as const)('노드 하나에 놓이는 수와 먼저 차는 것(%s)을 말한다', (first, count, text) => {
    expect(fitText({ fits: true, instance: 'm7g.large', count, first })).toBe(text)
  })

  it('하나도 들어가지 않으면 어느 요청이 줄 수 있는 양보다 큰지 말한다', () => {
    expect(fitText({ fits: false, instance: 'm7g.large', over: 'cpu', allocatable: 1930 })).toBe('m7g.large 에는 놓이지 않는다 — CPU 요청이 줄 수 있는 양(1,930m)보다 크다')
    expect(fitText({ fits: false, instance: 'c7g.large', over: 'memory', allocatable: 3422 })).toBe('c7g.large 에는 놓이지 않는다 — 메모리 요청이 줄 수 있는 양(3,422Mi)보다 크다')
  })

  it('인스턴스가 줄 수 있는 양을 한 줄로 말한다', () => {
    expect(allocatableText({ cpu: 1930, memory: 7518 }, 29)).toBe('줄 수 있는 양 CPU 1,930m · 메모리 7,518Mi · 파드 29개까지')
  })
})
