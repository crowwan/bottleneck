// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ClusterPod } from './clusterData'
import { nodeLabelOf, podTipOf, summaryOf, type WorkloadCounts } from './clusterText'

const POD: ClusterPod = { workload: 'api', state: 'running', other: false, down: false }

function workload(name: string, counts: Partial<WorkloadCounts> = {}): WorkloadCounts {
  return { name, running: 0, starting: 0, waiting: 0, ...counts }
}

function summary(workloads: readonly WorkloadCounts[], cappedBy: 'pods' | 'nodes' | null = null): string {
  return summaryOf({ readyNodes: 3, startingNodes: 1, workloads, cappedBy })
}

describe('SPEC-010 클러스터 칸의 글자', () => {
  it('AC-29 노드 상자의 머리에 영역 글자가 번호 차례로 a·b·c 로 돌아가며 붙는다. 뜨는 중인 노드도 같다', () => {
    const labelOf = (number: number, ready: boolean) => nodeLabelOf({ number, ready }).replace(/\s/g, ' ')
    expect([1, 2, 3, 4, 5, 6, 100].map((number) => labelOf(number, true))).toEqual([
      '노드 1 · a', '노드 2 · b', '노드 3 · c', '노드 4 · a', '노드 5 · b', '노드 6 · c', '노드 100 · a',
    ])
    expect(labelOf(5, false)).toBe('뜨는 중 · b')
  })

  it('노드 상자의 머리에서 줄이 바뀔 수 있는 자리는 하나다: 넘치면 앞의 낱말만 빠지고 번호와 영역 글자가 남는다', () => {
    expect(nodeLabelOf({ number: 12, ready: true }).split(' ')).toEqual(['노드', '12\u00a0·\u00a0c'])
    expect(nodeLabelOf({ number: 5, ready: false }).split(' ')).toEqual(['뜨는\u00a0중\u00a0·', 'b'])
  })

  it('AC-28 파드의 정보는 "이름 · 상태", 빈자리는 "빈자리"다. 옅은 파드도 같다', () => {
    expect(podTipOf(POD)).toBe('api · Running')
    expect(podTipOf({ ...POD, workload: 'worker', state: 'starting', other: true })).toBe('worker · ContainerCreating')
    expect(podTipOf({ ...POD, state: 'waiting' })).toBe('api · Pending')
    expect(podTipOf(null)).toBe('빈자리')
  })

  it('AC-30 요약 문장은 클러스터의 노드, Deployment 마다의 수를 받은 차례로 읽는다. 0 인 상태는 빼고, 파드가 없으면 0 이다', () => {
    expect(summary([workload('api', { running: 5, waiting: 3 }), workload('worker', { running: 1200 }), workload('쉬는 것')])).toBe(
      'EKS 클러스터. 노드 3, 뜨는 중 1. api 파드 Running 5, Pending 3. worker 파드 Running 1,200. 쉬는 것 파드 0',
    )
  })

  it('AC-30 넷까지 읽고 더 있으면 "외 N개", 걸린 까닭은 맨 뒤다', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => workload(name, { running: 1 }))
    expect(summary(many.slice(0, 4))).toMatch(/\. d 파드 Running 1$/)
    expect(summary(many, 'nodes')).toBe(
      'EKS 클러스터. 노드 3, 뜨는 중 1. a 파드 Running 1. b 파드 Running 1. c 파드 Running 1. d 파드 Running 1. 외 2개. 노드 최대',
    )
  })
})

describe('SPEC-012 클러스터 칸의 글자', () => {
  it('요약 문장의 노드 뒤에 클러스터 전체의 채움이 붙고, 걸린 까닭 "노드보다 큰 파드"는 맨 뒤다', () => {
    const usage = { used: { cpu: 3120, memory: 6560 }, allocatable: { cpu: 4000, memory: 16_000 } }
    expect(summaryOf({ readyNodes: 3, startingNodes: 1, usage, workloads: [workload('api', { running: 5 })], cappedBy: 'oversized' })).toBe(
      'EKS 클러스터. 노드 3, 뜨는 중 1. CPU 78%, 메모리 41%. api 파드 Running 5. 노드보다 큰 파드',
    )
  })
})
