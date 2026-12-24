import { memo } from 'react'
import { DIAGRAM_FRAME_NAMES, type DiagramFrame, type DiagramFrameKind } from './diagramRects'
import './DiagramFrames.css'

// 구성도의 틀(SPEC-016): 블록 · 연결 선 · 클러스터 틀 뒤의 네모와 왼쪽 위 이름표. 고를 수 없고 포인터를 받지 않아 캔버스의 빈 곳과 같다.
// 색 없이 선의 종류로 갈린다: 리전은 긴 점선, VPC 는 실선, 서브넷은 선 없는 옅은 면(DiagramFrames.css)
type DiagramFramesProps = {
  frames: readonly DiagramFrame[]
  homes: readonly DiagramFrameKind[] // 끌고 있는 것이 들 틀. 파랗게 된다
}

export const DiagramFrames = memo(function DiagramFrames({ frames, homes }: DiagramFramesProps) {
  return frames.map(({ kind, rect }) => (
    <div key={kind} className="diagram-frame" data-kind={kind} data-home={homes.includes(kind) || undefined} style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
      {/* CSS 의 점선은 길이를 정할 수 없어 SVG 로 그린다 */}
      {(kind === 'region' || kind === 'vpc') && (
        <svg className="diagram-frame-line" aria-hidden="true">
          <rect width="100%" height="100%" />
        </svg>
      )}
      <span className="diagram-frame-name">{DIAGRAM_FRAME_NAMES[kind]}</span>
    </div>
  ))
})
