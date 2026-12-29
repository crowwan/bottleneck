// 리전 장애(SPEC-020)를 아키텍처에서 읽기: 지금 장애 중인 리전, Route 53 이 보는 리전의 건강함, 멈췄던 만큼 늦은 리전의 시계.
// 모두 아키텍처와 시각의 함수다(시간의 규칙은 failover.ts). 걸음이 들고 다니는 상태가 없어 되감기 · 이어 돌리기와 맞는다
import { isInRegion, type Architecture, type RolloutSettings } from './architecture'
import type { Clock } from './cluster'
import { healthAt, isOutageAt, type HealthCheck, type Outage, type RegionHealth } from './failover'

// 그 시각에 장애 중인 리전(id)
export function outagesAt({ regions }: Architecture, time: number): ReadonlySet<string> {
  return new Set(regions.filter(({ outage }) => outage !== undefined && isOutageAt(outage, time)).map(({ id }) => id))
}

export type RegionHealths = ReadonlyMap<string, RegionHealth>

// Route 53(요소 id)마다, 이은 리전(id)마다의 건강함
export function healthsAt({ regions, elements, connections }: Architecture, time: number): ReadonlyMap<string, RegionHealths> {
  const outageOf = new Map(regions.map(({ id, outage }) => [id, outage] as const))
  const regionOf = new Map(elements.filter(isInRegion).map(({ id, region }) => [id, region] as const))
  return new Map(
    elements.flatMap((element) => {
      if (element.kind !== 'dns') return []
      const linked = connections.flatMap(({ from, to }) => (from === element.id ? (regionOf.get(to) ?? []) : []))
      return [[element.id, new Map(linked.map((id) => [id, healthOf(outageOf.get(id), element.settings.healthCheck, time)] as const))] as const]
    }),
  )
}

// 장애를 걸지 않은 리전은 늘 건강하다
export function healthOf(outage: Outage | undefined, check: HealthCheck, time: number): RegionHealth {
  return outage === undefined ? { kind: 'healthy' } : healthAt(outage, check, time)
}

// 리전의 시계: 장애 동안의 걸음은 세지 않는다. 그래서 자동 확장의 주기와 파드 · 노드가 뜨는 시간이 장애가 끝나면 그 자리에서 이어진다
export function regionClock(outage: Outage | undefined, steps: number, stepSeconds: number): Clock {
  if (outage === undefined) return { steps, stepSeconds }
  const { start, length } = outage
  // 처음 상태(0걸음)는 멈추기 전의 것이다. 장애의 값은 정수 초라(validate.ts) 걸음으로 나누어떨어진다
  const from = Math.max(1, Math.round(start / stepSeconds))
  const pause = { from, steps: length === null ? Infinity : Math.round((start + length) / stepSeconds) - from }
  return { steps: steps - Math.min(pause.steps, Math.max(0, steps - from + 1)), stepSeconds, pause }
}

// 시각에 묶인 값(장애, 상태 확인, 적어 둔 배포)이 바뀌었는가. 바뀌면 지난 시각의 것과 이어지지 않아 처음부터 다시 센다. 리전이나 요소를 놓거나 지운 것은 값을 바꾼 것이 아니다
export function timedValuesChanged(previous: Architecture, next: Architecture): boolean {
  const regions = new Map(previous.regions.map((region) => [region.id, region]))
  const checks = checksOf(previous)
  const rollouts = rolloutsOf(previous)
  return (
    next.regions.some(({ id, outage }) => {
      const before = regions.get(id)
      return before !== undefined && (before.outage?.start !== outage?.start || before.outage?.length !== outage?.length)
    }) ||
    [...checksOf(next)].some(([id, check]) => {
      const before = checks.get(id)
      return before !== undefined && (before.enabled !== check.enabled || before.interval !== check.interval || before.threshold !== check.threshold)
    }) ||
    [...rolloutsOf(next)].some(([id, rollout]) => {
      const before = rollouts.get(id)
      return before !== undefined && (before.enabled !== rollout.enabled || before.start !== rollout.start)
    })
  )
}

function checksOf({ elements }: Architecture): ReadonlyMap<string, HealthCheck> {
  return new Map(elements.flatMap((element) => (element.kind === 'dns' ? [[element.id, element.settings.healthCheck] as const] : [])))
}

function rolloutsOf({ elements }: Architecture): ReadonlyMap<string, RolloutSettings> {
  return new Map(elements.flatMap((element) => (element.kind === 'compute' && element.settings.rollout !== null ? [[element.id, element.settings.rollout] as const] : [])))
}
