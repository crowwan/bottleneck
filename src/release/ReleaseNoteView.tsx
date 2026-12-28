import { useId } from 'react'
import { releaseWords } from '../language/words/release'
import type { ReleaseNote } from './notes'
import { versionLabel } from './version'
import './Release.css'

// 버전 하나에 들어간 기능의 글(SPEC-007 "새로운 기능 창"). fresh 면 첫 줄에 "새로"가 붙는다(언제 붙는지는 받는 쪽이 정한다).
// 목록은 점을 그리지 않는데, Safari 는 그런 목록을 목록으로 읽지 않아 role="list" 를 적어 둔다
export function ReleaseNoteView({ note, fresh }: { note: ReleaseNote; fresh: boolean }) {
  const titleId = useId()
  return (
    <section className="release-note" aria-labelledby={titleId}>
      <div className="release-note-head">
        <h3 id={titleId}>{`${versionLabel(note.version)} · ${note.name}`}</h3>
        {fresh && <span className="release-note-fresh">{releaseWords().fresh}</span>}
        <time dateTime={note.date}>{note.date}</time>
      </div>
      <p>{note.lead}</p>
      <ul role="list">
        {note.features.map(({ title, text }) => (
          <li key={title}>
            <strong>{title}</strong>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      {note.also !== null && <p className="release-note-also">{note.also}</p>}
    </section>
  )
}
