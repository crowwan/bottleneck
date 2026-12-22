import { EdgeLabelRenderer, type Rect } from '@xyflow/react'
import { useState } from 'react'
import { createClusterHeadReader } from '../display/clusterHead'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import { ClusterFrame, ClusterFrameHead } from './ClusterFrame'

type LiveClusterFrameProps = {
  loop: SimLoop
  rect: Rect
  selected: boolean
  onSelect: (() => void) | null
}

// 도는 계산에 이은 클러스터 틀. 뷰포트에 붙는 층에 그려 밀기·확대를 따라간다. React Flow 의 요소가 아니라 고르기·끌기·네모에 끼어들지 않는다.
// ViewportPortal 이 아니라 EdgeLabelRenderer 를 쓴다: 둘 다 뷰포트에 붙지만 ViewportPortal 은 블록들 뒤에 와서 Tab 이 블록을 모두 지나야 머리에 닿는다.
// 이 층은 블록들 앞이라 머리가 먼저다. 그리는 차례(블록과 선의 뒤)는 CSS 의 z-index 가 정한다
export function LiveClusterFrame({ loop, rect, selected, onSelect }: LiveClusterFrameProps) {
  return (
    <EdgeLabelRenderer>
      <ClusterFrame rect={rect} selected={selected}>
        <LiveHead loop={loop} selected={selected} onSelect={onSelect} />
      </ClusterFrame>
    </EdgeLabelRenderer>
  )
}

// 수가 바뀔 때 머리만 다시 그린다(걸음마다도, 틀 전체도 아니다)
function LiveHead({ loop, selected, onSelect }: Omit<LiveClusterFrameProps, 'rect'>) {
  const [read] = useState(createClusterHeadReader)
  const head = useSimValue(loop, (result) => read({ current: loop.getArchitecture(), stepped: loop.getSteppedArchitecture() }, result))
  return head && <ClusterFrameHead head={head} selected={selected} onSelect={onSelect} />
}
