import { useState } from 'react'
import { CanvasButtons } from '../canvas/CanvasButtons'
import type { EntryId } from '../learn/entries'
import { getLanguage, otherLanguage, setLanguage } from '../language/language'
import { learnWords } from '../language/words/learn'
import { LearnView } from '../learn/LearnView'
import { DialogSample } from './DialogSample'
import { Section } from './Section'

const noop = () => undefined

// 알아보기(SPEC-011)의 부품 견본: 창을 넓은 폭과 좁은 폭에서 글이 가장 긴 항목(Karpenter)으로, 좁은 화면에서 창을 여는 캔버스의 단추
export function LearnSections() {
  return (
    <>
      <Section title="알아보기 창">
        <p className="catalog-caption">넓은 폭: 목록과 글이 따로 스크롤한다. 이어진 항목을 누르면 글이 바뀐다</p>
        <LearnSample wide />
        <p className="catalog-caption">좁은 폭: 목록 대신 글 위의 고르는 칸 하나</p>
        <div className="catalog-narrow">
          <LearnSample wide={false} />
        </div>
      </Section>

      <Section title="캔버스 단추">
        <p className="catalog-caption">캔버스 왼쪽 아래. 넓은 화면은 전체 보기만</p>
        <div className="catalog-floor">
          <CanvasButtons onFitView={noop} />
        </div>
        <p className="catalog-caption">좁은 화면은 놓기 줄이 없어 알아보기와 언어 단추가 옆에 온다. 올리면 테두리가 진해지고, Tab 으로 포커스 링</p>
        <div className="catalog-floor">
          <CanvasButtons onFitView={noop} onShowLearn={noop} onSwitchLanguage={() => setLanguage(otherLanguage(getLanguage()))} />
        </div>
      </Section>
    </>
  )
}

function LearnSample({ wide }: { wide: boolean }) {
  const [entryId, setEntryId] = useState<EntryId>('karpenter')
  return (
    <DialogSample title={learnWords().title} low panes>
      <LearnView entryId={entryId} onSelect={setEntryId} wide={wide} />
    </DialogSample>
  )
}
