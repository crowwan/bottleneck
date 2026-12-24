import type { BehindTime } from './graphData'

const NBSP = '\u00a0' // 줄이 바뀌면 "앞 시험"의 앞에서만

// 요소 그래프 아래에 적는 못 따라간 동안의 길이(SPEC-008, 적는 꼴은 SPEC-014): "못 따라간 동안 1분 45초 · 앞 시험 3분".
// 앞 시험에 못 따라간 동안이 없었으면 "앞 시험 0초" 다("앞 시험 없음"은 앞 시험을 하지 않은 것으로 읽힌다)
export function behindTimeText({ now, previous }: BehindTime): string {
  const text = `못 따라간 동안 ${now > 0 ? lengthText(now) : '없음'}`
  return previous === null ? text : `${text} · 앞${NBSP}시험${NBSP}${lengthText(previous)}`
}

// 1초가 안 되는 길이는 1초로 올려, 없던 것과 가른다
function lengthText(length: number): string {
  const whole = length > 0 ? Math.max(1, Math.floor(length)) : 0
  const [minutes, seconds] = [Math.floor(whole / 60), whole % 60]
  if (minutes === 0) return `${seconds}초`
  return seconds === 0 ? `${minutes}분` : `${minutes}분${NBSP}${seconds}초`
}
