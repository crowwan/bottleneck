import { useLayoutEffect, useRef } from 'react'
import { releaseWords } from '../language/words/release'
import { ENTRY_BY_ID, type EntryId } from './entries'
import { EntryList, EntrySelect } from './EntryNav'
import { EntryView } from './EntryView'
import './Learn.css'

type LearnViewProps = {
  entryId: EntryId
  onSelect(id: EntryId): void
  wide: boolean // 목록과 글을 나란히 둘 폭인가. 아니면 목록이 고르는 칸 하나가 된다(둘 중 하나만 그린다)
}

// 알아보기 창의 몸(SPEC-011): 항목 목록과 글. 항목이 바뀌면 글의 스크롤은 맨 위로 간다.
// 포커스는 이어진 항목을 눌렀을 때만 글의 이름으로 옮긴다(목록에서 고를 때는 목록을 계속 훑을 수 있게 그대로).
// 글 칸은 키보드로 스크롤할 수 있게 포커스를 받는다(TitledDialog 의 몸과 같다)
export function LearnView({ entryId, onSelect, wide }: LearnViewProps) {
  const text = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const followed = useRef(false)
  useLayoutEffect(() => {
    if (text.current) text.current.scrollTop = 0
    if (followed.current) title.current?.focus({ preventScroll: true })
    followed.current = false
  }, [entryId])

  function onFollow(id: EntryId): void {
    followed.current = true
    onSelect(id)
  }

  const Nav = wide ? EntryList : EntrySelect
  return (
    <div className="learn" data-wide={wide}>
      <Nav entryId={entryId} onSelect={onSelect} />
      <div ref={text} className="learn-text" role="group" aria-label={releaseWords().body} tabIndex={0}>
        <EntryView entry={ENTRY_BY_ID[entryId]} onFollow={onFollow} titleRef={title} />
      </div>
    </div>
  )
}
