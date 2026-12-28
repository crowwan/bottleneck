import { useImperativeHandle, type Ref } from 'react'
import { learnWords } from '../language/words/learn'
import { TitledDialog } from '../release/TitledDialog'
import { useModalDialog } from '../release/useModalDialog'
import type { EntryId } from './entries'
import { LearnView } from './LearnView'

export type LearnDialogHandle = { close(): void }

type LearnDialogProps = {
  entryId: EntryId
  onSelect(id: EntryId): void // 목록이나 이어진 항목에서 고름
  wide: boolean // 넓은 화면(layout/wideScreen)인가
  onClose(): void // 닫힌 뒤(×·바깥·Esc). 받는 쪽이 이 창을 치운다
  ref?: Ref<LearnDialogHandle> // 여는 키로 닫는 길
}

// "알아보기" 창(SPEC-011). 열린 동안만 그린다. 단축키 목록처럼 닫는 길은 모두 close() 를 지나 포커스가 열기 전 자리로 돌아간다
export function LearnDialog({ entryId, onSelect, wide, onClose, ref }: LearnDialogProps) {
  const dialog = useModalDialog(onClose)
  useImperativeHandle(ref, () => ({ close: () => dialog.current?.close() }), [dialog])
  return (
    <TitledDialog ref={dialog} title={learnWords().title} panes onClose={() => dialog.current?.close()}>
      <LearnView entryId={entryId} onSelect={onSelect} wide={wide} />
    </TitledDialog>
  )
}
