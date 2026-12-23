import type { Ref } from 'react'
import { ENTRY_BY_ID, type EntryId, type LearnEntry } from './entries'
import { DOC_LABEL, docLinkName, ENTRY_FIELDS, RELATED_LABEL, textParts } from './learnText'
import './Learn.css'

type EntryViewProps = {
  entry: LearnEntry
  onFollow(id: EntryId): void // 이어진 항목을 누름
  titleRef?: Ref<HTMLHeadingElement> // 이름. 이어진 항목으로 옮기면 포커스를 받는다
}

// 항목 하나의 글: 이름과 곁이름 → 한 줄 → 네 칸 → 이어진 항목 → 공식 문서. 머리는 창의 제목(h2) 아래로 h3 · h4
export function EntryView({ entry, onFollow, titleRef }: EntryViewProps) {
  return (
    <article className="learn-entry">
      <header>
        <h3 ref={titleRef} tabIndex={-1}>
          {entry.name}
        </h3>
        <p className="learn-sub">{entry.sub}</p>
        <p>{entry.one}</p>
      </header>
      {ENTRY_FIELDS.map(({ key, label }) => (
        <section key={key} data-field={key}>
          <h4>{label}</h4>
          <p>{textParts(entry[key]).map(({ text, code }, index) => (code ? <code key={index}>{text}</code> : text))}</p>
        </section>
      ))}
      <section>
        <h4>{RELATED_LABEL}</h4>
        <ul role="list" className="learn-related">
          {entry.related.map((id) => (
            <li key={id}>
              <button type="button" onClick={() => onFollow(id)}>
                {ENTRY_BY_ID[id].name}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h4>{DOC_LABEL}</h4>
        <a className="learn-doc" href={entry.doc.url} target="_blank" rel="noopener noreferrer" aria-label={docLinkName(entry.doc.label)}>
          {entry.doc.label} <span aria-hidden="true">↗</span>
        </a>
      </section>
    </article>
  )
}
