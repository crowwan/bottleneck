import { formatElapsed } from '../display/format'
import type { OutageMark } from './graphData'

// 장애의 표시에 쓰는 글자(SPEC-020 "보기"의 그래프 띠). 새 글자는 여기에만 둔다

// 구간 위에 늘 보이는 글자
export const OUTAGE_WORD = '장애'
// 세로선들의 묶음의 이름(읽히기만 한다)
export const OUTAGE_MARKS_LABEL = '장애의 시각'

const NAMES: Record<OutageMark['kind'], string> = { judged: '판정', moved: '다 넘어감', healthy: '다시 건강함', returned: '다 돌아옴' }

// 세로선 하나에 뜨는 한 줄: "판정 2:30 — 상태 확인이 3번 실패". marks 는 같은 시각의 것들(하나 이상).
// 서로 다른 일이 겹치면 이름만 나란히 적는다(까닭까지 적으면 폭 390 에서 한 줄에 들지 않는다)
export function outageMarkText(marks: readonly OutageMark[]): string {
  const names = [...new Set(marks.map(({ kind }) => NAMES[kind]))]
  const text = `${names.join(' · ')} ${formatElapsed(marks[0].at)}`
  return names.length === 1 ? `${text} — ${reasonOf(marks[0])}` : text
}

function reasonOf(mark: OutageMark): string {
  if (mark.kind === 'judged') return `상태 확인이 ${mark.checks}번 실패`
  if (mark.kind === 'healthy') return `상태 확인이 ${mark.checks}번 성공`
  return 'DNS 캐시가 모두 끝남'
}
