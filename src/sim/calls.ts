// 호출의 규칙 (SPEC-001 "종류 일곱 개"의 호출에 걸리는 시간, "한 걸음" 5)
// 뒤 요소의 값은 모두 앞 걸음의 것을 받는다. 어느 상태에서 읽을지는 step.ts 가 정한다
import type { Connection } from './architecture'

// 뒤 요소에서 읽는 앞 걸음의 값
export type Downstream = {
  readonly responseTime: number
  readonly serviceTime: number // 응답 시간에서 대기열에서 기다린 시간을 뺀 값
  readonly failureRate: number
}

// 호출 하나의 결과
export type CallOutcome = {
  readonly time: number // 호출에 걸리는 시간 = min(뒤 요소의 응답 시간 + 리전을 건너는 지연, 타임아웃)
  readonly multiplier: number // 재시도 배수 = 1 + f + f² + … + f^r. 그 호출에 흐르는 양에 곱한다
  readonly failure: number // 끝내 실패하는 비율 = f^(r+1)
}

// latency: 두 끝 사이의 왕복 지연(초, topology.ts 의 latencyOf). 같은 곳이면 0
// 재시도해도 걸리는 시간은 늘리지 않는다(스펙에 없다. 단순한 쪽)
export function callOutcome(connection: Connection, downstream: Downstream, latency: number): CallOutcome {
  const f = isAlwaysLate(connection, downstream, latency) ? 1 : downstream.failureRate
  let multiplier = 0
  for (let attempt = 0; attempt <= connection.retries; attempt += 1) multiplier += f ** attempt
  return {
    time: Math.min(downstream.responseTime + latency, connection.timeout),
    multiplier,
    failure: f ** (connection.retries + 1),
  }
}

// 리전을 건너는 호출이 한 건도 제때 돌아오지 못하는가(SPEC-018 "타임아웃"): 대기열이 비어 있어도 지연과 한 건에 걸리는 시간이 타임아웃을 넘는다
// 대기열에서 기다리다 늦는 것은 여기서 세지 않는다. 기다림 한계(waitLimitOf)가 지연만큼 짧아 넘친 양이 그 요소의 타임아웃이 된다
// 같은 곳의 호출(지연 0)은 앞 버전과 같이 뒤 요소의 한 건이 타임아웃보다 길어도 실패로 세지 않는다
function isAlwaysLate(connection: Connection, downstream: Downstream, latency: number): boolean {
  return latency > 0 && latency + downstream.serviceTime > connection.timeout
}

// 기다림 한계 = 들어오는 호출마다 타임아웃에서 지연을 뺀 것(요청이 도착해서 기다릴 수 있는 시간) 가운데 가장 짧은 것
// 지연만으로 타임아웃이 다 가는 호출은 어차피 모두 실패하므로, 다른 호출이 기다릴 자리를 없애지 않게 뺀다
// 들어오는 호출이 없으면 0: 대기열을 쌓지 않는다(호출로 기다리는 쪽이 없다)
// used 가 거짓인 호출(Route 53 이 지금 보내지 않는 길)은 보지 않는다. 쓰는 호출이 하나도 없으면 가장 긴 것이다: 앞 정책 때 서 있던 요청이 한꺼번에 버려지지 않게
export function waitLimitOf(calls: readonly { readonly timeout: number; readonly latency: number; readonly used: boolean }[]): number {
  const used = calls.filter((call) => call.used)
  if (used.length === 0) return Math.max(0, ...calls.map(({ timeout, latency }) => timeout - latency))
  const limits = used.map(({ timeout, latency }) => timeout - latency).filter((limit) => limit > 0)
  return limits.length > 0 ? Math.min(...limits) : 0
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
