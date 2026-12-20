// 호출의 규칙 (SPEC-001 "종류 일곱 개"의 호출에 걸리는 시간, "한 걸음" 5)
// 뒤 요소의 값은 모두 앞 걸음의 것을 받는다. 어느 상태에서 읽을지는 step.ts 가 정한다
import type { Connection } from './architecture'

// 뒤 요소에서 읽는 앞 걸음의 값
export type Downstream = {
  readonly responseTime: number
  readonly failureRate: number
}

// 호출 하나의 결과
export type CallOutcome = {
  readonly time: number // 호출에 걸리는 시간 = min(뒤 요소의 응답 시간, 타임아웃)
  readonly multiplier: number // 재시도 배수 = 1 + f + f² + … + f^r. 그 호출에 흐르는 양에 곱한다
  readonly failure: number // 끝내 실패하는 비율 = f^(r+1)
}

// 재시도해도 걸리는 시간은 늘리지 않는다(스펙에 없다. 단순한 쪽)
export function callOutcome(connection: Connection, downstream: Downstream): CallOutcome {
  const f = downstream.failureRate
  let multiplier = 0
  for (let attempt = 0; attempt <= connection.retries; attempt += 1) multiplier += f ** attempt
  return {
    time: Math.min(downstream.responseTime, connection.timeout),
    multiplier,
    failure: f ** (connection.retries + 1),
  }
}

// 자기 실패 비율 = (거절 + 타임아웃) ÷ 들어오는 양. 들어오는 것이 없으면 0
// 처리 한도가 줄면 쌓여 있던 대기열이 한꺼번에 타임아웃될 수 있어 1 에서 자른다
export function ownFailureOf(failed: number, incoming: number): number {
  if (incoming <= 0) return 0
  return Math.min(1, failed / incoming)
}

// 처리한 한 건이 뒤에서 실패하는 비율 = Σ(호출로 가는 몫 × 끝내 실패하는 비율), 1 에서 자른다
// 로드 밸런서처럼 몫이 서로 겹치지 않으면 그대로 맞고, 한 요청이 여러 곳을 부르면 넘칠 수 있어 자른다
export function downstreamFailureOf(calls: readonly { readonly ratio: number; readonly outcome: CallOutcome }[]): number {
  return Math.min(1, calls.reduce((total, { ratio, outcome }) => total + ratio * outcome.failure, 0))
}

// 요소의 실패 비율 = 자기 실패 + (1 − 자기 실패) × 뒤에서 온 실패
// 앞에서 이미 실패한(거절·타임아웃된) 요청은 뒤로 가지 않으므로, 뒤의 실패는 처리한 몫에만 붙는다. 늘 0~1 이다
export function combineFailures(own: number, downstream: number): number {
  return own + (1 - own) * downstream
}
