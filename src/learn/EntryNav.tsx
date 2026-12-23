import { useEffect, useId, useRef } from 'react'
import { ENTRIES, ENTRY_SECTIONS, type EntryId } from './entries'
import { ENTRY_LIST_LABEL } from './learnText'
import '../panel/Panel.css'
import './Learn.css'

type EntryNavProps = {
  entryId: EntryId
  onSelect(id: EntryId): void
}

// 항목 목록(넓은 창의 왼쪽): 묶음 이름 아래 항목. 긴 목록은 제 칸 안에서 스크롤하고, 고른 항목이 늘 보이는 곳에 있다
export function EntryList({ entryId, onSelect }: EntryNavProps) {
  const id = useId()
  const nav = useRef<HTMLElement>(null)
  // 창은 바깥의 layout effect 에서 열린다(useModalDialog). 그 전에는 배치가 없어 스크롤되지 않으므로 그 뒤에 도는 effect 로 한다
  useEffect(() => {
    nav.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [entryId])
  return (
    <nav ref={nav} className="learn-list" aria-label={ENTRY_LIST_LABEL}>
      {ENTRY_SECTIONS.map(({ group, entries }) => (
        <div key={group}>
          <p id={`${id}-${group}`}>{group}</p>
          <ul role="list" aria-labelledby={`${id}-${group}`}>
            {entries.map((entry) => (
              <li key={entry.id}>
                <button type="button" aria-current={entry.id === entryId ? 'true' : undefined} onClick={() => onSelect(entry.id)}>
                  {entry.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

// 좁은 창에서 목록 대신 글 위에 놓이는 고르는 칸 하나
export function EntrySelect({ entryId, onSelect }: EntryNavProps) {
  const id = useId()
  function onChange(value: string): void {
    const entry = ENTRIES.find((candidate) => candidate.id === value)
    if (entry) onSelect(entry.id)
  }
  return (
    <div className="learn-select">
      <label htmlFor={id}>{ENTRY_LIST_LABEL}</label>
      <span className="panel-select">
        <select id={id} className="panel-input" value={entryId} onChange={(event) => onChange(event.target.value)}>
          {ENTRY_SECTIONS.map(({ group, entries }) => (
            <optgroup key={group} label={group}>
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </span>
    </div>
  )
}
