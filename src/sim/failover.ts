// 리전 장애를 상태 확인이 알아채고 넘기는 시간 (SPEC-020 "상태 확인" · "넘어가기")
// 모두 장애의 값 · 상태 확인의 값 · 시각만 받는 순수 함수다(세로선의 시각만 시험 길이로 거른다). 상태를 들고 다니지 않아 되감기 · 이어 돌리기와 맞는다
// 시각과 길이는 모두 초다. 값의 출처는 docs/ideas/multi-region.md

export interface Outage {
  readonly start: number
  readonly length: number | null // null 은 "끝까지"(시험 끝을 넘겨 이어 돌려도 끝나지 않는다)
}

// 장애를 켜면 넣는 값. 넘어가고 돌아오는 것을 5분 안에 거의 다 본다(SPEC-020 "장애를 걸기")
export const DEFAULT_OUTAGE: Outage = { start: 60, length: 120 }

// 요청 간격: 기본 30초, 빠른 확인 10초 (multi-region.md 3번)
export const CHECK_INTERVALS = [30, 10] as const
export type CheckInterval = (typeof CHECK_INTERVALS)[number]

export interface HealthCheck {
  readonly enabled: boolean
  readonly interval: CheckInterval
  readonly threshold: number // 이어서 실패한 횟수, 1~10 (multi-region.md 3번)
}

// 기본 간격 30초 · 임계값 3번 (multi-region.md 3번). 켜 두는 것은 스펙이 정했다
export const DEFAULT_HEALTH_CHECK: HealthCheck = { enabled: true, interval: 30, threshold: 3 }

// ALB 를 가리키는 별칭의 TTL. 60초 고정이라 고르는 값이 아니다 (multi-region.md 4번)
export const DNS_TTL = 60

// checking 의 failures 는 지금까지 실패한 확인의 수("확인 중 2/3"의 2)
export type RegionHealth =
  | { readonly kind: 'healthy' }
  | { readonly kind: 'checking'; readonly failures: number }
  | { readonly kind: 'unhealthy' }

// 그래프의 세로선이 설 시각. 일어나지 않거나 시험 끝 뒤면 null
export interface FailoverMoments {
  readonly unhealthy: number | null // 판정
  readonly shifted: number | null // 다 넘어감
  readonly healthy: number | null // 다시 건강함
  readonly returned: number | null // 다 돌아옴
}

// 장애 중인가. 끝나는 시각은 장애가 아니다
export function isOutageAt(outage: Outage, time: number): boolean {
  return time >= outage.start && time < outageEndOf(outage)
}

// 넘어가는 데 걸리는 시간 = 간격 × 임계값 + TTL (multi-region.md 5번, AWS 의 식)
export function failoverSecondsOf(check: HealthCheck): number {
  return judgingSecondsOf(check) + DNS_TTL
}

// 카드에 보일 건강함. 상태 확인이 꺼져 있으면 늘 건강한 것으로 친다 (multi-region.md 2번)
export function healthAt(outage: Outage, check: HealthCheck, time: number): RegionHealth {
  const judged = judgedSpanOf(outage, check)
  if (judged !== null && time >= judged.from && time < judged.to) return { kind: 'unhealthy' }
  if (check.enabled && isOutageAt(outage, time)) {
    return { kind: 'checking', failures: Math.floor((time - outage.start) / check.interval) }
  }
  return { kind: 'healthy' }
}

// 그 리전의 몫 가운데 다른 리전으로 옮겨 간 비율(0~1). 캐시가 끝나는 때가 고르게 퍼졌다고 쳐 직선이다 (multi-region.md "계산에 넣을 때 주의할 점" 1, 어림)
export function shiftedRatioAt(outage: Outage, check: HealthCheck, time: number): number {
  const judged = judgedSpanOf(outage, check)
  if (judged === null || time < judged.from) return 0
  const risen = Math.min(1, (Math.min(time, judged.to) - judged.from) / DNS_TTL)
  if (time < judged.to) return risen
  // 다 오르기 전에 다시 건강해져도 오른 값에서 TTL 동안 내려온다
  return risen * Math.max(0, 1 - (time - judged.to) / DNS_TTL)
}

export function failoverMomentsOf(outage: Outage, check: HealthCheck, duration: number): FailoverMoments {
  const judged = judgedSpanOf(outage, check)
  if (judged === null) return { unhealthy: null, shifted: null, healthy: null, returned: null }
  const withinTest = (time: number) => (time <= duration ? time : null)
  const shifted = judged.from + DNS_TTL
  return {
    unhealthy: withinTest(judged.from),
    shifted: shifted <= judged.to ? withinTest(shifted) : null, // 다 넘어가기 전에 다시 건강해지면 없다
    healthy: withinTest(judged.to),
    returned: withinTest(judged.to + DNS_TTL),
  }
}

// 장애가 끝나는 시각. "끝까지"면 끝나지 않는다
function outageEndOf(outage: Outage): number {
  return outage.length === null ? Infinity : outage.start + outage.length
}

// 판정까지 걸리는 시간. 건강하지 않다고 볼 때도 다시 건강하다고 볼 때도 같다 (multi-region.md 3번)
function judgingSecondsOf(check: HealthCheck): number {
  return check.interval * check.threshold
}

// 건강하지 않다고 판정된 동안. 상태 확인이 꺼져 있거나 장애가 판정까지의 시간보다 짧으면 null
function judgedSpanOf(outage: Outage, check: HealthCheck): { readonly from: number; readonly to: number } | null {
  const end = outageEndOf(outage)
  const judging = judgingSecondsOf(check)
  if (!check.enabled || end - outage.start < judging) return null
  return { from: outage.start + judging, to: end + judging }
}
