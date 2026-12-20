import { useId } from 'react'
import type { Problem } from '../sim/validate'
import { problemText } from './problemText'
import './ProblemList.css'

// 기준 예시가 검사를 통과하지 못했을 때(코드 실수) 캔버스 대신 보이는 문제 목록. 빈 화면이 되지 않게(SPEC-002)
// 요소가 무너진 것과 헷갈리지 않게 빨강을 쓰지 않고 문장으로 알린다(design.md 오버라이드 "상태 색의 쓰임")
export function ProblemList({ problems }: { problems: readonly Problem[] }) {
  const titleId = useId()
  return (
    <section className="problem-list" aria-labelledby={titleId}>
      <h2 id={titleId}>기준 예시를 그릴 수 없다</h2>
      <p>검사에서 문제가 {problems.length}개 나왔다. 기준 예시(src/sim/baseline.ts)를 고쳐야 한다.</p>
      <ul>
        {problems.map((problem, index) => (
          <li key={index}>{problemText(problem)}</li>
        ))}
      </ul>
    </section>
  )
}
