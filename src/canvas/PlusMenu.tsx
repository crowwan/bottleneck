import { useViewport } from '@xyflow/react'
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useOutsidePress } from '../controls/useOutsidePress'
import { PlusButton } from '../element/PlusButton'
import { KindPicker } from '../palette/KindPicker'
import type { Kind } from '../sim/architecture'
import { lengthOf } from '../styles/lengthOf'
import { edgesOf } from '../tip/placeTip'
import { CoverContext, innerAreaOf } from './innerArea'
import { inPlusMenu } from './inPlusMenu'
import { pickerPlace } from './pickerPlace'
import './PlusMenu.css'

type PlusMenuProps = {
  kinds: readonly Kind[] // 고른 요소 뒤에 이을 수 있는 종류(비어 있지 않다)
  // 종류를 고름. viaKeyboard: Enter·Space 로 눌렀다(포커스를 새 요소로 넘긴다)
  onPick(kind: Kind, viaKeyboard: boolean): void
}

// 고른 블록의 ＋ 와 종류 판(SPEC-003 "놓으면서 잇는 ＋"). ＋ 는 블록을 감싸는 상자(.element-node) 안에 놓이고, 판은 조각과 카드보다
// 위에 뜨게 캔버스 밖에 그린다(PickerLayer, SPEC-014). 둘 다 캔버스 확대를 따라간다.
// - ＋ 를 누르면 판이 펼쳐지고 첫 종류에 포커스가 간다. 다시 누르면 접힌다
// - 판은 Esc(포커스는 ＋ 로)나 판·＋ 밖을 누르면 닫힌다. 판의 Esc 는 판만 닫는다: 문서까지 올라가 고른 것을 풀지 않는다
// - ＋ 의 상자(plus-menu)는 React Flow 의 끌기·밀기를 받지 않고(nodrag nopan), 요소 모양은 이것과 판 안의 포인터·포커스로
//   올리면 뜨는 정보를 띄우지 않으며 그 안의 키를 블록의 키(고르기·옮기기)로 받지 않는다(ElementNode)
export function PlusMenu({ kinds, onPick }: PlusMenuProps) {
  const [open, setOpen] = useState(false)
  const pickerId = useId()
  const zone = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  // 판의 단추를 키보드로 눌렀는가(click 의 앞에 오는 keydown 으로 안다)
  const keyboardPress = useRef(false)

  // 펼치면 첫 종류에 포커스
  useEffect(() => {
    if (open) picker.current?.querySelector('button')?.focus()
  }, [open])

  // 판·＋ 밖을 누르면 닫는다(포커스는 누른 곳의 것)
  useOutsidePress(zone, open, (event) => {
    if (!inPlusMenu(event)) setOpen(false)
  })

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    keyboardPress.current = event.key === 'Enter' || event.key === ' '
    if (!open) return
    if (event.key === 'Tab') leaveByTab(event)
    if (event.key !== 'Escape') return
    event.stopPropagation()
    setOpen(false)
    focusPlus()
  }

  function focusPlus(): void {
    zone.current?.querySelector<HTMLButtonElement>('.plus-button')?.focus()
  }

  // 판은 문서의 끝에 그려지지만 Tab 의 차례는 ＋ 바로 뒤다: 판의 끝에서 나가면 ＋ 에서 이어 간다
  function leaveByTab(event: KeyboardEvent<HTMLDivElement>): void {
    const buttons = [...(picker.current?.querySelectorAll('button') ?? [])]
    const onPlus = zone.current?.contains(document.activeElement) === true
    if (onPlus && !event.shiftKey) {
      event.preventDefault()
      buttons.at(0)?.focus()
    } else if (event.shiftKey && document.activeElement === buttons.at(0)) {
      event.preventDefault()
      focusPlus()
    } else if (!event.shiftKey && document.activeElement === buttons.at(-1)) {
      // 막지 않는다: 브라우저가 ＋ 의 다음 것으로 옮긴다
      focusPlus()
    }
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
        <PickerLayer ref={picker} zone={zone}>
          <KindPicker id={pickerId} kinds={kinds} onPick={pick} />
        </PickerLayer>
      )}
    </div>
  )
}

type PickerLayerProps = {
  ref: RefObject<HTMLDivElement | null>
  zone: RefObject<HTMLDivElement | null> // ＋ 를 담은 상자
  children: ReactNode
}

// 판의 층. body 에 그려 조각과 카드보다 위에 뜨고, 캔버스를 밀거나 확대하면 ＋ 를 따라간다.
// 안쪽 영역(＋ 가 보이면 카드도 늘 떠 있다)의 끝을 넘으면 넘치는 축만 뒤집고, 제 블록은 덮지 않는다(pickerPlace). 그리기 전에 놓는다
function PickerLayer({ ref, zone, children }: PickerLayerProps) {
  const cover = useContext(CoverContext)
  const { zoom } = useViewport()

  // 그릴 때마다: 캔버스가 움직이거나(useViewport) 블록이 옮겨 가면 다시 그려진다
  useLayoutEffect(() => {
    const layer = ref.current
    const plus = zone.current?.querySelector('.plus-button')
    const block = zone.current?.closest('.element-node')?.querySelector('.element-block')
    const canvas = zone.current?.closest('.canvas')
    if (!layer || !plus || !block || !canvas) return
    const style = getComputedStyle(layer)
    const size = { width: layer.offsetWidth * zoom, height: layer.offsetHeight * zoom }
    const spacing = { gap: lengthOf(style, '--space-stack-tight') * zoom, edge: lengthOf(style, '--tip-edge') }
    const { left, top } = pickerPlace(plus.getBoundingClientRect(), block.getBoundingClientRect(), size, edgesOf(innerAreaOf(canvas, cover, { withCard: true })), spacing)
    layer.style.transform = `translate(${left}px, ${top}px) scale(${zoom})`
  })

  return createPortal(
    <div ref={ref} className="plus-picker">
      {children}
    </div>,
    document.body,
  )
}
