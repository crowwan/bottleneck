// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { InstanceType, PodRequests } from '../sim/architecture'
import { allocatableText, fitText } from './sizingText'

describe('SPEC-012 설정 패널의 한 줄', () => {
  it.each<[InstanceType, PodRequests, string]>([
    ['m7g.large', { cpu: 450, memory: 1024 }, 'm7g.large 하나에 4개 — CPU 가 먼저 찬다'],
    ['m7g.large', { cpu: 250, memory: 3072 }, 'm7g.large 하나에 2개 — 메모리가 먼저 찬다'],
    ['m7g.large', { cpu: 10, memory: 16 }, 'm7g.large 하나에 29개 — 파드 수 상한에 먼저 닿는다'],
    ['r7g.large', { cpu: 250, memory: 3072 }, 'r7g.large 하나에 5개 — 메모리가 먼저 찬다'],
    ['m7g.large', { cpu: 1930, memory: 7518 }, 'm7g.large 하나에 1개 — CPU 가 먼저 찬다'], // 줄 수 있는 양과 꼭 같으면 하나, 같이 차면 앞의 것
  ])('AC-13 %s 에 %o 이면 "%s"', (instanceType, requests, text) => {
    expect(fitText(instanceType, requests)).toBe(text)
  })

  it.each<[InstanceType, PodRequests, string]>([
    ['m7g.large', { cpu: 1931, memory: 1024 }, 'm7g.large 에는 놓이지 않는다 — CPU 요청이 줄 수 있는 양(1,930m)보다 크다'],
    ['c7g.large', { cpu: 450, memory: 3423 }, 'c7g.large 에는 놓이지 않는다 — 메모리 요청이 줄 수 있는 양(3,422Mi)보다 크다'],
    ['m7g.large', { cpu: 8000, memory: 32_768 }, 'm7g.large 에는 놓이지 않는다 — CPU 요청이 줄 수 있는 양(1,930m)보다 크다'], // 둘 다 크면 앞의 것
  ])('AC-14 %s 에 %o 이면 "%s"', (instanceType, requests, text) => {
    expect(fitText(instanceType, requests)).toBe(text)
  })

  it('AC-15 인스턴스가 줄 수 있는 양을 한 줄로 말한다', () => {
    expect(allocatableText('m7g.large')).toBe('줄 수 있는 양 CPU 1,930m · 메모리 7,518Mi · 파드 29개까지')
    expect(allocatableText('m7g.2xlarge')).toBe('줄 수 있는 양 CPU 7,910m · 메모리 31,775Mi · 파드 58개까지')
  })
})
