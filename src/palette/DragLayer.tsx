import { useSyncExternalStore } from 'react'
import { DragGhost } from './DragGhost'
import type { PaletteDrag } from './paletteDrag'
import './Palette.css'

// 끄는 동안의 요소를 화면 좌표(position: fixed)에 그리는 층. 요소의 가운데가 포인터에 온다(놓이는 블록의 가운데와 같은 점).
// 포인터가 움직이면 이 층만 다시 그려 transform 을 바꾼다(앱·캔버스는 다시 그리지 않는다)
export function DragLayer({ drag, name }: { drag: PaletteDrag; name: string | null }) {
  const ghost = useSyncExternalStore(drag.subscribe, drag.getGhost)
  if (!ghost || name === null) return null
  return (
    <div className="drag-layer" style={{ transform: `translate(${ghost.x}px, ${ghost.y}px)` }}>
      <DragGhost kind={ghost.kind} name={name} inserting={ghost.inserting} />
    </div>
  )
}
