import { useState } from 'react'
import { releaseWords } from '../language/words/release'
import type { ReleaseNote } from './notes'
import { ReleaseNoteView } from './ReleaseNoteView'
import { TitledDialog } from './TitledDialog'
import { useModalDialog } from './useModalDialog'
import { compareVersions } from './versionOrder'

type WhatsNewDialogProps = {
  notes: readonly ReleaseNote[] // 새 버전부터
  seen: string | null // 본 버전("0.1"). 없으면 null
  onClose(): void // 닫힌 뒤(×·바깥·Esc). 받는 쪽이 이 창을 치우고 포커스를 옮긴다
}

// "새로운 기능" 창(SPEC-007). 열린 동안만 그린다. 연 순간의 본 버전보다 새 글 묶음에 "새로"가 붙고,
// 열려 있는 동안 본 버전이 바뀌어도(열면 본 것이 된다) 그대로다
export function WhatsNewDialog({ notes, seen, onClose }: WhatsNewDialogProps) {
  const dialog = useModalDialog(onClose)
  const [seenAtOpen] = useState(seen)
  return (
    <TitledDialog ref={dialog} title={releaseWords().title} onClose={() => dialog.current?.close()}>
      {notes.map((note) => (
        <ReleaseNoteView key={note.version} note={note} fresh={seenAtOpen !== null && compareVersions(note.version, seenAtOpen) > 0} />
      ))}
    </TitledDialog>
  )
}
