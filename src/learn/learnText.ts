// 알아보기(SPEC-011)의 칸과 단추의 이름, 글을 그릴 조각으로 가르는 순수 함수. 글 자체는 entries.ts 에 있다
import { learnWords } from '../language/words/learn'
import { ENTRY_BY_ID, type EntryId, type LearnEntry } from './entries'

/** 글의 네 칸. 보이는 차례. 머리의 글자는 learnWords().fields */
export const ENTRY_FIELDS = ['role', 'when', 'care', 'here'] as const satisfies readonly (keyof LearnEntry)[]

/** 설정 패널의 묶음에 보이는 칸. 나머지는 "더 보기"로 여는 창에 있다 */
export const PANEL_ENTRY_FIELDS = ['role', 'when'] as const satisfies readonly (typeof ENTRY_FIELDS)[number][]

/** "더 보기"의 접근성 이름: 무엇의 더 보기인지 */
export function moreName(id: EntryId): string {
  return learnWords().moreOf(ENTRY_BY_ID[id].name)
}

/** 방식 · 정책 옆 단추의 이름("HPA 알아보기") */
export function learnName(id: EntryId): string {
  return learnWords().learnOf(ENTRY_BY_ID[id].name)
}

export type TextPart = { readonly text: string; readonly code: boolean }

/** 백틱 짝 안은 코드, 밖은 글. 짝이 없는 백틱은 글자 그대로 둔다. 글에 다른 마크다운은 없다 */
export function textParts(text: string): readonly TextPart[] {
  return text
    .split(/`([^`]+)`/)
    .map((part, index) => ({ text: part, code: index % 2 === 1 }))
    .filter((part) => part.text !== '')
}
