import type { MouseEvent, PointerEvent } from 'react'
import { BOOK_PATH } from '../learn/bookPath'
import { LanguageButton } from '../language/LanguageButton'
import { paletteWords } from '../language/words/palette'
import { KINDS, type Kind } from '../sim/architecture'
import { KindButton } from './KindButton'
import './Palette.css'

type PaletteProps = {
  // 종류를 누르거나 Enter(캔버스에 보이는 곳의 가운데에 놓기). 없으면 종류를 놓을 수 없다(꺼진 단추, 문제 목록 화면)
  onPick?(kind: Kind): void
  // 종류에서 포인터를 누름(끌어다 놓기의 시작)
  onDragStart?(kind: Kind, event: PointerEvent<HTMLButtonElement>): void
  // 지금 끄는 종류
  dragging?: Kind | null
  canUndo: boolean
  canRedo: boolean
  onUndo(): void
  onRedo(): void
  // 종류 단추에 숫자 키 1~8 을 보인다(SPEC-009). 차례는 줄 그대로다
  showDigits?: boolean
  // ? 위의 알아보기 단추를 누름(SPEC-011). ? 처럼 부르기 전에 단추가 포커스를 받는다. 없으면 단추가 없다
  onShowLearn?(): void
  // ? 위의 언어 단추를 누름(SPEC-021). 없으면 단추가 없다(한국어만 여는 빌드)
  onSwitchLanguage?(): void
  // 맨 아래 ? 단추를 누름(단축키 목록). 부르기 전에 단추가 포커스를 받는다. 없으면 단추가 없다
  onShowShortcuts?(): void
}

// 놓기 줄: 놓기 조각의 안(SPEC-014 "화면 틀", 폭 --rail-w). 종류 여덟 개를 그림과 이름으로 세로로, 맨 아래 되돌리기·다시 하기·알아보기(SPEC-011)·언어(SPEC-021)와 ?(단축키, SPEC-009).
// 길이가 화면보다 길면 종류만 세로로 스크롤한다
export function Palette({ onPick, onDragStart, dragging, canUndo, canRedo, onUndo, onRedo, showDigits = false, onShowLearn, onSwitchLanguage, onShowShortcuts }: PaletteProps) {
  const words = paletteWords()
  return (
    <div className="palette">
      <div className="palette-kinds" role="group" aria-label={words.kinds}>
        {KINDS.map((kind, index) => (
          <KindButton
            key={kind}
            kind={kind}
            dragging={dragging === kind}
            digit={showDigits ? index + 1 : undefined}
            disabled={onPick === undefined}
            onClick={() => onPick?.(kind)}
            onPointerDown={onDragStart && ((event) => onDragStart(kind, event))}
          />
        ))}
      </div>
      <div className="palette-tools">
        <ToolButton label={words.undo} path={UNDO} disabled={!canUndo} onClick={onUndo} />
        <ToolButton label={words.redo} path={REDO} disabled={!canRedo} onClick={onRedo} />
        {onShowLearn && <ToolButton label={words.learn} path={BOOK_PATH} onClick={onShowLearn} focusOnClick />}
        {onSwitchLanguage && <LanguageButton className="tool-button" onSwitch={onSwitchLanguage} />}
        {onShowShortcuts && <ToolButton label={words.shortcuts} path={HELP} onClick={onShowShortcuts} focusOnClick />}
      </div>
    </div>
  )
}

// 되돌리기·다시 하기 그림(좌표 24×24): 꺾여 돌아가는 화살표. 다시 하기는 좌우를 뒤집은 것
const UNDO = 'M8 4L3 9l5 5M3 9h11a5.5 5.5 0 0 1 0 11h-4'
const REDO = 'M16 4l5 5-5 5M21 9H10a5.5 5.5 0 0 0 0 11h4'
// 물음표(같은 좌표). 아래 점은 길이가 거의 없는 선이라 둥근 끝이 점으로 보인다
const HELP = 'M8 8.5a4 4 0 1 1 6 3.5c-1.3.8-2 1.6-2 3M12 19.5v.01'

// 그림만 있는 단추. 이름은 aria-label, 포인터를 올리면 같은 글자가 뜬다(title)
// focusOnClick: 누르면 먼저 포커스를 받는다. 창을 여는 단추는 닫힌 창이 포커스를 여기로 돌려주는데, Safari 는 누른 단추에 포커스를 주지 않는다
function ToolButton({ label, path, disabled, onClick, focusOnClick = false }: { label: string; path: string; disabled?: boolean; onClick(): void; focusOnClick?: boolean }) {
  function onButtonClick(event: MouseEvent<HTMLButtonElement>): void {
    if (focusOnClick) event.currentTarget.focus()
    onClick()
  }
  return (
    <button type="button" className="tool-button" aria-label={label} title={label} disabled={disabled} onClick={onButtonClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={path} />
      </svg>
    </button>
  )
}
