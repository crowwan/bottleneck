import { memo, type ReactNode } from 'react'
import { useLanguage } from '../language/useLanguage'
import { elementWords } from '../language/words/element'
import { ENTRY_OF_FRAME, ENTRY_OF_ZONE } from '../learn/entryOf'
import { diagramFrameNameOf } from '../display/frameNames'
import type { DiagramFrame, DiagramFrameKind } from '../frames/diagramRects'
import { withOutage } from '../region/regionText'
import { FrameWord } from './FrameWord'
import type { RegionCode } from '../sim/architecture'
import { zonesTextOf } from './zoneNodes'
import './DiagramFrames.css'

// 리전 하나의 구성도 틀(SPEC-016, 리전이 여럿이면 저마다 하나씩 SPEC-018): 블록 · 연결 선 · 클러스터 틀 뒤의 네모와 왼쪽 위 이름표. 포인터를 받지 않아 캔버스의 빈 곳과 같다. 이름표만 받아 뜻 한 줄을 띄우고, 리전의 이름표는 누르면 그 리전을 고른다(SPEC-018).
// 색 없이 선의 종류로 갈린다: 리전은 긴 점선, VPC 는 실선, 서브넷은 선 없는 옅은 면(DiagramFrames.css)
type DiagramFramesProps = {
  frames: readonly DiagramFrame[]
  regionCode: RegionCode // 이름표와 가용 영역이 읽는 리전
  regionName: string | null // 리전의 이름표에 붙는 이름. 리전이 하나면 없다
  homes?: readonly DiagramFrameKind[] // 끌고 있는 것이 들 틀. 파랗게 된다
  region?: string // 리전의 id. 캔버스가 그 리전의 이름표를 찾는 데 쓴다(Canvas 의 frameButton)
  selected?: boolean // 이 리전을 골랐는가
  onSelect?(): void // 리전의 이름표를 누름. 없으면(보기만 하는 좁은 화면) 고를 수 없다
  outage?: boolean // 이 리전이 장애 중인가(SPEC-020). 리전의 선과 이름표가 빨강이고 이름표 끝에 "장애"가 붙는다
  copy?: ReactNode // 리전의 이름표 곁의 복제 단추(RegionCopy)
}

export const DiagramFrames = memo(function DiagramFrames({ frames, regionCode, regionName, homes = [], region, selected = false, onSelect, outage = false, copy }: DiagramFramesProps) {
  useLanguage() // memo 안이라 스스로 구독한다
  return frames.map(({ kind, rect }) => {
    const isRegion = kind === 'region'
    const stopped = isRegion && outage
    const frameName = diagramFrameNameOf(kind, regionCode, regionName)
    const name = stopped ? withOutage(frameName) : frameName
    return (
      <div key={kind} className="diagram-frame" data-kind={kind} data-region={isRegion ? region : undefined} data-selected={(isRegion && selected) || undefined} data-outage={stopped || undefined} data-home={homes.includes(kind) || undefined} style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
        {/* CSS 의 점선은 길이를 정할 수 없어 SVG 로 그린다 */}
        {(kind === 'region' || kind === 'vpc') && (
          <svg className="diagram-frame-line" aria-hidden="true">
            <rect width="100%" height="100%" />
          </svg>
        )}
        <FrameWord entry={ENTRY_OF_FRAME[kind]} label={isRegion && selected ? `${name}, ${elementWords().picked}` : undefined} onPick={isRegion ? onSelect : undefined}>
          {name}
        </FrameWord>
        {isRegion && copy}
        {kind === 'vpc' && (
          <FrameWord entry={ENTRY_OF_ZONE} className="diagram-frame-zones">
            {zonesTextOf(regionCode)}
          </FrameWord>
        )}
      </div>
    )
  })
})
