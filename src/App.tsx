import type { Architecture } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { validateArchitecture } from './sim/validate'
import { Canvas } from './canvas/Canvas'
import { ProblemList } from './canvas/ProblemList'
import { Elapsed } from './loop/Elapsed'
import type { FrameSource, Visibility } from './loop/simLoop'
import { useSimLoop } from './loop/useSimLoop'
import './App.css'

type AppProps = {
  // 아키텍처는 밖에서 받을 수 있다(테스트가 고장 낸 아키텍처나 초당 요청 수를 바꾼 것을 넣는다). 앱은 기준 예시로 연다
  architecture?: Architecture
  // 계산 고리의 프레임과 탭 가림. 테스트가 넣는다. 없으면 브라우저 것
  frames?: FrameSource
  visibility?: Visibility
  // 빠르기(배). 조작은 #26 이 붙인다. 지금은 테스트·캡처가 넣는다
  speed?: number
}

// 첫 화면: 위 줄, 캔버스, 아래 조작 줄(SPEC-002 "첫 화면"). 검사를 통과하면 계산이 바로 돈다
export function App({ architecture = BASELINE_ARCHITECTURE, frames, visibility, speed }: AppProps) {
  const problems = validateArchitecture(architecture)

  return (
    <div className="app">
      <header className="app-top">
        <h1>bottleneck</h1>
        {/* 아키텍처에 이름 값이 아직 없어 기준 예시의 이름을 적는다. 응답 시간·오류율·먼저 무너진 곳은 #26 */}
        <p>기준 예시</p>
      </header>
      {problems.length > 0 ? (
        <>
          <ProblemList problems={problems} />
          <footer className="app-controls" />
        </>
      ) : (
        <LiveView architecture={architecture} frames={frames} visibility={visibility} speed={speed} />
      )}
    </div>
  )
}

// 검사를 통과한 아키텍처를 계산 고리에 올려 캔버스와 조작 줄에 잇는다
function LiveView({ architecture, frames, visibility, speed }: Required<Pick<AppProps, 'architecture'>> & Omit<AppProps, 'architecture'>) {
  const loop = useSimLoop(architecture, { frames, visibility, speed })

  return (
    <>
      <Canvas architecture={architecture} loop={loop} />
      {/* 아래 조작 줄. 트래픽·멈춤·처음부터·빠르기는 #26 이 왼쪽에 채운다 */}
      <footer className="app-controls">
        <Elapsed loop={loop} />
      </footer>
    </>
  )
}
