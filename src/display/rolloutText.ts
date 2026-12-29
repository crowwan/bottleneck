// 배포의 글자(SPEC-024 "보기"). 카드의 묶음 "배포"와 올리면 뜨는 정보가 같이 쓴다. 순수 함수
import { rolloutWords } from '../language/words/rollout'
import type { RolloutReading } from '../sim/rollout'
import { formatLength } from './format'
import { formatWhole, roundedCount } from './tipFormat'

type Running = Extract<RolloutReading, { state: 'running' }>
type Finished = Extract<RolloutReading, { state: 'finished' }>

// "새 버전 3/8"
export function updatedText({ updated, replicas }: Running): string {
  return rolloutWords().updated(formatWhole(updated), formatWhole(replicas))
}

// 묶음의 맨 위 한 줄, 진행 중: "새 버전 3/8 · Ready 6/8". ready 는 두 버전의 Ready 인 파드
export function progressText(rollout: Running, ready: number): string {
  return `${updatedText(rollout)} · Ready ${formatWhole(ready)}/${formatWhole(rollout.replicas)}`
}

// 묶음의 접힌 한 줄, 진행 중: "배포 중 · 새 버전 3/8"
export function rollingSummary(rollout: Running): string {
  return `${rolloutWords().rollingOut} · ${updatedText(rollout)}`
}

// 끝난 뒤: "배포에 1분 35초"
export function tookText({ startedAt, finishedAt }: Finished): string {
  return rolloutWords().took(formatLength(Math.round(finishedAt - startedAt)))
}

// "배포 동안 실패한 요청 약 4,200건". 적을 만큼 없으면 null
export function rolloutFailuresText(count: number): string | null {
  const rounded = roundedCount(count)
  return rounded && rolloutWords().failures(rounded)
}
