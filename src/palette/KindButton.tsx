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
  // 이 종류를 끄는 중
  dragging?: boolean
}

// 종류 하나: 그림 + 이름. 놓기 줄과 ＋의 종류 판이 같이 쓴다. 이름이 단추의 이름이다
export function KindButton({ kind, onClick, onPointerDown, dragging }: KindButtonProps) {
  return (
    <button
      type="button"
      className="kind-button"
      data-kind={kind}
      data-dragging={dragging || undefined}
      onClick={onClick}
      onPointerDown={onPointerDown}
    >
      <KindIcon kind={kind} />
      <span>{KIND_LABELS[kind]}</span>
    </button>
  )
}
