// 롤링 배포 (SPEC-024). Deployment 하나의 파드를 새 버전으로 차례로 바꾼다. 식은 Deployment 컨트롤러의 것이다(rolling.go, docs/ideas/pod-lifecycle.md 3절)
// 배포는 시각의 함수가 아니라 계산의 상태다: 얼마나 걸리는지가 자리와 준비에 달려 있다. 걸음의 어디에서 부르는지는 autoscale.ts 가 정한다
import type { RolloutSettings } from './architecture'
import { countOfVersion, createPods, FIRST_VERSION, podCountOf, removePods, stepsFor, timeOf, type Clock, type ClusterState } from './cluster'
import type { Note } from './happenings'

export const DEFAULT_ROLLOUT: RolloutSettings = { enabled: false, start: 60, maxSurge: 25, maxUnavailable: 25 }

// Deployment 하나의 배포. 걸음은 리전의 시계의 것이다
export type RolloutState = {
  readonly version: number // 지금 버전. 진행 중이면 옛 버전이고, 새 버전은 여기에 1 을 더한 것이다
  readonly active: { readonly replicas: number; readonly startedAt: number } | null // 진행 중인 배포. replicas 는 두 버전을 더해 있어야 할 수(N)다
  readonly finished: { readonly startedAt: number; readonly finishedAt: number } | null // 마지막으로 끝난 배포
  readonly queued: boolean // 시작할 배포가 있는가. 진행 중에 온 적어 둔 시작은 앞의 배포가 끝날 때까지 기다린다
}

export const NO_ROLLOUT: RolloutState = { version: FIRST_VERSION, active: null, finished: null, queued: false }

// 화면이 읽을 배포. 배포한 적이 없으면 null. 시각은 초다
export type RolloutReading =
  | {
      readonly state: 'running'
      readonly version: number // 새 버전. 파드(PodResult)의 version 이 이것이면 새 파드다
      readonly replicas: number // N. 배포 중에는 떠 있는 파드의 수와 다르다
      readonly updated: number // 새 버전의 파드 수(Terminating 은 뺀다). Ready 인 파드(두 버전)의 수는 요소의 결과의 count 다
      readonly startedAt: number
    }
  | { readonly state: 'finished'; readonly startedAt: number; readonly finishedAt: number }

export function readRollout(cluster: ClusterState, deployment: string, { version, active, finished }: RolloutState, clock: Clock): RolloutReading | null {
  if (active !== null) {
    const { count } = countOfVersion(cluster, deployment, version + 1, clock.steps)
    return { state: 'running', version: version + 1, replicas: active.replicas, updated: count, startedAt: timeOf(active.startedAt, clock) }
  }
  return finished && { state: 'finished', startedAt: timeOf(finished.startedAt, clock), finishedAt: timeOf(finished.finishedAt, clock) }
}

// 있어야 할 파드 수. 배포 중이 아니면 있는 수 그대로다
export function replicasOf(cluster: ClusterState, deployment: string, { active }: RolloutState): number {
  return active?.replicas ?? podCountOf(cluster, deployment)
}

// 이 걸음이 적어 둔 시작인가. 0초는 첫 걸음이다(처음 상태는 배포 전의 것이다)
export function isStartDue({ enabled, start }: RolloutSettings, { steps, stepSeconds }: Clock): boolean {
  return enabled && steps === Math.max(1, stepsFor(start, stepSeconds))
}

// N 개를 배포할 때의 수: maxSurge 는 올림, maxUnavailable 은 내림. 둘 다 0 이면 움직일 수 없어 maxUnavailable 을 1 로 친다
export function rolloutLimits(replicas: number, { maxSurge, maxUnavailable }: Pick<RolloutSettings, 'maxSurge' | 'maxUnavailable'>): { readonly surge: number; readonly unavailable: number } {
  const surge = Math.ceil((replicas * maxSurge) / 100)
  const unavailable = Math.floor((replicas * maxUnavailable) / 100)
  return { surge, unavailable: surge === 0 && unavailable === 0 ? 1 : unavailable }
}

// 클러스터가 처음 상태로 맞춰지면 파드가 모두 새로 놓인다. 진행 중이던 배포는 끝난 것이 된다
export function cutShort(rollout: RolloutState, clock: Clock): RolloutState {
  return rollout.active === null ? rollout : finish(rollout, rollout.active.startedAt, clock)
}

function finish(rollout: RolloutState, startedAt: number, { steps }: Clock): RolloutState {
  return { ...rollout, version: rollout.version + 1, active: null, finished: { startedAt, finishedAt: steps } }
}

export type Rolled = { readonly cluster: ClusterState; readonly rollout: RolloutState }

// 한 걸음: 시작할 것이 있으면 시작하고, 늘리기와 줄이기 가운데 하나를 하고, 끝났으면 끝낸다. 끝난 걸음에 기다리던 것이 있으면 이어서 시작한다
export function stepRollout(cluster: ClusterState, deployment: string, rollout: RolloutState, settings: RolloutSettings, terminationTime: number, clock: Clock, note: Note): Rolled {
  if (rollout.active === null) {
    if (!rollout.queued) return { cluster, rollout }
    return stepRollout(cluster, deployment, { ...rollout, active: { replicas: podCountOf(cluster, deployment), startedAt: clock.steps }, queued: false }, settings, terminationTime, clock, note)
  }
  const { version, active } = rollout
  const moved = movePods(cluster, deployment, version, active.replicas, settings, terminationTime, clock, note)
  const updated = countOfVersion(moved, deployment, version + 1, clock.steps)
  const isDone = countOfVersion(moved, deployment, version, clock.steps).count === 0 && updated.count === active.replicas && updated.ready === active.replicas
  if (!isDone) return { cluster: moved, rollout }
  return stepRollout(moved, deployment, finish(rollout, active.startedAt, clock), settings, terminationTime, clock, note)
}

// 늘리기를 먼저 보고, 늘릴 것이 없으면 줄이기를 본다. 파드 수는 모두 Terminating 을 뺀 것이라, 옛 파드를 지운 순간 자리가 난 것으로 친다
function movePods(cluster: ClusterState, deployment: string, version: number, replicas: number, settings: RolloutSettings, terminationTime: number, clock: Clock, note: Note): ClusterState {
  const old = countOfVersion(cluster, deployment, version, clock.steps)
  const updated = countOfVersion(cluster, deployment, version + 1, clock.steps)
  const { surge, unavailable } = rolloutLimits(replicas, settings)
  const total = old.count + updated.count

  const added = Math.min(replicas + surge - total, replicas - updated.count)
  if (added > 0) {
    note({ type: 'replicasChanged', deployment, version: version + 1, rollout: 'new', from: updated.count, to: updated.count + added })
    return createPods(cluster, deployment, added, version + 1)
  }
  // 배포 중에 replicas 가 새 버전의 수보다 적어졌다
  if (updated.count > replicas) {
    note({ type: 'replicasChanged', deployment, version: version + 1, rollout: 'new', from: updated.count, to: replicas })
    return removePods(cluster, deployment, updated.count - replicas, terminationTime, clock, note, { version: version + 1 })
  }

  const minReady = replicas - unavailable
  const removable = total - minReady - (updated.count - updated.ready)
  if (removable <= 0) return cluster
  const unready = Math.min(removable, old.count - old.ready)
  const ready = Math.max(0, Math.min(old.count - unready, old.ready + updated.ready - minReady))
  if (unready + ready === 0) return cluster
  note({ type: 'replicasChanged', deployment, version, rollout: 'old', from: old.count, to: old.count - unready - ready })
  const cleaned = removePods(cluster, deployment, unready, terminationTime, clock, note, { version, unready: true })
  return removePods(cleaned, deployment, ready, terminationTime, clock, note, { version })
}
