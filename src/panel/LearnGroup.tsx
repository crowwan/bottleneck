import { learnWords } from '../language/words/learn'
import { ENTRY_BY_ID, type EntryId } from '../learn/entries'
import { EntryText } from '../learn/EntryText'
import { PANEL_ENTRY_FIELDS } from '../learn/learnText'
import { FieldGroup } from './fields'
import { MoreButton } from './LearnOpener'
import { LEARN_GROUP, type GroupFolds } from './useGroupFolds'

type LearnGroupProps = {
  entryId: EntryId
  folds: GroupFolds
  onLearn(id: EntryId): void // 알아보기 창을 그 항목으로 연다
}

// 설정 패널의 맨 아래 묶음 "알아보기"(SPEC-011): 접혀 있으면 항목의 한 줄, 펴면 역할 · 언제 쓰나와 "더 보기". 글은 알아보기 창과 같다
export function LearnGroup({ entryId, folds, onLearn }: LearnGroupProps) {
  const entry = ENTRY_BY_ID[entryId]
  return (
    <FieldGroup title={learnWords().title} fold={{ summary: entry.one, open: folds.isOpen(LEARN_GROUP), onToggle: () => folds.toggle(LEARN_GROUP) }}>
      <dl className="panel-learn">
        {PANEL_ENTRY_FIELDS.map((key) => (
          <div key={key}>
            <dt>{learnWords().fields[key]}</dt>
            <dd>
              <EntryText text={entry[key]} />
            </dd>
          </div>
        ))}
      </dl>
      <MoreButton entryId={entryId} onLearn={onLearn} />
    </FieldGroup>
  )
}
