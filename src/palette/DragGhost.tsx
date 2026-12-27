import { KindIcon } from '../element/KindIcon'
import type { Kind } from '../sim/architecture'
import './Palette.css'

// 놓기 줄에서 끄는 동안 포인터를 따라다니는 요소 모양(SPEC-003 "요소 놓기"). 블록과 같은 크기에 종류 그림과 놓일 이름.
// 놓으면 연결에 끼워지는 자리(inserting)에서는 옅어져 밑의 파란 길이 비친다(SPEC-015).
// 자리(포인터)는 놓는 쪽이 transform 으로 준다. 포인터를 가로막지 않고, 장식이라 보조 기술에서 숨긴다
export function DragGhost({ kind, name, inserting = false }: { kind: Kind; name: string; inserting?: boolean }) {
  return (
    <div className="drag-ghost" data-kind={kind} data-inserting={inserting || undefined} aria-hidden="true">
      <KindIcon kind={kind} />
      <span>{name}</span>
    </div>
  )
}
