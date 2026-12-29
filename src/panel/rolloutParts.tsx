import type { GraphHistory } from '../graph/history'
import type { SimLoop } from '../loop/simLoop'
import { LiveRolloutButton } from './LiveRolloutButton'
import { LiveRolloutStatus, LiveRolloutSummary } from './LiveRolloutText'
import type { RolloutParts } from './PanelLines'

// 고른 Deployment 의 묶음 "배포"를 도는 계산에 잇는다
export function rolloutPartsOf(loop: SimLoop, history: GraphHistory, elementId: string): RolloutParts {
  return {
    status: <LiveRolloutStatus loop={loop} history={history} elementId={elementId} />,
    summary: (settings) => <LiveRolloutSummary loop={loop} elementId={elementId} settings={settings} />,
    button: <LiveRolloutButton loop={loop} elementId={elementId} />,
  }
}
