import { useMemo, useState } from 'react'
import { ENTRIES, type EntryId } from './entries'

export type Learn = {
  readonly entryId: EntryId // 창에 보이는 항목. 닫혀 있으면 마지막에 본 것
  open(): void // 그냥 열기: 마지막에 본 항목(처음이면 목록의 첫 항목)
  openAt(id: EntryId): void // 항목을 정해 열기
  select(id: EntryId): void // 열린 창에서 항목 바꾸기
}

// 알아보기 창의 항목(SPEC-011). 저장하지 않아 새로 고치면 처음으로 돌아간다.
// 창이 떠 있는지는 App 의 dialog 하나가 갖는다(뜬 창은 하나뿐이다). onOpen 은 그것을 바꾸는 길이고 늘 같은 함수여야 한다
export function useLearn(onOpen: () => void): Learn {
  const [entryId, setEntryId] = useState<EntryId>(ENTRIES[0].id)
  return useMemo(
    () => ({
      entryId,
      open: onOpen,
      openAt(id) {
        setEntryId(id)
        onOpen()
      },
      select: setEntryId,
    }),
    [entryId, onOpen],
  )
}
