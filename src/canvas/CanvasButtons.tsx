import type { MouseEvent } from 'react'
import { LanguageButton } from '../language/LanguageButton'
import { canvasWords } from '../language/words/canvas'
import { clusterWords } from '../language/words/cluster'
import { learnWords } from '../language/words/learn'
import { EnterIcon } from '../inside/EnterButton'
import { placementText } from './problemText'
import './Canvas.css'

type CanvasButtonsProps = {
  onFitView?(): void // 문제 목록 화면에는 맞출 그림이 없다
  onTidy?(): void // 모든 블록을 구성도 모양으로(SPEC-016). 클러스터 안에는 없다
  // 알아보기 단추를 누름(SPEC-011). 부르기 전에 단추가 포커스를 받는다(닫힌 창이 포커스를 여기로 돌려주는데, Safari 는 누른 단추에 포커스를 주지 않는다).
  // 없으면 단추가 없다
  onShowLearn?(): void
  onSwitchLanguage?(): void // 놓기 조각이 없는 좁은 화면의 언어 단추(SPEC-021). 없으면 단추가 없다
  onLeave?(): void // 클러스터 안에서만: 바깥으로 나간다(SPEC-017). 없으면 단추가 없다
}

// 캔버스 왼쪽 아래의 단추 줄
export function CanvasButtons({ onFitView, onTidy, onShowLearn, onSwitchLanguage, onLeave }: CanvasButtonsProps) {
  function onLearnClick(event: MouseEvent<HTMLButtonElement>): void {
    event.currentTarget.focus()
    onShowLearn?.()
  }
  return (
    <div className="canvas-buttons">
      {onLeave && (
        <button type="button" className="canvas-button" onClick={onLeave}>
          <EnterIcon />
          {clusterWords().leave}
        </button>
      )}
      {onFitView && (
        <button type="button" className="canvas-button" onClick={onFitView}>
          {canvasWords().fitView}
        </button>
      )}
      {onTidy && (
        <button type="button" className="canvas-button" onClick={onTidy}>
          {placementText('tidy')}
        </button>
      )}
      {onShowLearn && (
        <button type="button" className="canvas-button" onClick={onLearnClick}>
          {learnWords().title}
        </button>
      )}
      {onSwitchLanguage && <LanguageButton className="canvas-button" onSwitch={onSwitchLanguage} />}
    </div>
  )
}
