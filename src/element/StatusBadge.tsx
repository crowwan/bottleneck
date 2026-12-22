import type { ElementState } from './kinds'
import './StatusBadge.css'

// 상태 배지. 괜찮음(ok)은 배지가 없는 것이 보통이고, 글자를 따로 받을 때만("쉬는 중", SPEC-008) 회색 테두리로 단다. 글자 크기는 놓인 곳(블록·올리면 뜨는 정보)이 정한다
export function StatusBadge({ state, label }: { state: ElementState; label: string }) {
  return (
    <span className="status-badge" data-tone={state}>
      {label}
    </span>
  )
}
