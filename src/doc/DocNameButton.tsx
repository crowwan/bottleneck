import './Doc.css'

type DocNameButtonProps = {
  name: string // 지금 문서의 이름
  expanded: boolean // 메뉴가 열렸는가
  onToggle(): void
  controls?: string // 메뉴의 id
}

// 위 줄 왼쪽, 앱 이름 옆의 아키텍처 이름 단추(SPEC-004 "이름 메뉴"): 이름 + ▾. 누르면 이름 메뉴가 열리고 닫힌다.
// 위 줄 폭의 반까지만 차지하고 넘치면 말줄임(AC-15). 단추 이름은 이름 전체라 말줄임이어도 다 읽히고, 올리면 title 로 보인다
export function DocNameButton({ name, expanded, onToggle, controls }: DocNameButtonProps) {
  return (
    <button type="button" className="doc-name-button" aria-expanded={expanded} aria-controls={controls} title={name} onClick={onToggle}>
      <span className="doc-name-text">{name}</span>
      <span className="doc-name-chevron" aria-hidden="true">
        ▾
      </span>
    </button>
  )
}
