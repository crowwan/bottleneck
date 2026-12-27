import { ENTRY_OF_ZONE } from '../learn/entryOf'
import { FrameWord } from './FrameWord'
import type { RegionCode } from '../sim/architecture'
import { zoneNameOf } from '../cluster/clusterText'
import { drawnNodesOf, zoneBandLabel, zoneRoomOf, type ZoneNodes } from './zoneNodes'
import './ZoneBand.css'

// 클러스터 틀의 아래 가장자리(SPEC-016 "영역마다 노드가 몇인지의 띠"): 영역 이름 + 노드 하나에 네모 하나, 뜨는 중은 점선 네모.
// 네모는 장식이고 수는 이름에 있다. 폭에 다 들지 않으면 뒤를 "+N" 으로 줄인다
export function ZoneBand({ zones, regionCode, frameWidth }: { zones: readonly ZoneNodes[]; regionCode: RegionCode; frameWidth: number }) {
  const room = zoneRoomOf(frameWidth)
  return (
    <FrameWord entry={ENTRY_OF_ZONE} className="zone-band" label={zoneBandLabel(zones, regionCode)}>
      {zones.map((nodes) => {
        const { up, starting, more } = drawnNodesOf(nodes, room)
        return (
          <span key={nodes.zone} className="zone-band-zone">
            {zoneNameOf(regionCode, nodes.zone)}
            {Array.from({ length: up + starting }, (_, index) => (
              <i key={index} className="zone-band-node" data-testid="zone-node" data-state={index < up ? 'up' : 'starting'} />
            ))}
            {more > 0 && <span>{`+${more}`}</span>}
          </span>
        )
      })}
    </FrameWord>
  )
}
