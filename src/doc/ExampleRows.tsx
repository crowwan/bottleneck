import { useSyncExternalStore } from 'react'
import { BLANK_ARCHITECTURE, EXAMPLES } from '../sim/examples'
import { blankDocument, documentFromExample, isOpenUntouched, type WorkDocument } from '../workspace/document'
import type { WorkspaceStore } from '../workspace/workspaceStore'
import { ExampleRow, MenuGroup } from './DocMenu'

// 빈 캔버스 줄의 한 줄 설명(시안·카탈로그 그대로)
export const BLANK_DESCRIPTION = '처음부터 놓는다'

type ExampleRowsProps = {
  workspace: WorkspaceStore
  // 좁은 화면(보기만)에는 놓을 수 없어 빈 캔버스 줄이 없다(AC-14)
  canPlace: boolean
  onOpen(document: WorkDocument): void
}

// 이름 메뉴의 "예시" 묶음: 예시 아홉과 빈 캔버스(SPEC-004 "예시 셋", SPEC-005 "예시 넷째", SPEC-008·SPEC-010·SPEC-012 "예시", SPEC-019 "예시 여덟째", SPEC-020 "예시 아홉째"). 지금 열린, 손대지 않은 그 문서의 줄에 표시(AC-30).
// 메뉴가 열려 있는 동안에만 그려져 지금 문서를 구독한다(닫힌 동안은 고칠 때마다 비교하지 않는다)
export function ExampleRows({ workspace, canPlace, onOpen }: ExampleRowsProps) {
  const current = useSyncExternalStore(workspace.subscribe, () => workspace.get().workspace.current)
  const blank = blankDocument()
  return (
    <MenuGroup title="예시">
      {EXAMPLES.map((example) => {
        const document = documentFromExample(example)
        return (
          <ExampleRow
            key={example.id}
            name={example.name}
            description={example.description}
            architecture={example.architecture}
            current={isOpenUntouched(current, document)}
            onSelect={() => onOpen(document)}
          />
        )
      })}
      {canPlace && (
        <ExampleRow
          name="빈 캔버스"
          description={BLANK_DESCRIPTION}
          architecture={BLANK_ARCHITECTURE}
          current={isOpenUntouched(current, blank)}
          onSelect={() => onOpen(blank)}
        />
      )}
    </MenuGroup>
  )
}
