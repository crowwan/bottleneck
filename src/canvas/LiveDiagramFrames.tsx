import type { ComponentProps } from 'react'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import { DiagramFrames } from './DiagramFrames'

type LiveDiagramFramesProps = Omit<ComponentProps<typeof DiagramFrames>, 'region' | 'outage'> & { loop: SimLoop; region: string }

// 도는 계산에 이은 구성도 틀. 계산에서 읽는 것은 장애 중인가 하나라 장애가 시작하고 끝날 때만 다시 그린다(SPEC-020)
export function LiveDiagramFrames({ loop, region, ...frames }: LiveDiagramFramesProps) {
  const outage = useSimValue(loop, ({ outages }) => outages.has(region))
  return <DiagramFrames {...frames} region={region} outage={outage} />
}
