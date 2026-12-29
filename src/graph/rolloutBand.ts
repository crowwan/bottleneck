// 고른 Deployment 의 그래프에 깔 배포의 구간과 적어 둔 시작(SPEC-024 "보기"). 순수 함수
import type { SimElement } from '../sim/architecture'
import type { RolloutData } from './graphData'
import type { RolloutRecord } from './rolloutRecords'

// 적어 둔 시작(초). 배포를 켠 Deployment 가 아니면 null
export function plannedStartOf(picked: SimElement): number | null {
  if (picked.kind !== 'compute') return null
  const { rollout } = picked.settings
  return rollout?.enabled ? rollout.start : null
}

// now 는 기록의 마지막 시각, 0 이면 아직 돌지 않았다. 적어 둔 시작은 그 시각이 올 때까지 보인다: 열자마자 도는 앱이라, 돌자마자 지우면 볼 틈이 없다
export function rolloutDataOf(records: readonly RolloutRecord[], start: number | null, now: number): RolloutData | undefined {
  const planned = start !== null && (now === 0 || now < start) ? start : null
  if (records.length === 0 && planned === null) return undefined
  return { spans: records.map(({ from, to }) => ({ from, to })), planned }
}
