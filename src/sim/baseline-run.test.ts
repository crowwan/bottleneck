// @vitest-environment node
// 기준 예시로 전체 확인 (SPEC-001 AC-30~34)
// BASELINE_ARCHITECTURE 의 발생원 초당 요청 수만 바꿔 정해진 걸음 수만큼 돌리고, 스펙의 숫자를 확인한다
// 같은 실행을 여러 테스트가 나눠 쓰도록 beforeAll 에서 한 번씩만 돌린다
import { beforeAll, describe, expect, it } from 'vitest'
import type { Architecture } from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'
import { readResult, step, type QueueResult, type SimResult, type SimState } from './step'
import type { Status } from './status'
import { elementOf, ONE_SECOND, run } from './testing'

const ELEMENT_IDS = ['user', 'alb', 'api', 'cache', 'db', 'queue', 'worker', 'ai'] as const

// 기준 예시에서 발생원(user)의 초당 요청 수만 바꾼 아키텍처
function baselineAt(requestsPerSecond: number): Architecture {
  return {
    ...BASELINE_ARCHITECTURE,
    elements: BASELINE_ARCHITECTURE.elements.map((element) =>
      element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element,
    ),
  }
}

function queueOf(result: SimResult): QueueResult {
  const found = result.queues.get('queue')
  if (!found) throw new Error('결과에 큐가 없다')
  return found
}

function userOf(result: SimResult) {
  const found = result.sources.get('user')
  if (!found) throw new Error('결과에 발생원이 없다')
  return found
}

function statusOf(result: SimResult, id: string): Status {
  return elementOf(result, id).status
}

// 값이 목표에서 허용 폭 안에 있는지
function expectNear(value: number, target: number, tolerance: number) {
  expect(Math.abs(value - target)).toBeLessThanOrEqual(tolerance)
}

// 기준 예시 API 서버의 한 건: 0.06 + 0.002 + 0.3 × 0.02 = 0.068초
const API_SERVICE_TIME = 0.068

describe('SPEC-001 흐름 계산 — 기준 예시로 전체 확인', () => {
  // 초당 500 으로 60초
  let at500: SimResult
  // 초당 1,000 으로 60초, 이어서 200초까지
  let at1000: SimResult
  let at1000Later: SimResult
  // 초당 1,500 으로 60초, 이어서 120초까지
  let at1500State: SimState
  let at1500: SimResult
  let at1500Later: SimResult

  beforeAll(() => {
    at500 = readResult(run(baselineAt(500), ONE_SECOND * 60))

    const state1000 = run(baselineAt(1000), ONE_SECOND * 60)
    at1000 = readResult(state1000)
    at1000Later = readResult(run(baselineAt(1000), ONE_SECOND * 140, state1000))

    at1500State = run(baselineAt(1500), ONE_SECOND * 60)
    at1500 = readResult(at1500State)
    at1500Later = readResult(run(baselineAt(1500), ONE_SECOND * 60, at1500State))
  })

  it('AC-30 초당 500 으로 60초: 모든 요소가 괜찮음, 오류율 0, 발생원 응답 시간 0.068초', () => {
    expect(at500.time).toBeCloseTo(60, 10)
    for (const id of ELEMENT_IDS) expect(statusOf(at500, id), id).toBe('ok')
    expect(at500.firstDown).toBeNull()
    expect(userOf(at500).errorRate).toBe(0)
    expectNear(userOf(at500).responseTime, API_SERVICE_TIME, 0.005)
  })

  it('AC-31 초당 1,500 으로 60초: 먼저 무너진 곳은 DB, API 서버는 DB 를 따라 무너짐, ALB·캐시는 괜찮음', () => {
    expect(at1500.firstDown).toBe('db')
    expect(elementOf(at1500, 'db').status).toBe('down')
    expect(elementOf(at1500, 'db').downRole).toEqual({ role: 'cause' })
    expect(elementOf(at1500, 'api').status).toBe('down')
    expect(elementOf(at1500, 'api').downRole).toEqual({ role: 'follow', causes: ['db'] })
    expect(statusOf(at1500, 'alb')).toBe('ok')
    expect(statusOf(at1500, 'cache')).toBe('ok')
    // 60초에는 큐 대기 시간이 기다려도 되는 시간 60초 아래라 큐와 작업 처리는 아직 아슬아슬이다
    expect(statusOf(at1500, 'queue')).toBe('warn')
    expect(statusOf(at1500, 'worker')).toBe('warn')
  })

  it('AC-31 초당 1,500 으로 60초: API 서버의 나가는 양 초당 1,333, 오류율 11%, 발생원 응답 시간 3.0초(타임아웃 3초에 걸린 값)', () => {
    // DB 가 초당 400 을 받으려면 API 서버는 400 ÷ 0.3 = 1,333 을 내보낸다
    const outgoing = elementOf(at1500, 'api').outgoing
    expect(Math.abs(outgoing - 1333) / 1333).toBeLessThanOrEqual(0.01)
    // 넘치는 1,500 − 1,333 = 167 이 타임아웃 → 167 ÷ 1,500 ≈ 11.1%
    expectNear(userOf(at1500).errorRate, 0.11, 0.01)
    // API 서버 응답 시간은 3초 + 한 건(0.096초)이지만 ALB → API 서버 타임아웃 3초에서 잘린다
    // ±0.1 만 보면 자르지 않은 3.096 도 들어오므로, 타임아웃 3초를 넘지 않는 것까지 본다
    expect(elementOf(at1500, 'api').responseTime).toBeGreaterThan(3)
    expectNear(userOf(at1500).responseTime, 3.0, 0.1)
    expect(userOf(at1500).responseTime).toBeLessThanOrEqual(3)
  })

  it('AC-31 초당 1,500 을 더 돌려 큐 대기 시간이 60초를 넘어도(120초) 먼저 무너진 곳은 DB 다', () => {
    // 큐가 초당 약 11.67 씩 쌓여 77초쯤 대기 시간이 60초를 넘는다
    const worker = elementOf(at1500Later, 'worker')
    expect(worker.status).toBe('down')
    expect(worker.downRole).toEqual({ role: 'cause' })
    expect(worker.downAt ?? 0).toBeGreaterThan(60)
    expect(worker.downAt ?? 0).toBeLessThan(80)
    expect(elementOf(at1500Later, 'queue').downRole).toEqual({ role: 'follow', causes: ['worker'] })
    // 원인이 둘이지만 DB 가 먼저(0.05초) 무너졌다
    expect(elementOf(at1500Later, 'db').downAt ?? Infinity).toBeLessThan(worker.downAt ?? 0)
    expect(at1500Later.firstDown).toBe('db')
  })

  it('AC-32 초당 1,000 으로 60초: 작업 처리와 큐는 아슬아슬, 큐에 쌓인 것이 초당 5 씩 늘어남, 무너진 요소와 먼저 무너진 곳 없음', () => {
    expect(statusOf(at1000, 'worker')).toBe('warn')
    expect(statusOf(at1000, 'queue')).toBe('warn')
    // 넣는 양 1,000 × 2% = 20, 꺼내는 양 30 ÷ 2초 = 15
    expectNear(queueOf(at1000).growth, 5, 0.5)
    for (const id of ELEMENT_IDS) expect(statusOf(at1000, id), id).not.toBe('down')
    expect(at1000.firstDown).toBeNull()
    // DB 도 300 ÷ 400 = 75% 로 아슬아슬이다(스펙 AC 에는 없는 값, 그 밖이 모두 괜찮음은 아니다)
    expect(statusOf(at1000, 'db')).toBe('warn')
  })

  it('AC-32 초당 1,000 으로 60초: 발생원의 응답 시간과 오류율은 AC-30 과 같다', () => {
    expect(userOf(at1000).errorRate).toBe(userOf(at500).errorRate)
    expectNear(userOf(at1000).responseTime, userOf(at500).responseTime, 0.005)
    expectNear(userOf(at1000).responseTime, API_SERVICE_TIME, 0.005)
  })

  it('AC-33 초당 1,000 으로 200초: 작업 처리가 무너짐이고 원인, 큐는 따라 무너짐, 먼저 무너진 곳은 작업 처리', () => {
    expect(at1000Later.time).toBeCloseTo(200, 10)
    expect(queueOf(at1000Later).waitTime ?? Infinity).toBeGreaterThan(60)
    expect(elementOf(at1000Later, 'worker').status).toBe('down')
    expect(elementOf(at1000Later, 'worker').downRole).toEqual({ role: 'cause' })
    expect(elementOf(at1000Later, 'queue').status).toBe('down')
    expect(elementOf(at1000Later, 'queue').downRole).toEqual({ role: 'follow', causes: ['worker'] })
    expect(at1000Later.firstDown).toBe('worker')
    // 큐에 쌓인 것이 900(= 15 × 60초) 을 넘는 때: 300 + 5 × 120초 → 180초쯤
    expect(elementOf(at1000Later, 'worker').downAt ?? 0).toBeGreaterThan(170)
    // 앞의 요소는 사용자 응답에 영향이 없다
    expect(statusOf(at1000Later, 'api')).toBe('ok')
    expect(userOf(at1000Later).errorRate).toBe(0)
  })

  describe('AC-34 초당 1,500 에서 500 으로 내리기', () => {
    // 내린 뒤 걸음마다의 결과(1,500 으로 60초 돈 상태에서 이어서)
    const LOWERED_STEPS = ONE_SECOND * 170
    let history: SimResult[]

    beforeAll(() => {
      const lowered = baselineAt(500)
      history = []
      let state = at1500State
      for (let i = 0; i < LOWERED_STEPS; i += 1) {
        state = step(lowered, state)
        history.push(readResult(state))
      }
    })

    // 내린 때부터 잰 시각(초)
    function secondsAfterLowering(result: SimResult): number {
      return result.time - at1500.time
    }

    // 그때부터 끝까지 조건이 계속 맞는 첫 결과(마지막으로 어긋난 걸음의 다음)
    function firstFromWhichAlways(check: (result: SimResult) => boolean): SimResult {
      let lastFailing = -1
      history.forEach((result, index) => {
        if (!check(result)) lastFailing = index
      })
      const found = history[lastFailing + 1]
      if (!found) throw new Error('끝까지 맞는 때가 없다')
      return found
    }

    it('AC-34 API 서버와 DB 는 대기열이 비고 몇 초 안에 괜찮음으로 돌아온다', () => {
      const apiBack = firstFromWhichAlways((result) => statusOf(result, 'api') === 'ok' && elementOf(result, 'api').queue === 0)
      const dbBack = firstFromWhichAlways((result) => statusOf(result, 'db') === 'ok' && elementOf(result, 'db').queue === 0)
      // API 서버 대기열 4,000 을 남는 한도 1,882 − 500 으로 빼면 약 3초. 캐시를 건너 DB 까지 조금 더 걸린다
      expect(secondsAfterLowering(apiBack)).toBeLessThan(10)
      expect(secondsAfterLowering(dbBack)).toBeLessThan(10)
      // DB 가 괜찮음이 된 뒤에는 먼저 무너진 곳이 없다
      expect(dbBack.firstDown).toBeNull()
    })

    it('AC-34 큐는 쌓인 것이 다 빠진 뒤에 괜찮음이 되고, 그때 모든 요소가 괜찮음이다', () => {
      const queueBack = firstFromWhichAlways((result) => statusOf(result, 'queue') === 'ok')
      const before = history[history.indexOf(queueBack) - 1]
      if (!before) throw new Error('큐가 괜찮음이 되기 전 걸음이 없다')
      // 큐는 바로 앞 걸음까지 쌓인 것이 남아 아슬아슬이었고, 다 빠진 걸음에 괜찮음이 된다
      expect(statusOf(before, 'queue')).toBe('warn')
      expect(queueOf(before).stored).toBeGreaterThan(0)
      expect(queueOf(queueBack).stored).toBe(0)
      // API 서버가 돌아온 뒤 큐는 초당 (15 − 500 × 2%) = 5 씩 빠진다. 60초의 702.5 에 돌아오는 동안 더 넣은 것을 더해 약 156초
      expect(secondsAfterLowering(queueBack)).toBeGreaterThan(150)
      expect(secondsAfterLowering(queueBack)).toBeLessThan(160)

      // 작업 처리는 마지막 남은 것을 꺼낸 걸음까지 가득 차 있어 한 걸음 뒤에 괜찮음이 된다. 그때 모든 요소가 괜찮음이다
      const allOk = firstFromWhichAlways((result) => ELEMENT_IDS.every((id) => statusOf(result, id) === 'ok'))
      expect(history.indexOf(allOk) - history.indexOf(queueBack)).toBe(1)
      expect(elementOf(allOk, 'api').queue).toBe(0)
      expect(elementOf(allOk, 'db').queue).toBe(0)
      expect(queueOf(allOk).stored).toBe(0)
      expect(allOk.firstDown).toBeNull()
    })

    it('AC-34 돌아오는 동안 요소마다 상태가 한 번씩만 바뀐다(깜빡임 없음)', () => {
      const changes = new Map<string, number>(ELEMENT_IDS.map((id) => [id, 0]))
      let previous = at1500
      for (const result of history) {
        for (const id of ELEMENT_IDS) {
          if (statusOf(result, id) !== statusOf(previous, id)) changes.set(id, (changes.get(id) ?? 0) + 1)
        }
        previous = result
      }
      // API 서버·DB 는 무너짐 → 괜찮음, 큐·작업 처리는 아슬아슬 → 괜찮음. 나머지는 줄곧 괜찮음
      expect(Object.fromEntries(changes)).toEqual({
        user: 0,
        alb: 0,
        api: 1,
        cache: 0,
        db: 1,
        queue: 1,
        worker: 1,
        ai: 0,
      })
    })
  })
})
