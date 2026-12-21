// 고른 것(SPEC-003 "옮기기와 고르기"): 요소 하나 또는 연결 하나. 한 번에 하나만 고른다. 앱(App)의 상태다
export type Selection = { readonly type: 'element' | 'connection'; readonly id: string }

export function isSelected(selection: Selection | null, type: Selection['type'], id: string): boolean {
  return selection !== null && selection.type === type && selection.id === id
}
