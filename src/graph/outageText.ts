import { formatElapsed } from '../display/format'
import { graphWords } from '../language/words/graph'
import type { OutageMark } from './graphData'

// 장애의 표시에 쓰는 글자(SPEC-020 "보기"의 그래프 띠)

// 세로선 하나에 뜨는 한 줄: "판정 2:30 — 상태 확인이 3번 실패". marks 는 같은 시각의 것들(하나 이상).
// 서로 다른 일이 겹치면 이름만 나란히 적는다(까닭까지 적으면 폭 390 에서 한 줄에 들지 않는다)
export function outageMarkText(marks: readonly OutageMark[]): string {
  const names = [...new Set(marks.map(({ kind }) => graphWords().marks[kind]))]
  const text = `${names.join(' · ')} ${formatElapsed(marks[0].at)}`
  return names.length === 1 ? `${text} — ${reasonOf(marks[0])}` : text
}

function reasonOf(mark: OutageMark): string {
  const words = graphWords()
  if (mark.kind === 'judged') return words.checksFailed(mark.checks)
  if (mark.kind === 'healthy') return words.checksPassed(mark.checks)
  return words.dnsExpired
}
