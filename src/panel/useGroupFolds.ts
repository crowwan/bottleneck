import { useMemo, useState } from 'react'
import { NODE_GROUP_TITLE } from './elementLines'

// 설정 패널에서 펼친 묶음(SPEC-008). 묶음의 제목마다 하나라 다른 요소를 골라도 이어진다. 화면의 상태일 뿐이라
// 저장하지 않고 되돌릴 것도 만들지 않는다.
// 처음에는 클러스터의 "노드 확장"만 펼쳐져 있다: 클러스터를 고른 패널에는 그 묶음뿐이다(SPEC-010)
export type GroupFolds = {
  isOpen(title: string): boolean
  toggle(title: string): void
}

export function useGroupFolds(): GroupFolds {
  const [opened, setOpened] = useState<readonly string[]>([NODE_GROUP_TITLE])
  return useMemo(
    () => ({
      isOpen: (title) => opened.includes(title),
      toggle: (title) => setOpened((current) => (current.includes(title) ? current.filter((other) => other !== title) : [...current, title])),
    }),
    [opened],
  )
}
