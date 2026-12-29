import { useSyncExternalStore } from 'react'
import { getLanguage } from '../language/language'
import { docWords } from '../language/words/doc'
import { BLANK_ARCHITECTURE, examplesIn } from '../sim/examples'
import { blankDocument, documentFromExample, isOpenUntouched, untouchedIn, type WorkDocument } from '../workspace/document'
import type { WorkspaceStore } from '../workspace/workspaceStore'
import { ExampleRow, MenuGroup } from './DocMenu'

type ExampleRowsProps = {
  workspace: WorkspaceStore
  // 좁은 화면(보기만)에는 놓을 수 없어 빈 캔버스 줄이 없다(AC-14)
  canPlace: boolean
  onOpen(document: WorkDocument): void
}

// 이름 메뉴의 "예시" 묶음: 예시 열과 빈 캔버스(SPEC-004 "예시 셋", SPEC-005 "예시 넷째", SPEC-008·SPEC-010·SPEC-012 "예시", SPEC-019 "예시 여덟째", SPEC-020 "예시 아홉째", SPEC-024 "예시 열째"). 지금 열린, 손대지 않은 그 문서의 줄에 표시(AC-30).
// 예시는 지금 언어의 이름으로 열린다. 표시는 다른 언어의 이름으로 열려 있어도(다른 언어에서 저장한 것) 같은 예시를 가리킨다(SPEC-021).
// 메뉴가 열려 있는 동안에만 그려져 지금 문서를 구독한다(닫힌 동안은 고칠 때마다 비교하지 않는다)
export function ExampleRows({ workspace, canPlace, onOpen }: ExampleRowsProps) {
  const current = useSyncExternalStore(workspace.subscribe, () => workspace.get().workspace.current)
  const language = getLanguage()
  const words = docWords()
  const blank = blankDocument(language)
  const untouched = untouchedIn(current, language)
  const isCurrent = (document: WorkDocument): boolean => untouched !== null && isOpenUntouched(untouched, document)
  // 지금 열린 줄을 고르면 열려 있는 것을 그대로 넘긴다: 받는 쪽이 메뉴만 닫는다
  const open = (document: WorkDocument): void => onOpen(isCurrent(document) ? current : document)
  return (
    <MenuGroup title={words.examples}>
      {examplesIn(language).map((example) => {
        const document = documentFromExample(example)
        return (
          <ExampleRow
            key={example.id}
            name={example.name}
            description={example.description}
            architecture={example.architecture}
            current={isCurrent(document)}
            onSelect={() => open(document)}
          />
        )
      })}
      {canPlace && (
        <ExampleRow
          name={words.blank}
          description={words.blankDescription}
          architecture={BLANK_ARCHITECTURE}
          current={isCurrent(blank)}
          onSelect={() => open(blank)}
        />
      )}
    </MenuGroup>
  )
}
