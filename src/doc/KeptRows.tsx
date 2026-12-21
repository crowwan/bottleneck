import { useSyncExternalStore } from 'react'
import type { WorkspaceStore } from '../workspace/workspaceStore'
import { KeptRow } from './DocMenu'

type KeptRowsProps = {
  workspace: WorkspaceStore
  onRestore(): void
}

// 이름 메뉴의 방금 것 줄(SPEC-004 "다른 것 열기"): 방금 것이 있을 때만, 저장 상태 아래·예시 묶음 위에.
// 메뉴의 첫 줄이라 메뉴가 열리면 포커스가 이 줄로 간다(NameMenu 가 첫 줄에 준다). 좁은 화면에도 있다(트래픽을 고칠 수 있어 고친 것이 생긴다).
// 메뉴가 열려 있는 동안에만 그려져 작업 공간을 구독한다
export function KeptRows({ workspace, onRestore }: KeptRowsProps) {
  const kept = useSyncExternalStore(workspace.subscribe, () => workspace.get().workspace.kept)
  if (kept === null) return null
  return <KeptRow name={kept.name} architecture={kept.architecture} onSelect={onRestore} />
}
