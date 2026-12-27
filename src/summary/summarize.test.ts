// @vitest-environment node
// 위 줄의 요약: 계산 결과 → 응답 시간·오류율·먼저 무너진 곳의 글자 (SPEC-002 "위 줄")
import { describe, expect, it } from 'vitest'
import type { Architecture } from '../sim/architecture'
import { seoulOnly } from '../sim/products'
import { createState, readResult } from '../sim/step'
import { compute, connect, db, ONE_SECOND, run, source } from '../sim/testing'
import { baselineAt, regionOutage } from '../test/architectures'
import { summaryOf, type SummarySource } from './summarize'

// 결과의 발생원 값만 손으로 넣는다(가중 평균을 계산 없이 확인): [id, 보내는 양, 응답 시간, 오류율]
function resultOf(entries: ReadonlyArray<readonly [string, number, number, number]>, firstDown: string | null = null, outages: readonly string[] = []): SummarySource {
  return {
    elements: new Map(entries.map(([id, outgoing]) => [id, { outgoing }] as const)),
    sources: new Map(entries.map(([id, , responseTime, errorRate]) => [id, { responseTime, errorRate }] as const)),
    firstDown,
    outages: new Set(outages),
  }
}

// 두 발생원이 모두 서버로 이어진 아키텍처
function twoSources(first: number, second: number): Architecture {
  return {
    duration: 300,
    regions: seoulOnly(),
    elements: [source('가', first), source('나', second), compute('서버')],
    connections: [connect('가', '서버'), connect('나', '서버')],
  }
}

describe('SPEC-002 흐름 보기 — 위 줄의 요약', () => {
  it('AC-13 기준 예시 초당 500 에서 응답 시간 68ms, 오류율 0%, 먼저 무너진 곳 없음', () => {
    const architecture = baselineAt(500)

    expect(summaryOf(architecture, readResult(run(architecture, ONE_SECOND)))).toEqual({
      responseTime: '68ms',
      errorRate: '0%',
      firstDown: null,
      outage: null,
    })
  })

  it('SPEC-005 처음 결과(시각 0, 아직 걷지 않음)에서도 응답 시간이 "—" 가 아니다', () => {
    const architecture = baselineAt(500)

    expect(summaryOf(architecture, readResult(createState(architecture))).responseTime).toBe('68ms')
  })

  it('AC-13 기준 예시 초당 1,500 · 60초에서 응답 시간 3.0초, 오류율 11%, 먼저 무너진 곳은 DB 의 이름', () => {
    const architecture = baselineAt(1500)

    expect(summaryOf(architecture, readResult(run(architecture, 60 * ONE_SECOND)))).toEqual({
      responseTime: '3.0초',
      errorRate: '11%',
      firstDown: 'DB',
      outage: null,
    })
  })

  it('발생원이 여럿이면 응답 시간과 오류율은 보내는 양으로 무게를 둔 평균이다', () => {
    // (100 × 0.1 + 300 × 0.5) ÷ 400 = 0.4초, (100 × 0 + 300 × 0.2) ÷ 400 = 15%
    const result = resultOf([['가', 100, 0.1, 0], ['나', 300, 0.5, 0.2]])

    expect(summaryOf(twoSources(100, 300), result)).toEqual({ responseTime: '400ms', errorRate: '15%', firstDown: null, outage: null })
  })

  it('SPEC-005 무게는 꼭대기(설정값)가 아니라 그 시각에 보내는 양이다', () => {
    // 꼭대기는 둘 다 400 이지만 가 는 바닥(100), 나 는 꼭대기(400)를 보내는 순간: (100 × 0.1 + 400 × 0.6) ÷ 500 = 0.5초
    const result = resultOf([['가', 100, 0.1, 0], ['나', 400, 0.6, 0.5]])

    expect(summaryOf(twoSources(400, 400), result)).toEqual({ responseTime: '500ms', errorRate: '40%', firstDown: null, outage: null })
  })

  it('보내는 양이 모두 0 이면 응답 시간과 오류율은 "—" 다(무게를 둘 요청이 없다)', () => {
    const result = resultOf([['가', 0, 0.1, 0], ['나', 0, 0.5, 0.2]])

    expect(summaryOf(twoSources(0, 0), result)).toEqual({ responseTime: '—', errorRate: '—', firstDown: null, outage: null })
  })

  it('SPEC-003 이어지지 않은(나가는 연결이 없는) 발생원은 응답 시간·오류율 평균에 들지 않는다', () => {
    // 나 는 어디에도 이어지지 않아 응답 시간 0 이다. 들어가면 (100 × 0.1 + 300 × 0) ÷ 400 = 25ms 가 된다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(),
      elements: [source('가', 100), source('나', 300), compute('서버')],
      connections: [connect('가', '서버')],
    }
    const result = resultOf([['가', 100, 0.1, 0.2], ['나', 300, 0, 0]])

    expect(summaryOf(architecture, result)).toEqual({ responseTime: '100ms', errorRate: '20%', firstDown: null, outage: null })
  })

  it('SPEC-003 이어진 발생원이 하나도 없으면 응답 시간과 오류율은 "—" 다', () => {
    const architecture: Architecture = { duration: 300, regions: seoulOnly(), elements: [source('가', 100), compute('서버')], connections: [] }
    const result = resultOf([['가', 100, 0, 0]])

    expect(summaryOf(architecture, result)).toEqual({ responseTime: '—', errorRate: '—', firstDown: null, outage: null })
  })

  it('SPEC-003 기준 예시에 이어지지 않은 발생원을 놓아도 위 줄의 응답 시간은 그대로 68ms 다', () => {
    const baseline = baselineAt(500)
    const architecture: Architecture = { ...baseline, elements: [...baseline.elements, source('새 발생원', 500)] }

    expect(summaryOf(architecture, readResult(run(architecture, ONE_SECOND))).responseTime).toBe('68ms')
  })

  it('먼저 무너진 곳은 요소 id 가 아니라 이름으로 보인다', () => {
    const result = resultOf([['가', 100, 0.1, 0]], '저장소')
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(),
      elements: [source('가', 100), { ...db('저장소'), name: '주문 DB' }],
      connections: [],
    }

    expect(summaryOf(architecture, result).firstDown).toBe('주문 DB')
  })
})

describe('SPEC-020 보기 — 장애 중의 요약', () => {
  const architecture = regionOutage()
  const [seoul, virginia] = architecture.regions.map(({ id }) => id)

  it('장애 중인 리전의 이름을 문서의 차례로 준다. 둘이면 " · "로 잇고, 없으면 null 이다', () => {
    expect(summaryOf(architecture, resultOf([], null, [seoul])).outage).toBe('서울')
    expect(summaryOf(architecture, resultOf([], null, [virginia, seoul])).outage).toBe('서울 · 버지니아')
    expect(summaryOf(architecture, resultOf([])).outage).toBeNull()
  })

  it('AC-3 무너진 요소가 있으면 먼저 무너진 곳이고, 장애는 거기에 들지 않는다', () => {
    expect(summaryOf(architecture, resultOf([], 'virginia-db', [seoul]))).toMatchObject({ firstDown: 'DB', outage: null })
  })
})
