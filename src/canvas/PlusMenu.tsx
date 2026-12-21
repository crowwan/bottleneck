import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { PlusButton } from '../element/PlusButton'
import { KindPicker } from '../palette/KindPicker'
import type { Kind } from '../sim/architecture'
import { lengthOf } from '../styles/lengthOf'
import { pickerFlip } from './pickerFlip'
import './PlusMenu.css'

type PlusMenuProps = {
  kinds: readonly Kind[] // 고른 요소 뒤에 이을 수 있는 종류(비어 있지 않다)
  // 종류를 고름. viaKeyboard: Enter·Space 로 눌렀다(포커스를 새 요소로 넘긴다)
  onPick(kind: Kind, viaKeyboard: boolean): void
}

// 고른 블록의 ＋ 와 종류 판(SPEC-003 "놓으면서 잇는 ＋"). 블록을 감싸는 상자(.element-node) 안에 놓여 캔버스 확대를 따라간다.
// - ＋ 를 누르면 판이 펼쳐지고 첫 종류에 포커스가 간다. 다시 누르면 접힌다
// - 판이 캔버스 오른쪽·아래 끝(--tip-edge 여백)을 넘으면 넘치는 축만 뒤집는다(pickerFlip, #64). 펼칠 때 한 번 재서 그리기 전에 정한다
// - 판은 Esc(포커스는 ＋ 로)나 판·＋ 밖을 누르면 닫힌다. 판의 Esc 는 판만 닫는다: 문서까지 올라가 고른 것을 풀지 않는다
// - 이 상자(plus-menu)는 React Flow 의 끌기·밀기를 받지 않고(nodrag nopan), 요소 모양은 이 안의 포인터·포커스로
//   올리면 뜨는 정보를 띄우지 않으며 이 안의 키를 블록의 키(고르기·옮기기)로 받지 않는다(ElementNode)
export function PlusMenu({ kinds, onPick }: PlusMenuProps) {
  const [open, setOpen] = useState(false)
  const pickerId = useId()
  const zone = useRef<HTMLDivElement>(null)
  // 판의 단추를 키보드로 눌렀는가(click 의 앞에 오는 keydown 으로 안다)
  const keyboardPress = useRef(false)

  // 펼치면 그리기 전에 뒤집지 않은 자리를 재서 캔버스(React Flow 의 틀, 밖은 잘린다) 끝을 넘는 축만 뒤집는다.
  // 펼칠 때마다 판이 새로 그려져 뒤집기 표시는 늘 없는 데서 시작한다
  useLayoutEffect(() => {
    const picker = zone.current?.querySelector<HTMLElement>('.plus-picker')
    const plus = zone.current?.querySelector<HTMLElement>('.plus-button')
    const bound = zone.current?.closest('.react-flow')
    if (!open || !picker || !plus || !bound) return
    const edge = lengthOf(getComputedStyle(picker), '--tip-edge')
    const flip = pickerFlip(picker.getBoundingClientRect(), plus.getBoundingClientRect(), bound.getBoundingClientRect(), edge)
    picker.dataset.flipX = String(flip.x)
    picker.dataset.flipY = String(flip.y)
  }, [open])

  // 펼치면 첫 종류에 포커스
  useEffect(() => {
    if (open) zone.current?.querySelector<HTMLButtonElement>('.kind-picker button')?.focus()
  }, [open])

  // 판·＋ 밖을 누르면 닫는다(포커스는 누른 곳의 것)
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent): void {
      if (event.target instanceof Node && zone.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    keyboardPress.current = event.key === 'Enter' || event.key === ' '
    if (event.key !== 'Escape' || !open) return
    event.stopPropagation()
    setOpen(false)
    zone.current?.querySelector<HTMLButtonElement>('.plus-button')?.focus()
  }

  function pointerPress(): void {
    keyboardPress.current = false
  }

  function pick(kind: Kind): void {
    setOpen(false)
    onPick(kind, keyboardPress.current)
  }

  return (
    <div ref={zone} className="plus-menu nodrag nopan" onKeyDown={onKeyDown} onPointerDown={pointerPress}>
      <PlusButton expanded={open} controls={pickerId} onClick={() => setOpen((current) => !current)} />
      {open && (
        <div className="plus-picker">
          <KindPicker id={pickerId} kinds={kinds} onPick={pick} />
        </div>
      )}
    </div>
  )
}
