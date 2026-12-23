// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { INSTANCE_TYPES } from './architecture'
import { INSTANCES } from './instances'

describe('SPEC-012 노드의 크기 — 인스턴스 표', () => {
  // 스펙 "인스턴스 종류" 표 그대로: [vCPU, 메모리 GiB, 줄 수 있는 CPU, 줄 수 있는 메모리, 파드 수 상한]
  const SPEC_TABLE = {
    't4g.medium': [2, 4, 1930, 3554, 17],
    'c7g.large': [2, 4, 1930, 3422, 29],
    'm7g.large': [2, 8, 1930, 7518, 29],
    'r7g.large': [2, 16, 1930, 15710, 29],
    'm7g.xlarge': [4, 16, 3920, 15391, 58],
    'm7g.2xlarge': [8, 32, 7910, 31775, 58],
  }

  it('AC-1 인스턴스 종류가 여섯이고 줄 수 있는 CPU·메모리와 파드 수 상한이 스펙의 표와 같다', () => {
    expect(INSTANCE_TYPES).toEqual(Object.keys(SPEC_TABLE))
    const table = INSTANCE_TYPES.map((type) => {
      const { vcpu, memory, allocatable, maxPods } = INSTANCES[type]
      return [type, [vcpu, memory, allocatable.cpu, allocatable.memory, maxPods]]
    })
    expect(Object.fromEntries(table)).toEqual(SPEC_TABLE)
  })

  // 네트워크 인터페이스 수와 인터페이스당 IPv4 수(docs/ideas/node-sizing.md 1절)
  it.each([
    ['t4g.medium', 3, 6],
    ['c7g.large', 3, 10],
    ['m7g.large', 3, 10],
    ['r7g.large', 3, 10],
    ['m7g.xlarge', 4, 15],
    ['m7g.2xlarge', 4, 15],
  ] as const)('AC-1 %s 의 값은 출처의 식을 다시 푼 것과 같다', (type, interfaces, addresses) => {
    const { vcpu, memory, allocatable, maxPods } = INSTANCES[type]
    expect(maxPods).toBe(interfaces * (addresses - 1) + 2)
    // 코어마다 떼어 두는 양(m): 첫째 60, 둘째 10, 셋째·넷째 5, 그 뒤 2.5
    const reserved = Array.from({ length: vcpu }, (_, core) => (core === 0 ? 60 : core === 1 ? 10 : core < 4 ? 5 : 2.5)).reduce((total, amount) => total + amount, 0)
    expect(allocatable.cpu).toBe(vcpu * 1000 - reserved)
    expect(allocatable.memory).toBe(memory * 1024 - (255 + 11 * maxPods) - 100)
  })

  it('AC-1 값마다 출처의 주소와 확인한 날짜가 있다', () => {
    for (const { sources, ...values } of Object.values(INSTANCES)) {
      expect(Object.keys(sources).sort()).toEqual(Object.keys(values).sort())
      for (const list of Object.values(sources)) {
        expect(list.length).toBeGreaterThan(0)
        for (const { url, checkedOn } of list) {
          expect(url).toMatch(/^https:\/\//)
          expect(checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        }
      }
    }
  })
})
