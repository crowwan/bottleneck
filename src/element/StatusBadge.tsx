import type { ElementState } from './kinds'
import './StatusBadge.css'

// 상태 배지. 괜찮으면 배지가 없으므로 문제 상태만 받는다. 글자 크기는 놓인 곳(블록·올리면 뜨는 정보)이 정한다
export function StatusBadge({ state, label }: { state: Exclude<ElementState, 'ok'>; label: string }) {
  return (
    <span className="status-badge" data-tone={state}>
      {label}
    </span>
  )
}
