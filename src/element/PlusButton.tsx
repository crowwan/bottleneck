import { canvasWords } from '../language/words/canvas'
import './PlusButton.css'

type PlusButtonProps = {
  expanded: boolean // 종류 판이 펼쳐졌는가
  controls: string // 종류 판의 id
  onClick(): void
}

// 고른 블록 오른쪽 아래 모서리의 ＋(SPEC-003 "놓으면서 잇는 ＋"). 누르면 이을 수 있는 종류의 판이 뜬다.
// 놓인 곳(블록을 감싸는 position: relative 상자)의 오른쪽 아래 모서리에 가운데를 맞춘다
export function PlusButton({ expanded, controls, onClick }: PlusButtonProps) {
  return (
    <button
      type="button"
      className="plus-button"
      aria-label={canvasWords().addNext}
      title={canvasWords().addNext}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onClick}
    >
      {/* 그림 좌표 24×24 */}
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 6v12M6 12h12" />
      </svg>
    </button>
  )
}
