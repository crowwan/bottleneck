import { formatElapsed } from '../display/format'
import type { BehindTime } from './graphData'

// 띠의 머리에 적는 못 따라간 동안의 길이(SPEC-008): "못 따라간 동안 1:45 · 앞 시험 3:00".
// 앞 시험에 못 따라간 동안이 없었으면 "앞 시험 0:00" 이다("앞 시험 없음"은 앞 시험을 하지 않은 것으로 읽힌다)
export function behindTimeText({ now, previous }: BehindTime): string {
  const text = `못 따라간 동안 ${now > 0 ? lengthText(now) : '없음'}`
  return previous === null ? text : `${text} · 앞 시험 ${lengthText(previous)}`
}

// 1초가 안 되는 길이는 0:01 로 올려, 없던 것과 가른다
function lengthText(seconds: number): string {
  return formatElapsed(seconds > 0 ? Math.max(1, seconds) : 0)
}
