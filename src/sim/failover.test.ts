// @vitest-environment node
// 리전 장애를 상태 확인이 알아채고 넘기는 시간 (SPEC-020 "상태 확인" · "넘어가기")
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HEALTH_CHECK,
  failoverMomentsOf,
  failoverSecondsOf,
  healthAt,
  isOutageAt,
  shiftedRatioAt,
  type HealthCheck,
  type Outage,
} from './failover'

const DURATION = 300
const FAST_CHECK: HealthCheck = { ...DEFAULT_HEALTH_CHECK, interval: 10 }
const CHECK_OFF: HealthCheck = { ...DEFAULT_HEALTH_CHECK, enabled: false }

// 예시 아홉째: 60초에 시작해 끝까지
const UNTIL_END: Outage = { start: 60, length: null }
// 기본 장애. 기본 상태 확인이면 150 판정 · 210 다 넘어감 · 270 다시 건강함(다 돌아오는 330 은 시험 끝 뒤)
const TWO_MINUTES: Outage = { start: 60, length: 120 }

const NO_MOMENTS = { unhealthy: null, shifted: null, healthy: null, returned: null }

describe('SPEC-020 장애 중인가', () => {
  it('시작하는 시각부터 끝나는 시각 앞까지가 장애다', () => {
    expect(isOutageAt(TWO_MINUTES, DURATION, 59.95)).toBe(false)
    expect(isOutageAt(TWO_MINUTES, DURATION, 60)).toBe(true)
    expect(isOutageAt(TWO_MINUTES, DURATION, 179.95)).toBe(true)
    expect(isOutageAt(TWO_MINUTES, DURATION, 180)).toBe(false)
  })

  it('"끝까지"와 시험 길이를 넘는 장애는 시험 끝에서 잘린다', () => {
    for (const outage of [UNTIL_END, { start: 60, length: 1000 }]) {
      expect(isOutageAt(outage, DURATION, 299.95)).toBe(true)
      expect(isOutageAt(outage, DURATION, 300)).toBe(false)
    }
  })
})

describe('SPEC-020 넘어가는 데 걸리는 시간', () => {
  it('간격 × 임계값 + TTL 이다: 기본값이면 150초, 간격 10초면 90초', () => {
    expect(failoverSecondsOf(DEFAULT_HEALTH_CHECK)).toBe(150)
    expect(failoverSecondsOf(FAST_CHECK)).toBe(90)
    expect(failoverSecondsOf({ ...FAST_CHECK, threshold: 5 })).toBe(110)
  })
})

describe('SPEC-020 판정 (AC-4)', () => {
  it('기본값이면 장애 시작 90초 뒤, 간격 10초면 30초 뒤에 건강하지 않다고 판정된다', () => {
    expect(failoverMomentsOf(UNTIL_END, DEFAULT_HEALTH_CHECK, DURATION).unhealthy).toBe(60 + 90)
    expect(failoverMomentsOf(UNTIL_END, FAST_CHECK, DURATION).unhealthy).toBe(60 + 30)
  })

  it('판정 전에는 지금까지 실패한 확인의 수를 센다', () => {
    const healthOf = (time: number) => healthAt(UNTIL_END, DEFAULT_HEALTH_CHECK, DURATION, time)
    expect(healthOf(59.95)).toEqual({ kind: 'healthy' })
    expect(healthOf(60)).toEqual({ kind: 'checking', failures: 0 })
    expect(healthOf(89.95)).toEqual({ kind: 'checking', failures: 0 })
    expect(healthOf(90)).toEqual({ kind: 'checking', failures: 1 })
    expect(healthOf(120)).toEqual({ kind: 'checking', failures: 2 })
    expect(healthOf(149.95)).toEqual({ kind: 'checking', failures: 2 })
    expect(healthOf(150)).toEqual({ kind: 'unhealthy' })
  })

  it('장애가 끝나도 다시 판정될 때까지는 건강하지 않음이다', () => {
    const healthOf = (time: number) => healthAt(TWO_MINUTES, DEFAULT_HEALTH_CHECK, DURATION, time)
    expect(healthOf(180)).toEqual({ kind: 'unhealthy' })
    expect(healthOf(269.95)).toEqual({ kind: 'unhealthy' })
    expect(healthOf(270)).toEqual({ kind: 'healthy' })
  })
})

describe('SPEC-020 옮겨 간 비율 (AC-5)', () => {
  const ratioOf = (time: number) => shiftedRatioAt(UNTIL_END, DEFAULT_HEALTH_CHECK, DURATION, time)

  it('판정 전에는 0 이다', () => {
    for (const time of [0, 60, 149.95, 150]) expect(ratioOf(time)).toBe(0)
  })

  it('판정부터 TTL 60초 동안 고르게 올라 그 뒤로는 1 이다', () => {
    expect(ratioOf(165)).toBeCloseTo(0.25)
    expect(ratioOf(180)).toBeCloseTo(0.5)
    expect(ratioOf(195)).toBeCloseTo(0.75)
    expect(ratioOf(210)).toBe(1)
    expect(ratioOf(299.95)).toBe(1)
  })
})

describe('SPEC-020 되돌아오기 (AC-8)', () => {
  const ratioOf = (time: number) => shiftedRatioAt(TWO_MINUTES, DEFAULT_HEALTH_CHECK, 600, time)

  it('장애가 끝나고 같은 시간 뒤에 판정되어 TTL 동안 고르게 돌아온다', () => {
    expect(ratioOf(180)).toBeCloseTo(0.5) // 장애가 끝난 때에도 아직 넘어가는 중이다
    expect(ratioOf(269.95)).toBe(1)
    expect(ratioOf(270)).toBe(1)
    expect(ratioOf(285)).toBeCloseTo(0.75)
    expect(ratioOf(300)).toBeCloseTo(0.5)
    expect(ratioOf(330)).toBe(0)
    expect(ratioOf(500)).toBe(0)
  })

  it('스펙에 없어 정한 것: 다 넘어가기 전에 다시 건강해지면 그때까지 오른 값에서 TTL 동안 고르게 0 으로 내려온다', () => {
    // 간격 10초: 90 판정 · 120 다시 건강함(판정된 동안 30초라 절반까지만 오른다) · 180 다 돌아옴
    const short: Outage = { start: 60, length: 30 }
    const shortRatioOf = (time: number) => shiftedRatioAt(short, FAST_CHECK, DURATION, time)
    expect(shortRatioOf(105)).toBeCloseTo(0.25)
    expect(shortRatioOf(120)).toBeCloseTo(0.5)
    expect(shortRatioOf(150)).toBeCloseTo(0.25)
    expect(shortRatioOf(180)).toBe(0)
    expect(failoverMomentsOf(short, FAST_CHECK, DURATION)).toEqual({ unhealthy: 90, shifted: null, healthy: 120, returned: 180 })
  })
})

describe('SPEC-020 짧은 장애 (AC-11)', () => {
  it('간격 × 임계값보다 짧은 장애는 판정되지 않고 넘어가지 않는다', () => {
    const short: Outage = { start: 60, length: 89 }
    expect(failoverMomentsOf(short, DEFAULT_HEALTH_CHECK, DURATION)).toEqual(NO_MOMENTS)
    for (const time of [148, 150, 180, 240]) expect(shiftedRatioAt(short, DEFAULT_HEALTH_CHECK, DURATION, time)).toBe(0)
    expect(healthAt(short, DEFAULT_HEALTH_CHECK, DURATION, 148)).toEqual({ kind: 'checking', failures: 2 })
    expect(healthAt(short, DEFAULT_HEALTH_CHECK, DURATION, 150)).toEqual({ kind: 'healthy' })
  })

  it('간격 × 임계값과 길이가 같은 장애는 판정된다', () => {
    expect(failoverMomentsOf({ start: 60, length: 90 }, DEFAULT_HEALTH_CHECK, DURATION).unhealthy).toBe(150)
  })

  it('시험 끝에서 잘려 짧아진 장애도 판정되지 않는다', () => {
    const late: Outage = { start: 250, length: 120 }
    expect(failoverMomentsOf(late, DEFAULT_HEALTH_CHECK, DURATION)).toEqual(NO_MOMENTS)
    expect(shiftedRatioAt(late, DEFAULT_HEALTH_CHECK, DURATION, 345)).toBe(0)
  })
})

describe('SPEC-020 상태 확인이 꺼져 있을 때', () => {
  it('판정이 없어 장애 내내 건강함으로 치고 넘어가지 않는다', () => {
    expect(failoverMomentsOf(UNTIL_END, CHECK_OFF, DURATION)).toEqual(NO_MOMENTS)
    for (const time of [60, 150, 210, 299.95]) {
      expect(healthAt(UNTIL_END, CHECK_OFF, DURATION, time)).toEqual({ kind: 'healthy' })
      expect(shiftedRatioAt(UNTIL_END, CHECK_OFF, DURATION, time)).toBe(0)
    }
  })
})

describe('SPEC-020 그래프의 세로선이 설 시각', () => {
  it('예시 아홉째는 2:30 에 판정되고 3:30 에 다 넘어가며, 끝까지라 돌아오지 않는다', () => {
    expect(failoverMomentsOf(UNTIL_END, DEFAULT_HEALTH_CHECK, DURATION)).toEqual({ unhealthy: 150, shifted: 210, healthy: null, returned: null })
  })

  it('넷이 모두 시험 안에 들면 차례대로 선다', () => {
    expect(failoverMomentsOf(TWO_MINUTES, DEFAULT_HEALTH_CHECK, 600)).toEqual({ unhealthy: 150, shifted: 210, healthy: 270, returned: 330 })
  })

  it('시험 끝 뒤의 것은 없고, 시험 끝과 같은 시각의 것은 있다', () => {
    expect(failoverMomentsOf(TWO_MINUTES, DEFAULT_HEALTH_CHECK, 329).returned).toBeNull()
    expect(failoverMomentsOf(TWO_MINUTES, DEFAULT_HEALTH_CHECK, 330).returned).toBe(330)
  })
})
