import { memo, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import type { EventLine } from '../events/eventsStore'
import { eventTimeText, explain, podTimesText } from '../events/eventsText'
import { useLanguage } from '../language/useLanguage'
import { eventsWords } from '../language/words/events'
import { useWordTip, wordTips } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_EVENTS } from '../learn/entryOf'
import { FieldGroup } from './fields'
import { MethodLearnButton } from './LearnOpener'
import { EVENTS_GROUP, type GroupFolds } from './useGroupFolds'
import './Events.css'

const TITLE = 'Events' // 쿠버네티스의 말이라 두 언어가 같다
const PAGE = 30 // 처음에 보이는 줄과, "앞의 것 더 보기"가 더하는 줄

type EventsGroupProps = {
  lines: readonly EventLine[] // 오래된 것부터(저장소의 차례)
  folds: GroupFolds
  onLearn(id: EntryId): void // 알아보기 창을 그 항목으로 연다
}

// 카드의 묶음 "Events"(SPEC-023 "카드의 Events"): 접히면 줄의 수와 Warning 의 수, 펴면 새 줄부터의 목록
export function EventsGroup({ lines, folds, onLearn }: EventsGroupProps) {
  const head = useRef<HTMLButtonElement>(null)
  const listHasFocus = useRef(false)
  // 포커스가 있던 줄이 사라지면(처음부터, 200줄 밖으로 밀림) 포커스가 문서로 떨어지지 않게 머리가 받는다
  useLayoutEffect(() => {
    if (!listHasFocus.current || document.activeElement !== document.body) return
    listHasFocus.current = false // 사라진 줄은 벗어남을 알리지 않는다
    head.current?.focus()
  })
  return (
    <FieldGroup
      title={TITLE}
      headRef={head}
      fold={{ summary: <Summary lines={lines} />, open: folds.isOpen(EVENTS_GROUP), onToggle: () => folds.toggle(EVENTS_GROUP) }}
      action={<MethodLearnButton entryId={ENTRY_OF_EVENTS} onLearn={onLearn} />}
    >
      {lines.length === 0 ? <p className="panel-note">No events</p> : <EventList lines={lines} onFocusChange={(focused) => (listHasFocus.current = focused)} />}
    </FieldGroup>
  )
}

// "12 · Warning 2"
function Summary({ lines }: Pick<EventsGroupProps, 'lines'>) {
  if (lines.length === 0) return eventsWords().none
  const warnings = lines.filter(({ type }) => type === 'Warning').length
  if (warnings === 0) return `${lines.length}`
  return (
    <>
      {`${lines.length} · `}
      <span className="event-warnings">{`Warning ${warnings}`}</span>
    </>
  )
}

// 목록은 Tab 한 번에 들어가고 ↑ ↓ 로 옮긴다: 탭 멈춤은 포커스가 있는 줄(밖에 있으면 맨 위의 줄) 하나다
function EventList({ lines, onFocusChange }: Pick<EventsGroupProps, 'lines'> & { onFocusChange(focused: boolean): void }) {
  const [limit, setLimit] = useState(PAGE)
  const [focused, setFocused] = useState<number | null>(null) // 포커스가 있는 줄의 id
  const list = useRef<HTMLUListElement>(null)
  const newest = [...lines].reverse()
  // 도는 동안 새 줄에 밀려 내려가도 포커스가 있는 줄은 남긴다
  const shown = newest.slice(0, Math.max(limit, newest.findIndex(({ id }) => id === focused) + 1))
  const stop = shown.some(({ id }) => id === focused) ? focused : shown[0].id

  function focusRow(index: number): void {
    const row = list.current?.children[index]
    if (row instanceof HTMLElement) row.focus()
  }
  function onKeyDown(event: KeyboardEvent): void {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (step === 0 || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault() // 카드가 스크롤하지 않게
    // 앱의 단축키가 고른 블록을 옮기지 않게. 포커스가 옮겨 가면 이 줄은 탭 멈춤이 아니게 되어, 문서까지 올라가면 앱이 받는다(takesArrows)
    event.stopPropagation()
    focusRow(shown.findIndex(({ id }) => id === focused) + step)
  }
  function onBlur({ currentTarget, relatedTarget }: FocusEvent): void {
    if (currentTarget.contains(relatedTarget)) return
    onFocusChange(false)
    setFocused(null)
  }
  function showOlder({ currentTarget: button }: MouseEvent<HTMLButtonElement>): void {
    flushSync(() => setLimit(shown.length + PAGE))
    // 더 볼 것이 없으면 누른 단추가 사라진다. 포커스는 새로 보인 첫 줄이 받는다
    if (!button.isConnected) wordTips.quietly(() => focusRow(shown.length))
  }

  return (
    <>
      <ul ref={list} className="event-list" aria-label={TITLE} onKeyDown={onKeyDown} onFocus={() => onFocusChange(true)} onBlur={onBlur}>
        {shown.map((line) => (
          <EventRow key={line.id} line={line} isStop={line.id === stop} onFocused={setFocused} />
        ))}
      </ul>
      {shown.length < newest.length && (
        <button type="button" className="panel-button" onClick={showOlder}>
          {eventsWords().older}
        </button>
      )}
    </>
  )
}

type EventRowProps = {
  line: EventLine
  isStop: boolean // Tab 으로 들어오는 줄인가
  onFocused(id: number): void
}

// 줄 하나의 두 층. 위: 시각 · reason · 오브젝트, 아래: 메시지. 길면 말줄임되고, 올리거나 키보드로 가면 전체와 풀이가 뜬다.
// 줄이 200 이어도 바뀐 줄만 다시 그리게 memo 다(되풀이하지 않은 줄은 저장소에서 같은 객체다)
const EventRow = memo(function EventRow({ line, isStop, onFocused }: EventRowProps) {
  useLanguage() // memo 안이라 스스로 구독한다
  const { id, anchor, pointer, focus, describedBy } = useWordTip<HTMLLIElement>()
  const { type, reason, object, message, happening } = line
  const times = podTimesText(line)
  function onFocus(event: FocusEvent<HTMLLIElement>): void {
    onFocused(line.id)
    focus.onFocus(event)
  }
  // ↑ ↓ 로 옮겨 카드가 밀리면 가만히 둔 포인터 밑의 줄이 바뀌고, 브라우저는 움직이지 않은 포인터로도 올림을 보낸다. 포커스로 뜬 것을 그것이 가로채지 않게 한다
  function onPointer(event: PointerEvent<HTMLLIElement>): void {
    const isStill = event.type === 'pointerenter' || (event.movementX === 0 && event.movementY === 0)
    if (!isStill || wordTips.getTarget()?.via !== 'focus') pointer.onPointerMove(event)
  }
  return (
    <li ref={anchor} className="event-line" data-warning={type === 'Warning' || undefined} tabIndex={isStop ? 0 : -1} aria-describedby={describedBy} {...pointer} onPointerEnter={onPointer} onPointerMove={onPointer} onFocus={onFocus} onBlur={focus.onBlur}>
      <span className="event-head">
        <span className="event-time">{eventTimeText(line)}</span> <span className="event-reason">{reason}</span> <span className="event-object">{object}</span>
        {times && <> <span className="event-times">{times}</span></>}
      </span>{' '}
      <span className="event-message">{message}</span>
      {describedBy && (
        <WordTip
          id={id}
          anchor={anchor}
          hint={
            <>
              <span className="event-tip-head">{[reason, object, times].filter(Boolean).join(' ')}</span> <span className="event-tip-message">{message}</span> <span className="event-tip-text">{explain(happening)}</span>
            </>
          }
        />
      )}
    </li>
  )
})
