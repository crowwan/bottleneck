import type { Architecture } from '../sim/architecture'
import { THUMB_VIEW, thumbnailOf } from './thumbnail'
import './Doc.css'

// 예시 작은 그림: 요소 자리를 줄인 네모와 연결 선(SPEC-004). 장식이라 보조 기술에서 숨긴다(이름은 줄이 가진다).
// 요소가 없으면 빈 칸. 예시 줄과 방금 것 줄이 같이 쓴다
export function ArchitectureThumb({ architecture }: { architecture: Architecture }) {
  const { boxes, lines } = thumbnailOf(architecture)
  return (
    <svg className="doc-thumb" viewBox={`0 0 ${THUMB_VIEW.width} ${THUMB_VIEW.height}`} aria-hidden="true" focusable="false">
      {lines.map((line) => (
        <line key={line.id} className="doc-thumb-line" x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />
      ))}
      {boxes.map((box) => (
        <rect key={box.id} className="doc-thumb-box" x={box.x} y={box.y} width={box.width} height={box.height} />
      ))}
    </svg>
  )
}
