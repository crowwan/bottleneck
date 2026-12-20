import type { Architecture } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { validateArchitecture } from './sim/validate'
import { Canvas } from './canvas/Canvas'
import { ProblemList } from './canvas/ProblemList'
import { frozenBlock } from './canvas/toFlow'
import './App.css'

// 첫 화면: 위 줄, 캔버스, 아래 조작 줄(SPEC-002 "첫 화면").
// 아키텍처는 밖에서 받을 수 있다(테스트가 고장 낸 아키텍처를 넣는다). 앱은 기준 예시로 연다
export function App({ architecture = BASELINE_ARCHITECTURE }: { architecture?: Architecture }) {
  const problems = validateArchitecture(architecture)

  return (
    <div className="app">
      <header className="app-top">
        <h1>bottleneck</h1>
        {/* 아키텍처에 이름 값이 아직 없어 기준 예시의 이름을 적는다. 응답 시간·오류율·먼저 무너진 곳은 #26 */}
        <p>기준 예시</p>
      </header>
      {problems.length > 0 ? (
        <ProblemList problems={problems} />
      ) : (
        <Canvas architecture={architecture} blockOf={frozenBlock} />
      )}
      {/* 아래 조작 줄(트래픽·시간)의 자리. 내용은 #26 */}
      <div className="app-controls" />
    </div>
  )
}
