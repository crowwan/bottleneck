// 클러스터 틀의 영역 띠(SPEC-016): 가용 영역마다 노드가 몇인가. 영역은 노드의 번호로 구한다(zoneOf, SPEC-012). React 를 모르는 순수 함수
import { zoneNameOf, zoneOf, ZONES, type Zone } from '../cluster/clusterText'
import { formatWhole } from '../display/tipFormat'
import { createShownClusterReader, type ClusterArchitectures } from '../display/shownCluster'
import { clusterWords } from '../language/words/cluster'
import { frameWords } from '../language/words/frames'
import type { RegionCode } from '../sim/architecture'
import type { ClusterResult } from '../sim/cluster'
import type { SimResult } from '../sim/step'

export type ZoneNodes = { readonly zone: Zone; readonly up: number; readonly starting: number }

// VPC 의 이름표 옆: "가용 영역 2a · 2b · 2c"
export function zonesTextOf(code: RegionCode): string {
  return frameWords().zones(ZONES.map((zone) => zoneNameOf(code, zone)).join(' · '))
}

export function zoneNodesOf(nodes: ReadonlyArray<Pick<ClusterResult['nodes'][number], 'number' | 'up'>>): readonly ZoneNodes[] {
  return ZONES.map((zone) => {
    const inside = nodes.filter(({ number }) => zoneOf(number) === zone)
    const up = inside.filter((node) => node.up).length
    return { zone, up, starting: inside.length - up }
  })
}

// 읽히는 이름: "가용 영역마다의 노드: 2a 1 뜨는 중 1, 2b 1, 2c 0"
export function zoneBandLabel(zones: readonly ZoneNodes[], code: RegionCode): string {
  const words = clusterWords()
  const counts = zones.map(({ zone, up, starting }) => `${zoneNameOf(code, zone)} ${formatWhole(up)}${starting > 0 ? words.zoneStarting(formatWhole(starting)) : ''}`)
  return words.zoneNodes(counts.join(', '))
}

// 자리를 JS 가 구하므로 값으로 갖는다. 토큰과 맞는지는 src/styles/tokens.test.ts 가 본다
export const ZONE_NODE = 8 // --zone-node
export const ZONE_NODE_GAP = 2 // --gauge-cell-gap
export const ZONE_GAP = 8 // --space-stack: 영역과 영역 사이
export const ZONE_EDGE = 12 // --space-stack + --space-stack-tight: 틀의 선과 띠의 글자 사이(FrameWord.css)
const ZONE_NAME_W = 18 // "2a" 와 네모 사이까지
const MORE_NODES = 2 // "+33" 이 차지하는 네모의 수

// 폭이 이만한 틀에서 영역 하나에 드는 네모의 수
export function zoneRoomOf(frameWidth: number): number {
  const zone = (frameWidth - 2 * ZONE_EDGE - (ZONES.length - 1) * ZONE_GAP) / ZONES.length
  return Math.floor((zone - ZONE_NAME_W) / (ZONE_NODE + ZONE_NODE_GAP))
}

// 그릴 네모와, 다 들지 않으면 나머지 "+N"
export function drawnNodesOf({ up, starting }: ZoneNodes, room: number): { up: number; starting: number; more: number } {
  if (up + starting <= room) return { up, starting, more: 0 }
  const drawn = room - MORE_NODES
  const drawnUp = Math.min(up, drawn)
  return { up: drawnUp, starting: drawn - drawnUp, more: up + starting - drawn }
}

// 도는 계산에서 읽는다. 보일 모습은 틀의 머리와 같은 것이고(shownCluster.ts), 수가 그대로면 앞의 것을 그대로 준다(걸음마다 다시 그리지 않게)
export function createZoneNodesReader(): (pickedId: string | null, architectures: ClusterArchitectures, result: SimResult) => readonly ZoneNodes[] | null {
  const readShown = createShownClusterReader()
  let last: readonly ZoneNodes[] | null = null
  return (pickedId, architectures, result) => {
    const shown = readShown(pickedId, architectures, result)
    if (shown === null) return null
    const next = zoneNodesOf(shown.cluster.nodes)
    if (last === null || next.some(({ up, starting }, index) => up !== last?.[index].up || starting !== last[index].starting)) last = next
    return last
  }
}
