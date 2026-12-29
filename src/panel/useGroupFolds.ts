import { useMemo, useState } from 'react'
import type { GroupKey } from './elementLines'
import { getItemSafely, writeSafely, type KeyValueStorage } from '../workspace/storage'

// 카드에서 펼친 묶음(SPEC-008, SPEC-014). 묶음의 열쇠마다 하나라 다른 요소를 골라도, 언어를 바꿔도(SPEC-021) 이어진다. 화면의 상태일 뿐이라 되돌릴 것을 만들지 않는다
// 열쇠는 줄의 묶음이면 GroupKey(elementLines.ts), 바깥의 카드의 "클러스터"는 'cluster', 클러스터 안의 카드의 "노드"는 'nodeList'
export type GroupFolds = {
  isOpen(key: string): boolean
  toggle(key: string): void
}

type FoldGroup = {
  readonly key: string
  readonly savedAs: string | null // 펼침을 적어 두는 저장소의 키. null 이면 새로 고칠 때 처음으로 돌아간다
}

// 묶음 "Events"의 열쇠(SPEC-023). 그래프의 표식을 누르면 App 이 이것으로 편다
export const EVENTS_GROUP: GroupKey = 'events'

// "알아보기" 묶음의 열쇠. 보이는 제목과 떼어 언어를 바꿔도 펼침이 이어진다(SPEC-021)
export const LEARN_GROUP = 'learn'
export const LEARN_FOLD_KEY = 'bottleneck.learnFold'

// 펼침을 적어 두는 묶음. 묶음은 모두 접힌 채 시작하고(SPEC-014 AC-26) "알아보기"만 새로 고쳐도 이어진다(SPEC-011 AC-12)
const FOLD_GROUPS: readonly FoldGroup[] = [{ key: LEARN_GROUP, savedAs: LEARN_FOLD_KEY }]

// storage 가 null 이면(쓸 수 없는 브라우저) 이 탭에서만 이어진다
export function useGroupFolds(storage: KeyValueStorage | null): GroupFolds {
  const [opened, setOpened] = useState<readonly string[]>(() => FOLD_GROUPS.filter((group) => startOpen(storage, group)).map(({ key }) => key))
  return useMemo(
    () => ({
      isOpen: (key) => opened.includes(key),
      toggle(key) {
        const open = !opened.includes(key)
        setOpened(open ? [...opened, key] : opened.filter((other) => other !== key))
        const savedAs = FOLD_GROUPS.find((group) => group.key === key)?.savedAs
        if (savedAs) writeSafely(storage, (to) => to.setItem(savedAs, open ? OPEN : FOLDED))
      },
    }),
    [opened, storage],
  )
}

const OPEN = 'open'
const FOLDED = 'folded'

function startOpen(storage: KeyValueStorage | null, { savedAs }: FoldGroup): boolean {
  return savedAs !== null && getItemSafely(storage, savedAs) === OPEN
}
