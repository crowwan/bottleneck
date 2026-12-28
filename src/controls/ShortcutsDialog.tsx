import { useImperativeHandle, type Ref } from 'react'
import { shortcutsWords } from '../language/words/shortcuts'
import { TitledDialog } from '../release/TitledDialog'
import { useModalDialog } from '../release/useModalDialog'
import { ShortcutList } from './ShortcutList'
import { shortcutGroups, type ShortcutContext } from './shortcuts'

export type ShortcutsDialogHandle = { close(): void }

type ShortcutsDialogProps = Pick<ShortcutContext, 'mac' | 'wide'> & {
  onClose(): void // 닫힌 뒤(×·바깥·Esc·"?"). 받는 쪽이 이 창을 치운다
  ref?: Ref<ShortcutsDialogHandle> // 여는 키("?")로 닫는 길
}

// "단축키" 창(SPEC-009). 열린 동안만 그린다. 줄은 앱이 키를 가리는 표(shortcuts.ts)에서 온다.
// 닫으면 포커스는 브라우저가 열기 전에 있던 곳으로 돌려준다(dialog 의 close()). 그래서 닫는 길은 모두 close() 를 지난다
export function ShortcutsDialog({ mac, wide, onClose, ref }: ShortcutsDialogProps) {
  const dialog = useModalDialog(onClose)
  useImperativeHandle(ref, () => ({ close: () => dialog.current?.close() }), [dialog])
  return (
    <TitledDialog ref={dialog} title={shortcutsWords().title} onClose={() => dialog.current?.close()}>
      <ShortcutList groups={shortcutGroups({ mac, wide })} />
    </TitledDialog>
  )
}
