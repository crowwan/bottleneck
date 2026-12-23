import { useMemo, useState } from 'react'
import { LEARN_TITLE } from '../learn/learnText'
import { getItemSafely, writeSafely, type KeyValueStorage } from '../workspace/storage'
import { NODE_GROUP_TITLE, POD_GROUP_TITLE } from './elementLines'

// 설정 패널에서 펼친 묶음(SPEC-008). 묶음의 제목마다 하나라 다른 요소를 골라도 이어진다. 화면의 상태일 뿐이라 되돌릴 것을 만들지 않는다
export type GroupFolds = {
  isOpen(title: string): boolean
  toggle(title: string): void
}

type FoldGroup = {
  readonly title: string
  readonly startsOpen: boolean
  readonly savedAs: string | null // 펼침을 적어 두는 저장소의 키. null 이면 새로 고칠 때 처음으로 돌아간다
}

export const LEARN_FOLD_KEY = 'bottleneck.learnFold'

// 접는 묶음의 정의. 클러스터의 "노드 확장"은 그 패널의 주된 줄이라 펼친 채 시작한다(SPEC-010). "알아보기"만 새로 고쳐도 이어진다(SPEC-011 AC-12)
const FOLD_GROUPS: readonly FoldGroup[] = [
  { title: POD_GROUP_TITLE, startsOpen: false, savedAs: null },
  { title: NODE_GROUP_TITLE, startsOpen: true, savedAs: null },
  { title: LEARN_TITLE, startsOpen: false, savedAs: LEARN_FOLD_KEY },
]

// storage 가 null 이면(쓸 수 없는 브라우저) 이 탭에서만 이어진다
export function useGroupFolds(storage: KeyValueStorage | null): GroupFolds {
  const [opened, setOpened] = useState<readonly string[]>(() => FOLD_GROUPS.filter((group) => startOpen(storage, group)).map(({ title }) => title))
  return useMemo(
    () => ({
      isOpen: (title) => opened.includes(title),
      toggle(title) {
        const open = !opened.includes(title)
        setOpened(open ? [...opened, title] : opened.filter((other) => other !== title))
        const savedAs = FOLD_GROUPS.find((group) => group.title === title)?.savedAs
        if (savedAs) writeSafely(storage, (to) => to.setItem(savedAs, open ? OPEN : FOLDED))
      },
    }),
    [opened, storage],
  )
}

const OPEN = 'open'
const FOLDED = 'folded'

function startOpen(storage: KeyValueStorage | null, { startsOpen, savedAs }: FoldGroup): boolean {
  const saved = savedAs === null ? null : getItemSafely(storage, savedAs)
  if (saved === OPEN) return true
  return saved === FOLDED ? false : startsOpen
}
