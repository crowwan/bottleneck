// 작업 공간: 지금 문서와 방금 것 하나 (SPEC-004 "다른 것 열기")
// 쓰는 법: 고칠 때마다 changeCurrent, 예시·빈 캔버스·파일은 openDocument, 메뉴의 되살리기는 restoreKept.
// 여는 두 함수는 "방금 것 칸에 넣었는가"(kept)를 같이 돌려준다 — 알림 문장 "방금 것은 메뉴에 남았습니다"가 쓴다
import type { Architecture } from '../sim/architecture'
import type { WorkDocument } from './document'

export type Workspace = {
  readonly current: WorkDocument
  readonly kept: WorkDocument | null
}

export type OpenResult = {
  readonly workspace: Workspace
  // 지금 문서(고친 것)를 방금 것 칸에 넣었는가
  readonly kept: boolean
}

// 지금 문서의 아키텍처·이름을 바꾸고 고친 것으로 표시한다. 바뀐 것이 없으면 같은 작업 공간을 돌려준다
export function changeCurrent(
  workspace: Workspace,
  changes: { readonly architecture?: Architecture; readonly name?: string },
): Workspace {
  const { current } = workspace
  const architecture = changes.architecture ?? current.architecture
  const name = changes.name ?? current.name
  if (architecture === current.architecture && name === current.name) return workspace
  return { ...workspace, current: { ...current, name, architecture, modified: true } }
}

// 틀이 겹친다는 알림을 닫았다(SPEC-016). 문서를 고친 것은 아니다
export function declineTidy(workspace: Workspace): Workspace {
  if (workspace.current.tidyDeclined) return workspace
  return { ...workspace, current: { ...workspace.current, tidyDeclined: true } }
}

// 다른 것을 연다. 지금 문서가 고친 것이면 방금 것 칸에 넣고(앞의 것은 버림), 아니면 칸은 그대로. 새 문서는 고친 것이 아니다
export function openDocument(workspace: Workspace, next: WorkDocument): OpenResult {
  const opened = { ...next, modified: false }
  if (workspace.current.modified) return { workspace: { current: opened, kept: workspace.current }, kept: true }
  return { workspace: { current: opened, kept: workspace.kept }, kept: false }
}

// 방금 것을 되살린다. 되살린 문서는 고친 것이다(다시 다른 것을 열어도 잃지 않게).
// 지금 문서가 고친 것이면 둘이 자리를 바꾸고, 아니면 칸이 빈다. 방금 것이 없으면 null
export function restoreKept(workspace: Workspace): OpenResult | null {
  if (workspace.kept === null) return null
  const restored = { ...workspace.kept, modified: true }
  if (workspace.current.modified) return { workspace: { current: restored, kept: workspace.current }, kept: true }
  return { workspace: { current: restored, kept: null }, kept: false }
}
