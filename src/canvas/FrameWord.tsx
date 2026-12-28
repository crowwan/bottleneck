import { useContext, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { ENTRY_BY_ID, type EntryId } from '../learn/entries'
import { cutTextOf } from '../tip/cutText'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import { EditContext } from './EditContext'
import './FrameWord.css'

type FrameWordProps = {
  entry: EntryId // 알아보기의 항목. 그 한 줄이 뜬다
  className?: string
  label?: string // 읽히는 이름. 없으면 보이는 글자
  onPick?(): void // 누르면 틀이 골라진다(리전의 이름표, SPEC-018). 없으면 누르기는 빈 곳과 같다
  children: ReactNode
}

// 틀의 글자 하나(SPEC-016 AC-7): 올리거나 포커스를 주면 뜻 한 줄이 뜬다. 카드의 종류의 말(HintedKind)처럼 키보드로도 읽게 단추다.
// 틀은 포인터를 받지 않고 이것만 받는다. 누른 채 지나가는 동안(블록 끌기 · 잇기 · 고르는 네모)에는 뜨지 않고, 여기서 끌거나 누르면 빈 곳과 같다(onPick 이 있으면 누르기는 고르기다)
export function FrameWord({ entry, className = '', label, onPick, children }: FrameWordProps) {
  const { id, anchor, pointer, focus, describedBy } = useWordTip<HTMLButtonElement>()
  const actions = useContext(EditContext)
  const [cut, setCut] = useState<string | null>(null) // 말줄임된 이름표의 전체(SPEC-021). 뜻 앞에 붙인다
  // 포인터로 누르면 틀 위의 빈 곳처럼 고른 것이 풀린다. 키보드의 누르기(detail 0)는 아무 일도 하지 않는다
  function onClick(event: MouseEvent): void {
    if (onPick) onPick()
    else if (event.detail > 0) actions?.select(null)
  }
  function onHover(event: PointerEvent<Element>): void {
    if (event.buttons === 0) pointer.onPointerMove(event)
  }
  function onEnter(event: PointerEvent<Element>): void {
    setCut(cutTextOf(event.currentTarget))
    onHover(event)
  }
  function onFocus(event: FocusEvent<Element>): void {
    setCut(cutTextOf(event.currentTarget))
    focus.onFocus(event)
  }
  return (
    <button ref={anchor} type="button" className={`frame-word ${className}`} data-pickable={onPick ? true : undefined} aria-label={label} aria-describedby={describedBy} {...pointer} onPointerEnter={onEnter} onPointerMove={onHover} onClick={onClick} onFocus={onFocus} onBlur={focus.onBlur}>
      {children}
      {describedBy && <WordTip id={id} hint={cut === null ? ENTRY_BY_ID[entry].one : `${cut} — ${ENTRY_BY_ID[entry].one}`} anchor={anchor} />}
    </button>
  )
}
