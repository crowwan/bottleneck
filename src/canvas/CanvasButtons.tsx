import type { MouseEvent } from 'react'
import { LEARN_TITLE } from '../learn/learnText'
import { EnterIcon } from '../inside/EnterButton'
import { LEAVE_LABEL } from '../inside/insideText'
import './Canvas.css'

type CanvasButtonsProps = {
  onFitView(): void
  // 알아보기 단추를 누름(SPEC-011). 부르기 전에 단추가 포커스를 받는다(닫힌 창이 포커스를 여기로 돌려주는데, Safari 는 누른 단추에 포커스를 주지 않는다).
  // 없으면 단추가 없다
  onShowLearn?(): void
  onLeave?(): void // 클러스터 안에서만: 바깥으로 나간다(SPEC-017). 없으면 단추가 없다
}

// 캔버스 왼쪽 아래의 단추 줄
export function CanvasButtons({ onFitView, onShowLearn, onLeave }: CanvasButtonsProps) {
  function onLearnClick(event: MouseEvent<HTMLButtonElement>): void {
    event.currentTarget.focus()
    onShowLearn?.()
  }
  return (
    <div className="canvas-buttons">
      {onLeave && (
        <button type="button" className="canvas-button" onClick={onLeave}>
          <EnterIcon />
          {LEAVE_LABEL}
        </button>
      )}
      <button type="button" className="canvas-button" onClick={onFitView}>
        전체 보기
      </button>
      {onShowLearn && (
        <button type="button" className="canvas-button" onClick={onLearnClick}>
          {LEARN_TITLE}
        </button>
      )}
    </div>
  )
}
