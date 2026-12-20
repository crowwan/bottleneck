import { useMemo, useState, type ReactNode } from 'react'
import type { Architecture } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { validateArchitecture } from './sim/validate'
import { Canvas } from './canvas/Canvas'
import { ProblemList } from './canvas/ProblemList'
import { TimeControls } from './controls/TimeControls'
import { TrafficControl } from './controls/TrafficControl'
import { sliderMax, sourcesOf, withTraffic } from './controls/traffic'
import { Elapsed } from './loop/Elapsed'
import type { FrameSource, Visibility } from './loop/simLoop'
import { useSimLoop } from './loop/useSimLoop'
import { Summary } from './summary/Summary'
import './App.css'

type AppProps = {
  // 아키텍처는 밖에서 받을 수 있다(테스트가 고장 낸 아키텍처를 넣는다). 앱은 기준 예시로 연다
  architecture?: Architecture
  // 계산 고리의 프레임과 탭 가림. 테스트가 넣는다. 없으면 브라우저 것
  frames?: FrameSource
  visibility?: Visibility
}

// 첫 화면: 위 줄, 캔버스, 아래 조작 줄(SPEC-002 "첫 화면"). 검사를 통과하면 계산이 바로 돈다.
// 통과하지 못하면 캔버스 대신 문제 목록만 보인다. 돌 계산이 없으므로 요약과 조작 줄은 두지 않는다
export function App({ architecture = BASELINE_ARCHITECTURE, frames, visibility }: AppProps) {
  const problems = validateArchitecture(architecture)

  if (problems.length > 0) {
    return (
      <div className="app">
        <AppTop />
        <ProblemList problems={problems} />
      </div>
    )
  }
  return <LiveView initial={architecture} frames={frames} visibility={visibility} />
}

// 위 줄: 왼쪽에 앱 이름과 아키텍처 이름, 오른쪽에 요약(children)
function AppTop({ children }: { children?: ReactNode }) {
  return (
    <header className="app-top">
      <h1>bottleneck</h1>
      {/* 아키텍처에 이름 값이 아직 없어 기준 예시의 이름을 적는다 */}
      <p>기준 예시</p>
      {children}
    </header>
  )
}

type LiveViewProps = {
  initial: Architecture
  frames?: FrameSource
  visibility?: Visibility
}

// 검사를 통과한 아키텍처를 계산 고리에 올려 위 줄·캔버스·조작 줄에 잇는다.
// 트래픽을 바꾸면 새 아키텍처 객체를 고리에 넘긴다(다음 걸음부터 새 값, 대기열과 시각은 이어진다)
function LiveView({ initial, frames, visibility }: LiveViewProps) {
  const [architecture, setArchitecture] = useState(initial)
  const [running, setRunning] = useState(true)
  const [speed, setSpeed] = useState(1)
  const loop = useSimLoop(architecture, { frames, visibility, speed, running })
  // 슬라이더의 처음 끝은 처음 값의 4배
  const initialMax = useMemo(() => new Map(sourcesOf(initial).map((source) => [source.id, sliderMax(source.requestsPerSecond)])), [initial])

  return (
    <div className="app">
      <AppTop>
        <Summary loop={loop} />
      </AppTop>
      <Canvas architecture={architecture} loop={loop} />
      <footer className="app-controls">
        {sourcesOf(architecture).map((source) => (
          <TrafficControl
            key={source.id}
            name={source.name}
            value={source.requestsPerSecond}
            initialMax={initialMax.get(source.id) ?? sliderMax(source.requestsPerSecond)}
            onChange={(value) => setArchitecture((current) => withTraffic(current, source.id, value))}
          />
        ))}
        <TimeControls running={running} onRunningChange={setRunning} onReset={() => loop.reset()} speed={speed} onSpeedChange={setSpeed} />
        <Elapsed loop={loop} />
      </footer>
    </div>
  )
}
