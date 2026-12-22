import { useId } from 'react'
import './Release.css'

// 글 묶음 하나의 값(SPEC-007 기술 메모의 ReleaseNote 와 같은 모양)
export type ReleaseNoteContent = {
  version: string // "0.2"
  name: string // "자동 확장 보기"
  date: string // "2026-12-22"
  lead: string
  features: readonly { title: string; text: string }[]
  also: string | null // 덧붙이는 말
}

// 버전 하나에 들어간 기능의 글(SPEC-007 "새로운 기능 창"). fresh 면 첫 줄에 "새로"가 붙는다(언제 붙는지는 받는 쪽이 정한다).
// 목록은 점을 그리지 않는데, Safari 는 그런 목록을 목록으로 읽지 않아 role="list" 를 적어 둔다
export function ReleaseNoteView({ note, fresh }: { note: ReleaseNoteContent; fresh: boolean }) {
  const titleId = useId()
  return (
    <section className="release-note" aria-labelledby={titleId}>
      <div className="release-note-head">
        <h3 id={titleId}>{`v${note.version} · ${note.name}`}</h3>
        {fresh && <span className="release-note-fresh">새로</span>}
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
