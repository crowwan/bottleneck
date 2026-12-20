// 자동 확장 (SPEC-001 "한 걸음" 6). 컴퓨트의 지금 개수는 계산 중의 상태이고, 아키텍처의 설정값(개수)은 고치지 않는다
//
// 스펙에 없는 경계는 단순한 쪽으로 정했다
// - 시간은 걸은 수로 센다. 확인 주기·뜨는 시간이 걸음 크기의 배수가 아니면 걸음 수를 올림한다(0.12초 → 3걸음)
//   확인 주기는 적어도 1걸음이다
// - 확인은 걸음의 처음에, 앞 걸음의 사용률 하나만 보고 한다(주기 동안의 평균을 내지 않는다).
//   그래서 줄이는 것은 그 걸음의 처리 한도에 바로 들어가고, 늘린 것은 뜨는 시간이 지난 걸음부터 들어간다
// - 뜨는 중인 것이 있어도 사용률이 기준을 넘으면 확인 주기마다 하나씩 더 늘린다. 최대에는 뜨는 중인 것도 센다
// - 줄일 때는 뜨는 중인 것(가장 나중에 늘린 것)부터 없앤다. 최소에도 뜨는 중인 것을 센다
// - 처음 개수는 설정값의 개수를 최소·최대 안으로 맞춘 것이다
// - 도는 중에 설정값의 개수가 바뀌면 지금 개수를 새 설정값으로 다시 맞추고(뜨는 중인 것은 없앰) 확인 주기를 새로 센다.
//   최소·최대만 바뀌면 지금 개수를 그 안으로 맞춘다(넘친 뜨는 중인 것은 없앰)
// - 사용률이 없으면(처리 한도 없음) 늘리지도 줄이지도 않는다
import type { AutoscaleSettings, SimElement } from './architecture'

export type AutoscaleState = {
  readonly count: number // 지금 개수: 처리 한도에 들어가는 것
  readonly starting: readonly number[] // 뜨는 중인 것마다 처리 한도에 들어갈 걸음(늘린 순서)
  readonly lastCheck: number // 마지막으로 확인한(또는 다시 맞춘) 걸음
  readonly configuredCount: number // 이 상태를 만든 설정값의 개수. 바뀌면 다시 맞춘다
}

// 자동 확장이 켜진 컴퓨트의 설정값. 아니면 null
function autoscaleOf(element: SimElement): { readonly count: number; readonly autoscale: AutoscaleSettings } | null {
  if (element.kind !== 'compute') return null
  const { count, autoscale } = element.settings
  return autoscale?.enabled ? { count, autoscale } : null
}

// 처음 상태. 자동 확장이 없거나 꺼져 있으면 undefined (개수는 설정값 그대로)
export function initialAutoscale(element: SimElement, steps: number): AutoscaleState | undefined {
  const scaling = autoscaleOf(element)
  if (!scaling) return undefined
  const { min, max } = scaling.autoscale
  return { count: clamp(scaling.count, min, max), starting: [], lastCheck: steps, configuredCount: scaling.count }
}

export type AutoscaleClock = {
  readonly steps: number // 이번 걸음을 마친 뒤의 걸은 수
  readonly stepSeconds: number
  readonly utilization: number | null // 앞 걸음의 사용률
}

// 걸음의 처음에 자동 확장을 맞춘다
export function nextAutoscale(
  element: SimElement,
  previous: AutoscaleState | undefined,
  { steps, stepSeconds, utilization }: AutoscaleClock,
): AutoscaleState | undefined {
  const scaling = autoscaleOf(element)
  if (!scaling) return undefined
  if (!previous || previous.configuredCount !== scaling.count) return initialAutoscale(element, steps)

  const settings = scaling.autoscale
  const fitted = fitRange(previous, settings)
  const due = steps - previous.lastCheck >= Math.max(1, stepsFor(settings.interval, stepSeconds))
  const startupSteps = stepsFor(settings.startupTime, stepSeconds)
  const checked = due ? check(fitted, settings, { utilization, steps, startupSteps }) : fitted
  // 뜨는 시간이 지난 것은 처리 한도에 들어간다
  const ready = checked.starting.filter((readyAt) => readyAt <= steps).length
  return { ...checked, count: checked.count + ready, starting: checked.starting.filter((readyAt) => readyAt > steps) }
}

// 확인: 기준을 넘으면 하나 늘리고(최대까지), 기준의 절반 아래면 하나 줄인다(최소까지)
function check(
  state: AutoscaleState,
  settings: AutoscaleSettings,
  { utilization, steps, startupSteps }: { readonly utilization: number | null; readonly steps: number; readonly startupSteps: number },
): AutoscaleState {
  const checked = { ...state, lastCheck: steps }
  if (utilization === null) return checked
  const total = state.count + state.starting.length
  if (utilization > settings.targetUtilization && total < settings.max) {
    return { ...checked, starting: [...state.starting, steps + startupSteps] }
  }
  if (utilization < settings.targetUtilization / 2 && total > settings.min) {
    return state.starting.length > 0
      ? { ...checked, starting: state.starting.slice(0, -1) }
      : { ...checked, count: state.count - 1 }
  }
  return checked
}

// 최소·최대가 바뀌었을 때 지금 개수를 그 안으로 맞춘다
function fitRange(state: AutoscaleState, { min, max }: AutoscaleSettings): AutoscaleState {
  const count = clamp(state.count, min, max)
  return { ...state, count, starting: state.starting.slice(0, Math.max(0, max - count)) }
}

// 초를 걸음 수로(올림). 나누기의 아주 작은 오차로 정수를 살짝 넘어 한 걸음 더 세지 않게 1e-9 를 뺀다
function stepsFor(seconds: number, stepSeconds: number): number {
  return Math.ceil(seconds / stepSeconds - 1e-9)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
