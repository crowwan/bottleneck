import type { PointerEvent } from 'react'
import { KINDS, type Kind } from '../sim/architecture'
import { KindButton } from './KindButton'
import './Palette.css'

type PaletteProps = {
  // 종류를 누르거나 Enter(캔버스에 보이는 곳의 가운데에 놓기)
  onPick(kind: Kind): void
  // 종류에서 포인터를 누름(끌어다 놓기의 시작)
  onDragStart?(kind: Kind, event: PointerEvent<HTMLButtonElement>): void
  // 지금 끄는 종류
  dragging?: Kind | null
  canUndo: boolean
  canRedo: boolean
  onUndo(): void
  onRedo(): void
}

// 놓기 줄(SPEC-003 "화면 틀"): 왼쪽 --rail-w 폭. 종류 일곱 개를 그림과 이름으로 세로로, 맨 아래 되돌리기·다시 하기.
// 길이가 화면보다 길면 줄만 세로로 스크롤한다
export function Palette({ onPick, onDragStart, dragging, canUndo, canRedo, onUndo, onRedo }: PaletteProps) {
  return (
    <div className="palette">
      <div className="palette-kinds" role="group" aria-label="요소 놓기">
        {KINDS.map((kind) => (
          <KindButton
            key={kind}
            kind={kind}
            dragging={dragging === kind}
            onClick={() => onPick(kind)}
            onPointerDown={onDragStart && ((event) => onDragStart(kind, event))}
          />
        ))}
      </div>
      <div className="palette-history">
        <HistoryButton label="되돌리기" path={UNDO} disabled={!canUndo} onClick={onUndo} />
        <HistoryButton label="다시 하기" path={REDO} disabled={!canRedo} onClick={onRedo} />
      </div>
    </div>
  )
}

// 되돌리기·다시 하기 그림(좌표 24×24): 꺾여 돌아가는 화살표. 다시 하기는 좌우를 뒤집은 것
const UNDO = 'M8 4L3 9l5 5M3 9h11a5.5 5.5 0 0 1 0 11h-4'
const REDO = 'M16 4l5 5-5 5M21 9H10a5.5 5.5 0 0 0 0 11h4'

// 그림만 있는 단추. 이름은 aria-label, 포인터를 올리면 같은 글자가 뜬다(title)
function HistoryButton({ label, path, disabled, onClick }: { label: string; path: string; disabled: boolean; onClick(): void }) {
  return (
    <button type="button" className="history-button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={path} />
      </svg>
    </button>
  )
}
