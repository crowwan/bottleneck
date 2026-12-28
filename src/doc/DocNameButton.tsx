import type { Ref } from 'react'
import './Doc.css'

type DocNameButtonProps = {
  name: string // 지금 문서의 이름
  expanded: boolean // 메뉴가 열렸는가
  onToggle(): void
  controls?: string // 메뉴의 id
  ref?: Ref<HTMLButtonElement>
}

// 위 줄 왼쪽, 앱 이름 옆의 아키텍처 이름 단추(SPEC-004 "이름 메뉴"): 이름 + ▾. 누르면 이름 메뉴가 열리고 닫힌다.
// 감싸는 칸(.doc-name-menu)이 위 줄 폭의 반까지만 차지하고 넘치면 말줄임(AC-15). 단추 이름은 이름 전체라 말줄임이어도 다 읽히고, 올리거나 포커스를 주면 전체가 뜬다(tip/CutTextTip)
export function DocNameButton({ name, expanded, onToggle, controls, ref }: DocNameButtonProps) {
  return (
    <button ref={ref} type="button" className="doc-name-button" aria-expanded={expanded} aria-controls={controls} onClick={onToggle}>
      <span className="doc-name-text">{name}</span>
      <span className="doc-name-chevron" aria-hidden="true">
        ▾
      </span>
    </button>
  )
}
