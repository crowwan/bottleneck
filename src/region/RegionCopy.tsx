import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useOutsidePress } from '../controls/useOutsidePress'
import { REGION_CODES, type RegionCode } from '../sim/architecture'
import { regionNameOf } from '../display/regionNames'
import { regionWords } from '../language/words/region'
import { MAX_REGIONS } from '../sim/regions'
import { lengthOf } from '../styles/lengthOf'
import { along } from '../tip/placeTip'
import { useWordTip, wordTips } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import { copyTitleOf, regionOptionText } from './regionText'
import './RegionCopy.css'

type RegionCopyProps = {
  code: RegionCode // 복제할 리전의 코드
  used: readonly RegionCode[] // 문서에 있는 리전들의 코드
  inFrame?: boolean // 리전 틀의 이름표 곁: 그림만 있고, 읽히는 이름에 리전이 든다. 아니면 카드의 글자 단추
  onCopy(code: RegionCode): void // 고른 코드로 복제한다. 포커스는 받는 쪽이 새 리전으로 옮긴다
}

// "리전 복제" 단추와 그 메뉴(SPEC-018 "리전을 복제하기"). 리전 틀의 이름표 곁과 리전의 카드가 같이 쓴다.
// 틀의 것은 이름표처럼 여기서 끌면 화면이 밀린다(누르는 곳이 틀 위의 빈 곳까지 넓어 nopan 을 두지 않는다).
// 이미 셋이면 꺼져 있되 포커스는 받는다(aria-disabled): 까닭을 키보드로도 읽는다.
// 메뉴는 Esc(포커스는 단추로) · 밖 누르기 · 휠 · 창 크기 바뀜에 닫힌다. 열린 동안의 키는 메뉴의 것이다: 단축키로 고른 것이 지워지거나 화면이 움직이지 않는다
export function RegionCopy({ code, used, inFrame = false, onCopy }: RegionCopyProps) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const menu = useRef<HTMLDivElement>(null)
  const { id: tipId, anchor, pointer, focus, describedBy } = useWordTip<HTMLButtonElement>()
  const words = regionWords()
  const name = regionNameOf(code)
  const full = used.length >= MAX_REGIONS
  const hint = full ? words.limit : inFrame ? words.copy : null

  useEffect(() => {
    if (open) menu.current?.querySelector('button')?.focus()
  }, [open])

  useOutsidePress(anchor, open, ({ target }) => {
    if (!(target instanceof Node && menu.current?.contains(target))) setOpen(false)
  })

  // 메뉴는 화면 좌표에 놓여, 캔버스나 카드가 움직이면 단추에서 떨어진다
  useEffect(() => {
    if (!open) return
    function close(event: Event): void {
      if (!(event.target instanceof Node && menu.current?.contains(event.target))) setOpen(false)
    }
    document.addEventListener('wheel', close, { capture: true, passive: true })
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('wheel', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  function closeToButton(): void {
    setOpen(false)
    wordTips.quietly(() => anchor.current?.focus())
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (!open) return
    event.stopPropagation()
    if (event.key === 'Escape') closeToButton()
    if (event.key === 'Tab') onTab(event)
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    const rows = rowsOf(menu.current)
    rows[rows.findIndex((row) => row === document.activeElement) + step]?.focus()
  }

  // 메뉴는 문서의 끝에 그려지지만 Tab 의 차례는 단추 바로 뒤다(＋ 의 종류 판과 같다)
  function onTab(event: KeyboardEvent): void {
    const rows = rowsOf(menu.current)
    if (document.activeElement === anchor.current && !event.shiftKey) {
      event.preventDefault()
      rows.at(0)?.focus()
    } else if (event.shiftKey && document.activeElement === rows.at(0)) {
      event.preventDefault()
      closeToButton()
    } else if (!event.shiftKey && document.activeElement === rows.at(-1)) {
      closeToButton() // 막지 않는다: 브라우저가 단추의 다음 것으로 옮긴다
    }
  }

  function pick(picked: RegionCode): void {
    setOpen(false)
    onCopy(picked)
  }

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={inFrame ? 'region-copy' : 'panel-button'}
        aria-label={inFrame ? words.copyNamed(name) : undefined}
        aria-disabled={full || undefined}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-describedby={hint === null || open ? undefined : describedBy}
        {...(hint !== null && { ...pointer, ...focus })}
        onClick={() => {
          if (!full) setOpen((current) => !current)
        }}
        onKeyDown={onKeyDown}
      >
        {inFrame ? <CopyIcon /> : words.copy}
      </button>
      {hint !== null && describedBy && !open && <WordTip id={tipId} hint={hint} anchor={anchor} />}
      {open && (
        <RegionMenu ref={menu} id={menuId} anchor={anchor} title={copyTitleOf(name)} codes={REGION_CODES.filter((candidate) => !used.includes(candidate))} onKeyDown={onKeyDown} onPick={pick} />
      )}
    </>
  )
}

type RegionMenuProps = {
  ref: RefObject<HTMLDivElement | null>
  id: string
  anchor: RefObject<HTMLButtonElement | null>
  title: string
  codes: readonly RegionCode[]
  onKeyDown(event: KeyboardEvent): void
  onPick(code: RegionCode): void
}

// 단추 아래, 왼쪽 끝을 맞춘 떠 있는 흰 면. 창의 끝을 넘는 축만 뒤집는다. body 에 그려 조각과 카드보다 위에 뜨고 캔버스의 확대를 따르지 않는다(줄여 보아도 읽힌다)
function RegionMenu({ ref, id, anchor, title, codes, onKeyDown, onPick }: RegionMenuProps) {
  useLayoutEffect(() => {
    const element = ref.current
    const button = anchor.current
    if (!element || !button) return
    const style = getComputedStyle(element)
    const [gap, edge] = [lengthOf(style, '--space-stack-tight'), lengthOf(style, '--tip-edge')]
    const { left, top, right, bottom } = button.getBoundingClientRect()
    const x = along(right, left, element.offsetWidth, edge, window.innerWidth - edge, 0)
    const y = along(top, bottom, element.offsetHeight, edge, window.innerHeight - edge, gap)
    element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
  }, [ref, anchor])

  return createPortal(
    <RegionMenuBody ref={ref} id={id} title={title} codes={codes} onKeyDown={onKeyDown} onPick={onPick} />,
    document.body,
  )
}

type RegionMenuBodyProps = Pick<RegionMenuProps, 'title' | 'codes' | 'onPick'> & Partial<Pick<RegionMenuProps, 'ref' | 'id' | 'onKeyDown'>>

// 메뉴의 모양: 머리에 복제할 리전, 아래에 아직 쓰지 않은 코드들
export function RegionMenuBody({ ref, id, title, codes, onKeyDown, onPick }: RegionMenuBodyProps) {
  const titleId = useId()
  return (
    <div ref={ref} id={id} className="region-menu" role="group" aria-labelledby={titleId} onKeyDown={onKeyDown}>
      <p id={titleId} className="region-menu-title">
        {title}
      </p>
      {codes.map((code) => (
        <button key={code} type="button" className="region-menu-row" onClick={() => onPick(code)}>
          {regionOptionText(code)}
        </button>
      ))}
    </div>
  )
}

function rowsOf(menu: HTMLElement | null): HTMLButtonElement[] {
  return [...(menu?.querySelectorAll('button') ?? [])]
}

// 겹친 네모 둘에 ＋ (좌표 24×24)
function CopyIcon() {
  return (
    <svg className="region-copy-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M9 9h11v11H9zM5 15H4V4h11v1M14.5 12v5M12 14.5h5" />
    </svg>
  )
}
