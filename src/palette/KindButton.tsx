import type { PointerEvent } from 'react'
import { KindIcon } from '../element/KindIcon'
import { KIND_LABELS } from '../element/kinds'
import type { Kind } from '../sim/architecture'
import './Palette.css'

type KindButtonProps = {
  kind: Kind
  onClick(): void
  // 포인터를 누른 순간(끌기의 시작). 끄는 동작은 놓는 쪽이 만든다(포인터 이벤트, SPEC-003 기술 메모)
  onPointerDown?(event: PointerEvent<HTMLButtonElement>): void
  disabled?: boolean
  // 이 종류를 끄는 중
  dragging?: boolean
  // 이 종류를 놓는 숫자 키(SPEC-009). 주면 오른쪽 위에 작게 보인다
  digit?: number
}

// 종류 하나: 그림 + 이름. 놓기 줄과 ＋의 종류 판이 같이 쓴다. 이름이 단추의 이름이고 숫자는 장식이다(읽히는 이름에 들지 않는다)
export function KindButton({ kind, onClick, onPointerDown, disabled, dragging, digit }: KindButtonProps) {
  return (
    <button
      type="button"
      className="kind-button"
      data-kind={kind}
      data-dragging={dragging || undefined}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={onPointerDown}
    >
      <KindIcon kind={kind} />
      <span>{KIND_LABELS[kind]}</span>
      {digit !== undefined && (
        <span className="kind-button-digit" aria-hidden="true">
          {digit}
        </span>
      )}
    </button>
  )
}
