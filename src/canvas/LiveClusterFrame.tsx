import { EdgeLabelRenderer, type Rect } from '@xyflow/react'
import { useState } from 'react'
import { createClusterHeadReader } from '../display/clusterHead'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { SimLoop } from '../loop/simLoop'
import type { Region } from '../sim/architecture'
import { useSimValue } from '../loop/useSimLoop'
import { ClusterFrame, ClusterFrameHead } from './ClusterFrame'
import { ZoneBand } from './ZoneBand'
import { createZoneNodesReader } from './zoneNodes'

type LiveClusterFrameProps = {
  loop: SimLoop
  rect: Rect
  region: Region // 이 클러스터가 있는 리전(SPEC-018)
  regionName: string | null // 리전이 둘 이상이면 읽히는 이름에 드는 리전
  pickedId: string | null // 고른 요소. 멈춘 동안 놓은 Deployment 를 고르면 클러스터 칸과 같은 모습을 센다(shownCluster.ts)
  selected: boolean
  onSelect: (() => void) | null
  onEnter?(): void
}

// 도는 계산에 이은 클러스터 틀. 뷰포트에 붙는 층에 그려 밀기·확대를 따라간다. React Flow 의 요소가 아니라 고르기·끌기·네모에 끼어들지 않는다.
// ViewportPortal 이 아니라 EdgeLabelRenderer 를 쓴다: 둘 다 뷰포트에 붙지만 ViewportPortal 은 블록들 뒤에 와서 Tab 이 블록을 모두 지나야 머리에 닿는다.
// 이 층은 블록들 앞이라 머리가 먼저다. 그리는 차례(블록과 선의 뒤)는 CSS 의 z-index 가 정한다
export function LiveClusterFrame({ loop, rect, region, regionName, pickedId, selected, onSelect, onEnter }: LiveClusterFrameProps) {
  return (
    <EdgeLabelRenderer>
      <ClusterFrame rect={rect} region={region.id} several={regionName !== null} selected={selected}>
        <LiveHead loop={loop} region={region} regionName={regionName} pickedId={pickedId} selected={selected} onSelect={onSelect} onEnter={onEnter} />
        <LiveZones loop={loop} region={region} pickedId={pickedId} frameWidth={rect.width} />
      </ClusterFrame>
    </EdgeLabelRenderer>
  )
}

// 수가 바뀔 때 머리만 다시 그린다(걸음마다도, 틀 전체도 아니다)
function LiveHead({ loop, region, regionName, pickedId, selected, onSelect, onEnter }: Omit<LiveClusterFrameProps, 'rect'>) {
  const [read] = useState(createClusterHeadReader)
  const head = useSimValue(loop, (result) => read(pickedId, clusterArchitecturesOf(loop, region.id), result))
  return head && <ClusterFrameHead head={head} regionName={regionName} selected={selected} onSelect={onSelect} onEnter={onEnter} />
}

function LiveZones({ loop, region, pickedId, frameWidth }: Pick<LiveClusterFrameProps, 'loop' | 'region' | 'pickedId'> & { frameWidth: number }) {
  const [read] = useState(createZoneNodesReader)
  const zones = useSimValue(loop, (result) => read(pickedId, clusterArchitecturesOf(loop, region.id), result))
  return zones && <ZoneBand zones={zones} regionCode={region.code} frameWidth={frameWidth} />
}
