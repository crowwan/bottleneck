import { memo } from 'react'
import { ENTRY_OF_FRAME, ENTRY_OF_ZONE } from '../learn/entryOf'
import { diagramFrameNameOf, type DiagramFrame, type DiagramFrameKind } from '../frames/diagramRects'
import { FrameWord } from './FrameWord'
import type { RegionCode } from '../sim/architecture'
import { zonesTextOf } from './zoneNodes'
import './DiagramFrames.css'

// 리전 하나의 구성도 틀(SPEC-016, 리전이 여럿이면 저마다 하나씩 SPEC-018): 블록 · 연결 선 · 클러스터 틀 뒤의 네모와 왼쪽 위 이름표. 고를 수 없고 포인터를 받지 않아 캔버스의 빈 곳과 같다(이름표만 받아 뜻 한 줄을 띄운다).
// 색 없이 선의 종류로 갈린다: 리전은 긴 점선, VPC 는 실선, 서브넷은 선 없는 옅은 면(DiagramFrames.css)
type DiagramFramesProps = {
  frames: readonly DiagramFrame[]
  regionCode: RegionCode // 이름표와 가용 영역이 읽는 리전
  regionName: string | null // 리전의 이름표에 붙는 이름. 리전이 하나면 없다
  homes?: readonly DiagramFrameKind[] // 끌고 있는 것이 들 틀. 파랗게 된다
}

export const DiagramFrames = memo(function DiagramFrames({ frames, regionCode, regionName, homes = [] }: DiagramFramesProps) {
  return frames.map(({ kind, rect }) => (
    <div key={kind} className="diagram-frame" data-kind={kind} data-home={homes.includes(kind) || undefined} style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
      {/* CSS 의 점선은 길이를 정할 수 없어 SVG 로 그린다 */}
      {(kind === 'region' || kind === 'vpc') && (
        <svg className="diagram-frame-line" aria-hidden="true">
          <rect width="100%" height="100%" />
        </svg>
      )}
      <FrameWord entry={ENTRY_OF_FRAME[kind]}>{diagramFrameNameOf(kind, regionCode, regionName)}</FrameWord>
      {kind === 'vpc' && (
        <FrameWord entry={ENTRY_OF_ZONE} className="diagram-frame-zones">
          {zonesTextOf(regionCode)}
        </FrameWord>
      )}
    </div>
  ))
})
