import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react'
import type { EventLine } from '../events/eventsStore'
import { useLanguage } from '../language/useLanguage'
import { graphWords } from '../language/words/graph'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import { eventMarksOf, eventMarkText, hasWarning, type EventRegion } from './eventMarkData'
import { axisRatio, percent } from './geometry'
import type { GraphAxis } from './graphData'
import { pointerHandlers, type OnPointer } from './pointer'

type EventMarksProps = {
  axis: GraphAxis
  regions: readonly EventRegion[] // 리전마다 표식의 줄이 하나다
  lines: ReadonlyArray<readonly EventLine[]> // regions 와 같은 차례
  onPick(region: string): void // 표식을 눌렀다: 그 리전의 클러스터의 Events 를 보인다
  onPointer?: OnPointer
}

// Events 가 남은 시각의 표식들(SPEC-023). 장애의 세로선(OutageMarks)처럼 그래프 밖, 같은 크기의 층이다.
// Tab 한 번에 들어가고 ← → 로 옮긴다: 탭 멈춤은 마지막에 있던 표식(없으면 처음 것) 하나다
export const EventMarks = memo(function EventMarks({ axis, regions, lines, onPick, onPointer }: EventMarksProps) {
  useLanguage() // memo 안이라 스스로 구독한다
  const [focused, setFocused] = useState<string | null>(null)
  const group = useRef<HTMLDivElement>(null)
  const holdsFocus = useRef(false)
  const marks = eventMarksOf(regions, lines, axis)
  const stop = marks.find(({ key }) => key === focused) ?? marks.at(0)

  // 포커스가 있던 표식이 사라지면(처음부터, 축이 밀림) 포커스가 문서로 떨어지지 않게 무리가 받는다
  useLayoutEffect(() => {
    if (holdsFocus.current && document.activeElement === document.body) group.current?.focus({ preventScroll: true })
  })

  function onKeyDown(event: KeyboardEvent): void {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (step === 0 || group.current === null || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    event.stopPropagation() // 앱의 단축키가 고른 블록을 옮기지 않게(Events 의 목록과 같다)
    const buttons = [...group.current.children]
    const at = buttons.findIndex((button) => button === document.activeElement)
    const next = buttons[at === -1 ? marks.findIndex((mark) => mark === stop) : at + step]
    if (next instanceof HTMLElement) next.focus()
  }
  function onBlur({ currentTarget, relatedTarget }: FocusEvent): void {
    if (!currentTarget.contains(relatedTarget)) holdsFocus.current = false
  }

  return (
    <div
      ref={group}
      className="graph-rows event-marks"
      role="group"
      aria-label={graphWords().eventMarks}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onFocus={() => (holdsFocus.current = true)}
      onBlur={onBlur}
      {...pointerHandlers(onPointer)}
    >
      {marks.map((mark) => (
        <Mark
          key={mark.key}
          id={mark.key}
          region={mark.region.id}
          text={eventMarkText(mark)}
          warning={hasWarning(mark)}
          left={percent(axisRatio(axis, mark.at))}
          room={percent(mark.room)}
          row={mark.row}
          isStop={mark === stop}
          onPick={onPick}
          onFocused={setFocused}
        />
      ))}
    </div>
  )
})

type MarkProps = {
  id: string
  region: string
  text: string // 뜨는 한 줄. 곧 이름이다
  warning: boolean
  left: string
  room: string
  row: number
  isStop: boolean // Tab 으로 들어오는 표식인가
  onPick(region: string): void
  onFocused(id: string): void
}

// 표식 하나. 백 개가 넘을 수 있어 줄이 는 프레임에는 바뀐 것만 다시 그린다(값이 모두 글자와 수라 memo 가 가른다)
const Mark = memo(function Mark({ id, region, text, warning, left, room, row, isStop, onPick, onFocused }: MarkProps) {
  const { id: tipId, anchor, pointer, focus, describedBy } = useWordTip<HTMLButtonElement>()
  const style: CSSProperties & Record<'--event-room' | '--event-row', string | number> = { left, '--event-room': room, '--event-row': row }
  function onFocus(event: FocusEvent<HTMLButtonElement>): void {
    onFocused(id)
    focus.onFocus(event)
  }
  function onClick(event: MouseEvent<HTMLButtonElement>): void {
    event.currentTarget.focus() // Safari 는 누른 단추에 포커스를 주지 않는다. 이어서 ← → 로 옮길 수 있게
    onPick(region)
  }
  return (
    <button ref={anchor} type="button" className="event-mark" data-warning={warning || undefined} aria-label={text} tabIndex={isStop ? 0 : -1} style={style} {...pointer} onFocus={onFocus} onBlur={focus.onBlur} onClick={onClick}>
      {describedBy && <WordTip id={tipId} hint={text} anchor={anchor} />}
    </button>
  )
})
