// 배포의 기록(SPEC-024 "보기"): 카드의 그래프에 깔 구간과, 배포 동안 실패한 요청의 수. 순수 함수
import type { ElementResult } from '../sim/step'

export type RolloutRecord = {
  readonly from: number // 시작한 시각(초)
  readonly to: number // 끝난 시각, 진행 중이면 마지막 점의 시각
  readonly failed: number // 그 사이에 거절되거나 타임아웃된 요청의 수(어림)
}

// 점 하나를 넣을 때의 기록. before 는 앞 점의 시각이고, 그 뒤로 at 까지 가운데 배포와 겹치는 만큼만 센다.
// 축을 벗어난 것은 버리되, 마지막 것은 카드가 다음 배포까지 읽으므로 남긴다
export function withRollout(records: readonly RolloutRecord[], { rollout, rejected, timedOut }: ElementResult, before: number, at: number, oldest: number): readonly RolloutRecord[] {
  if (rollout === null) return records
  const from = rollout.startedAt
  const to = rollout.state === 'running' ? at : rollout.finishedAt
  const last = records.at(-1)
  const known = last?.from === from ? last : null
  if (known !== null && known.to === to) return records // 끝난 지 오래다
  const seconds = Math.max(0, Math.min(at, to) - Math.max(before, from))
  const added = { from, to, failed: (known?.failed ?? 0) + (rejected + timedOut) * seconds }
  return [...(known === null ? records : records.slice(0, -1)).filter((record) => record.to > oldest), added]
}
