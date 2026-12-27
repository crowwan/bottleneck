// 알아보기(SPEC-011)의 화면의 말과, 글을 그릴 조각으로 가르는 순수 함수. 글 자체는 entries.ts 에 있다
import { ENTRY_BY_ID, type EntryId, type LearnEntry } from './entries'

export const LEARN_TITLE = '알아보기'
export const ENTRY_LIST_LABEL = '항목'
export const RELATED_LABEL = '이어진 항목'
export const DOC_LABEL = '공식 문서'

/** 글의 네 칸. 보이는 차례 */
export const ENTRY_FIELDS = [
  { key: 'role', label: '역할' },
  { key: 'when', label: '언제 쓰나' },
  { key: 'care', label: '주의할 점' },
  { key: 'here', label: '이 앱에서는' },
] as const satisfies readonly { key: keyof LearnEntry; label: string }[]

/** 설정 패널의 묶음에 보이는 칸. 나머지는 "더 보기"로 여는 창에 있다 */
export const PANEL_ENTRY_FIELDS = ENTRY_FIELDS.filter(({ key }) => key === 'role' || key === 'when')

export const MORE_LABEL = '더 보기'

/** "더 보기"의 접근성 이름: 무엇의 더 보기인지 */
export function moreName(id: EntryId): string {
  return `${ENTRY_BY_ID[id].name} ${MORE_LABEL}`
}

/** 방식 · 정책 옆 단추의 이름("HPA 알아보기") */
export function learnName(id: EntryId): string {
  return `${ENTRY_BY_ID[id].name} ${LEARN_TITLE}`
}

/** 공식 문서 링크의 접근성 이름 */
export function docLinkName(label: string): string {
  return `${label}, 새 탭`
}

export type TextPart = { readonly text: string; readonly code: boolean }

/** 백틱 짝 안은 코드, 밖은 글. 짝이 없는 백틱은 글자 그대로 둔다. 글에 다른 마크다운은 없다 */
export function textParts(text: string): readonly TextPart[] {
  return text
    .split(/`([^`]+)`/)
    .map((part, index) => ({ text: part, code: index % 2 === 1 }))
    .filter((part) => part.text !== '')
}
