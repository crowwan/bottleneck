import { useCallback, useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { useDraft } from '../controls/useDraft'
import { lengthOf } from '../styles/lengthOf'
import { nameFromField } from '../workspace/document'
import type { SaveState } from '../workspace/workspaceStore'
import { DocMenu } from './DocMenu'
import { DocNameButton } from './DocNameButton'
import { menuShift } from './menuPlace'

type NameMenuProps = {
  name: string // 지금 문서의 이름
  saveState: SaveState
  onRename(name: string): void // 이름 칸이 받은 이름(앞뒤 빈칸을 다듬은, 비지 않은 이름)
  open: boolean
  onOpenChange(open: boolean): void
  buttonRef?: Ref<HTMLButtonElement> // 이름 단추(다른 것을 연 뒤 받는 쪽이 포커스를 돌려준다)
  children?: ReactNode // 메뉴의 줄(방금 것·예시·파일). 받는 쪽이 조립하고, 줄을 고르면 받는 쪽이 메뉴를 닫는다
}

// 위 줄의 이름 단추와 이름 메뉴(SPEC-004 "이름 메뉴"). 펼침·닫힘의 규칙은 ＋ 의 종류 판(PlusMenu)과 같다:
// - 단추를 누르면 메뉴가 열리고 첫 줄에 포커스가 간다(이름 칸이 아니다, AC-13). 다시 누르면 닫힌다
// - Esc 는 메뉴만 닫고 포커스를 이름 단추로(문서까지 올라가 고른 것을 풀지 않는다, AC-10). 이름 칸의 Esc 는 칸에서 끝난다
// - 메뉴·단추 밖을 누르면 닫힌다(AC-11). 닫힐 때 이름 칸에 쓰던 글자는 칸을 떠난 것처럼 반영된다
// - 메뉴가 열린 동안 Delete·Backspace 는 메뉴의 것이다(고른 요소를 지우지 않는다). ⌘Z 는 앱의 것 그대로
// - 메뉴는 단추 아래에 왼쪽 끝을 맞춰 뜨고, 화면 오른쪽 끝을 넘으면 오른쪽 끝을 화면 끝 여백에 맞춘다(menuShift, 펼칠 때 재서)
// 이름 칸은 설정 패널의 이름 칸과 같은 초안 규칙(useDraft): Enter·떠날 때 반영, 비우거나 빈칸뿐이면 앞 이름, 앞뒤 빈칸은 다듬는다
export function NameMenu({ name, saveState, onRename, open, onOpenChange, buttonRef, children }: NameMenuProps) {
  const menuId = useId()
  const zone = useRef<HTMLDivElement>(null)
  const field = useDraft(name, (text) => {
    const next = nameFromField(text)
    if (next === null) return { ok: false, alert: null }
    onRename(next)
    return { ok: true }
  })

  // 메뉴 안의 포커스를 거둔다: 이름 칸이면 떠날 때의 반영이 먼저 일어난다(닫히며 칸이 사라져도 친 글자를 잃지 않게)
  const close = useCallback(() => {
    const active = document.activeElement
    if (active instanceof HTMLElement && zone.current?.querySelector('.doc-menu')?.contains(active)) active.blur()
    onOpenChange(false)
  }, [onOpenChange])

  // 펼치면 그리기 전에 단추 아래 자리를 재서 화면 오른쪽 끝을 넘으면 왼쪽으로 옮긴다. 펼칠 때마다 메뉴가 새로 그려져 늘 0 에서 잰다
  useLayoutEffect(() => {
    const menu = zone.current?.querySelector<HTMLElement>('.doc-menu')
    if (!open || !menu) return
    const rect = menu.getBoundingClientRect()
    const edge = lengthOf(getComputedStyle(menu), '--tip-edge')
    const shift = menuShift({ left: rect.left, width: rect.width }, document.documentElement.clientWidth, edge)
    menu.style.left = `${shift}px`
  }, [open])

  // 펼치면 첫 줄(방금 것이 있으면 그것, 없으면 첫 예시)에 포커스
  useEffect(() => {
    if (open) zone.current?.querySelector<HTMLButtonElement>('.doc-menu-row')?.focus()
  }, [open])

  // 메뉴·단추 밖을 누르면 닫는다(포커스는 누른 곳의 것)
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent): void {
      if (event.target instanceof Node && zone.current?.contains(event.target)) return
      close()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open, close])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!open) return
    if (event.key === 'Delete' || event.key === 'Backspace') event.stopPropagation()
    if (event.key !== 'Escape') return
    event.stopPropagation()
    close()
    zone.current?.querySelector<HTMLButtonElement>('.doc-name-button')?.focus()
  }

  return (
    <div ref={zone} className="doc-name-menu" onKeyDown={onKeyDown}>
      <DocNameButton
        ref={buttonRef}
        name={name}
        expanded={open}
        controls={open ? menuId : undefined}
        onToggle={() => (open ? close() : onOpenChange(true))}
      />
      {open && (
        <DocMenu id={menuId} name={field} saveState={saveState}>
          {children}
        </DocMenu>
      )}
    </div>
  )
}
