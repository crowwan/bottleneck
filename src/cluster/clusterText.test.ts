// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { CappedBy, ClusterPod, WorkloadCounts } from './clusterData'
import { nodeLabelOf, placedPodsText, podCountsText, podsPerDeployment, podTipOf, podWordOf, summaryOf, usageTexts, zoneOf } from './clusterText'
import { ALL_STATES, PLAIN_STATES } from './podStates'

const POD: ClusterPod = { deployment: 'api', workload: 'api', state: 'running', version: 1, fresh: false, other: false, down: false, requests: { cpu: 450, memory: 1024 } }
const USAGE = { used: { cpu: 3120, memory: 6560 }, allocatable: { cpu: 4000, memory: 16_000 } }

function workload(name: string, counts: Partial<WorkloadCounts> = {}): WorkloadCounts {
  return { name, running: 0, starting: 0, notReady: 0, waiting: 0, terminating: 0, ...counts }
}

function summary(workloads: readonly WorkloadCounts[], cappedBy: CappedBy | null = null): string {
  return summaryOf({ readyNodes: 3, startingNodes: 1, usage: USAGE, workloads, cappedBy })
}

describe('SPEC-010 클러스터 칸의 글자', () => {
  it('AC-29 SPEC-012 AC-19 노드는 번호 차례로 영역 a·b·c 에 돌아가며 놓이고, 상자의 머리에는 번호나 "뜨는 중"만 있다', () => {
    expect([1, 2, 3, 4, 5, 6, 100].map(zoneOf)).toEqual(['a', 'b', 'c', 'a', 'b', 'c', 'a'])
    expect(nodeLabelOf({ number: 12, ready: true })).toBe('노드 12')
    expect(nodeLabelOf({ number: 5, ready: false })).toBe('뜨는\u00a0중')
  })

  it('AC-28 SPEC-012 AC-21 파드의 정보는 "이름 · 상태 · 요청량"이다. 옅은 파드도 같다', () => {
    expect(podTipOf(POD, PLAIN_STATES)).toBe('api · Running · 450m · 1,024Mi')
    expect(podTipOf({ ...POD, workload: 'worker', state: 'starting', other: true }, PLAIN_STATES)).toBe('worker · ContainerCreating · 450m · 1,024Mi')
    expect(podTipOf({ ...POD, state: 'waiting' }, PLAIN_STATES)).toBe('api · Pending · 450m · 1,024Mi')
  })

  it('AC-30 요약 문장은 클러스터의 노드, Deployment 마다의 수를 받은 차례로 읽는다. 0 인 상태는 빼고, 파드가 없으면 0 이다', () => {
    expect(summary([workload('api', { running: 5, waiting: 3 }), workload('worker', { running: 1200 }), workload('쉬는 것')])).toBe(
      'EKS 클러스터. 노드 3, 뜨는 중 1. CPU 78%, 메모리 41%. api 파드 Running 5, Pending 3. worker 파드 Running 1,200. 쉬는 것 파드 0',
    )
  })

  it('AC-30 넷까지 읽고 더 있으면 "외 N개", 걸린 까닭은 맨 뒤다', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => workload(name, { running: 1 }))
    expect(summary(many.slice(0, 4))).toMatch(/\. d 파드 Running 1$/)
    expect(summary(many, 'nodes')).toBe(
      'EKS 클러스터. 노드 3, 뜨는 중 1. CPU 78%, 메모리 41%. a 파드 Running 1. b 파드 Running 1. c 파드 Running 1. d 파드 Running 1. 외 2개. 노드 최대',
    )
  })
})

describe('SPEC-012 클러스터 칸의 글자', () => {
  it('AC-20 AC-22 요약 문장의 노드 뒤에 클러스터 전체의 채움이 붙고, 걸린 까닭 "노드보다 큰 파드"는 맨 뒤다', () => {
    expect(summary([workload('api', { running: 5 })], 'oversized')).toBe(
      'EKS 클러스터. 노드 3, 뜨는 중 1. CPU 78%, 메모리 41%. api 파드 Running 5. 노드보다 큰 파드',
    )
  })

  it('AC-20 뜬 노드가 없으면 채움은 0% 다', () => {
    const none = { cpu: 0, memory: 0 }
    expect(usageTexts({ used: none, allocatable: none })).toEqual(['CPU 0%', '메모리 0%'])
  })
})

describe('SPEC-022 파드의 한살이의 글자', () => {
  it('AC-12 준비 확인이 있는 문서에서만 도는 파드가 "Running 1/1"이고, 없으면 "Running"이다', () => {
    expect(ALL_STATES.map((state) => podWordOf(state, ALL_STATES).word)).toEqual(['Pending', 'ContainerCreating', 'Running 0/1', 'Running 1/1', 'Terminating'])
    expect(PLAIN_STATES.map((state) => podWordOf(state, PLAIN_STATES).word)).toEqual(['Running', 'ContainerCreating', 'Pending'])
    expect(podTipOf(POD, ALL_STATES)).toBe('api · Running 1/1 · 450m · 1,024Mi')
    expect(podTipOf({ ...POD, state: 'notReady' }, ALL_STATES)).toBe('api · Running 0/1 · 450m · 1,024Mi')
    expect(podTipOf({ ...POD, state: 'terminating' }, ALL_STATES)).toBe('api · Terminating · 450m · 1,024Mi')
  })

  it('AC-13 수는 Ready · ContainerCreating · 준비 전 · Pending · Terminating 차례이고 0 인 것은 뺀다', () => {
    const counts = { running: 4, starting: 1, notReady: 2, waiting: 3, terminating: 5 }
    expect(podCountsText(counts, ALL_STATES)).toBe('Ready 4, ContainerCreating 1, 준비 전 2, Pending 3, Terminating 5')
    expect(podCountsText({ ...counts, starting: 0, notReady: 0, waiting: 0 }, ALL_STATES)).toBe('Ready 4, Terminating 5')
    expect(podCountsText({ running: 4, starting: 0, notReady: 0, waiting: 1, terminating: 0 }, PLAIN_STATES)).toBe('Running 4, Pending 1')
  })

  it('노드의 카드에서 Terminating 은 파드의 수에 들지 않고 따로 적힌다', () => {
    const placed = podsPerDeployment([POD, { ...POD, state: 'notReady' }, { ...POD, state: 'terminating' }, { ...POD, deployment: 'worker', workload: 'worker' }])
    expect(placed.map((counts) => `${counts.name} ${placedPodsText(counts)}`)).toEqual(['api 파드 2 · Terminating 1', 'worker 파드 1'])
  })
})
