import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import { controlsWords } from '../language/words/controls'
import { Sheet } from '../layout/Sheet'
import { SelectField } from '../panel/fields'
import type { LoadShape } from '../sim/architecture'
import { durationOptions } from './loadTest'
import type { TrafficSource } from './traffic'
import { TrafficControl, TrafficNumber, TrafficSlider } from './TrafficControl'
import { useOutsidePress } from './useOutsidePress'
import './Controls.css'

// 트래픽을 고치는 처리기. 조각의 것과 판의 것이 같은 길로 간다
export type TrafficActions = {
  sliderEnd(source: TrafficSource): number // 슬라이더의 끝
  change(source: TrafficSource, value: number): void // 숫자 칸(한 단계)
  slide(source: TrafficSource, value: number): void // 슬라이더(묶음)
  settle(): void
  changeShape(source: TrafficSource, shape: LoadShape): void
}

type TrafficPartProps = {
  sources: readonly TrafficSource[]
  actions: TrafficActions
  duration: number // 시험 길이(초)
  onDurationChange(duration: number): void
  withSlider: boolean // 조각에 슬라이더도 두는가. 폭 1024 미만은 숫자 칸만
  open: boolean // 트래픽 판이 열렸는가. 열린 동안 받는 단축키를 App 이 정해 App 이 갖는다(비용 내역과 같다)
  onOpenChange(open: boolean): void
}

// 조작 조각의 트래픽(SPEC-014): 첫 발생원의 슬라이더와 숫자 칸, "모양 · 길이" 단추와 그 위에 뜨는 트래픽 판.
// 판에는 발생원마다의 줄(좁은 화면의 조작 줄과 같은 부품)과 시험 길이가 있다. 여닫는 규칙:
// - 단추를 누르면 열리고 포커스가 판으로 간다(이어서 Tab 이면 첫 슬라이더). 다시 누르거나 Esc 면 닫히고 포커스는 단추로
// - 밖을 누르면 닫힌다. 누른 곳이 포커스를 받는 것이 아니면 포커스는 단추로
// - 닫힐 때 치던 숫자가 반영되고 슬라이더의 묶음이 닫힌다. 판 안의 Delete · Backspace 는 고른 요소를 지우지 않는다
export function TrafficPart({ sources, actions, duration, onDurationChange, withSlider, open, onOpenChange }: TrafficPartProps) {
  const sheetId = useId()
  const zone = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const first = sources.at(0)

  useEffect(() => {
    if (open) sheet.current?.focus({ preventScroll: true })
  }, [open])

  // 판 안의 포커스를 먼저 거둔다: 칸을 떠날 때의 반영이 칸이 사라지기 전에 일어나게
  function close(): void {
    const active = document.activeElement
    if (active instanceof HTMLElement && sheet.current?.contains(active)) active.blur()
    onOpenChange(false)
  }

  function closeToButton(): void {
    close()
    button.current?.focus()
  }

  useOutsidePress(zone, open, () => {
    close()
    // 누른 곳이 포커스를 받는지는 누르기가 끝나야 안다. 문서나 캔버스의 바닥(Tab 으로 갈 수 없는 것)에 떨어졌으면 단추로
    const returnFocus = (): void => {
      if (document.activeElement instanceof HTMLElement && document.activeElement.tabIndex < 0) button.current?.focus()
    }
    window.addEventListener('pointerup', returnFocus, { once: true })
  })

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!open) return
    if (event.key === 'Delete' || event.key === 'Backspace') event.stopPropagation()
    if (event.key !== 'Escape') return
    event.stopPropagation()
    closeToButton()
  }

  const partsOf = (source: TrafficSource) => ({
    name: source.name,
    value: source.requestsPerSecond,
    max: actions.sliderEnd(source),
    onChange: (value: number) => actions.change(source, value),
    onSlide: (value: number) => actions.slide(source, value),
    onSettle: actions.settle,
  })

  return (
    <div ref={zone} className="traffic-part" onKeyDown={onKeyDown}>
      {first && withSlider && <TrafficSlider key={`${first.id}-slider`} {...partsOf(first)} />}
      {first && <TrafficNumber key={first.id} {...partsOf(first)} />}
      <button
        ref={button}
        type="button"
        className="control-button"
        aria-expanded={open}
        aria-controls={open ? sheetId : undefined}
        onClick={() => (open ? closeToButton() : onOpenChange(true))}
      >
        <span className="control-button-text">{controlsWords().shapeAndDuration}</span>
      </button>
      {open && (
        <Sheet place="traffic" id={sheetId} ref={sheet}>
          {sources.length > 0 && (
            <div className="traffic-rows">
              {sources.map((source) => (
                <TrafficControl key={source.id} {...partsOf(source)} shape={source.shape} onShapeChange={(shape) => actions.changeShape(source, shape)} />
              ))}
            </div>
          )}
          <SelectField label={controlsWords().duration} value={String(duration)} options={durationOptions()} onChange={(value) => onDurationChange(Number(value))} />
        </Sheet>
      )}
    </div>
  )
}
