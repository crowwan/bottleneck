import { useState } from 'react'
import type { EntryId } from '../learn/entries'
import { LEARN_TITLE } from '../learn/learnText'
import { LearnView } from '../learn/LearnView'
import { DialogSample } from './DialogSample'
import { Section } from './Section'

// 알아보기(SPEC-011)의 부품 견본: 창을 넓은 폭과 좁은 폭에서, 글이 가장 긴 항목(Karpenter)으로
export function LearnSections() {
  return (
    <Section title="알아보기 창">
      <p className="catalog-caption">넓은 폭: 목록과 글이 따로 스크롤한다. 이어진 항목을 누르면 글이 바뀐다</p>
      <LearnSample wide />
      <p className="catalog-caption">좁은 폭: 목록 대신 글 위의 고르는 칸 하나</p>
      <div className="catalog-narrow">
        <LearnSample wide={false} />
      </div>
    </Section>
  )
}

function LearnSample({ wide }: { wide: boolean }) {
  const [entryId, setEntryId] = useState<EntryId>('karpenter')
  return (
    <DialogSample title={LEARN_TITLE} low panes>
      <LearnView entryId={entryId} onSelect={setEntryId} wide={wide} />
    </DialogSample>
  )
}
