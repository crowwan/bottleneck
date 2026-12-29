import type { MouseEvent, ReactNode } from 'react'
import { learnWords } from '../language/words/learn'
import { BOOK_PATH } from '../learn/bookPath'
import type { EntryId } from '../learn/entries'
import { learnName, moreName } from '../learn/learnText'

type OpenerProps = { entryId: EntryId; onLearn(id: EntryId): void }

// 묶음 "알아보기"의 끝 단추: 창이 그 항목을 연 채 뜬다(SPEC-011 AC-13)
export function MoreButton({ entryId, onLearn }: OpenerProps) {
  return (
    <LearnOpener entryId={entryId} onLearn={onLearn} className="panel-button" name={moreName(entryId)}>
      {learnWords().more}
    </LearnOpener>
  )
}

// 고르는 칸 "방식"(Route 53 은 "정책")의 레이블 옆 그림 단추: 지금 고른 방식의 항목을 연다(AC-14). 묶음의 머리와 "준비까지" 칸 곁에도 같은 모양으로 있다. 포인터를 올리면 이름이 뜬다
export function MethodLearnButton({ entryId, onLearn }: OpenerProps) {
  const name = learnName(entryId)
  return (
    <LearnOpener entryId={entryId} onLearn={onLearn} className="panel-learn-button" name={name} title={name}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={BOOK_PATH} />
      </svg>
    </LearnOpener>
  )
}

// 누르면 먼저 포커스를 받는다: 닫힌 창이 포커스를 여기로 돌려주는데, Safari 는 누른 단추에 포커스를 주지 않는다(놓기 줄의 알아보기 단추와 같다)
function LearnOpener({ entryId, onLearn, className, name, title, children }: OpenerProps & { className: string; name: string; title?: string; children: ReactNode }) {
  function onClick(event: MouseEvent<HTMLButtonElement>): void {
    event.currentTarget.focus()
    onLearn(entryId)
  }
  return (
    <button type="button" className={className} aria-label={name} title={title} onClick={onClick}>
      {children}
    </button>
  )
}
