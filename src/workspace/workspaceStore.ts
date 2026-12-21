// 작업 공간 저장소: 화면의 "문서 쪽"이 한곳에 모이는 작은 저장소 (SPEC-004 "저절로 저장"). React 를 모른다.
// 쓰는 법: 처음 읽은 작업 공간(loadWorkspace)으로 만들고, 편집 상태의 지금 아키텍처가 바뀔 때마다 changeArchitecture.
// 바뀐 작업 공간은 미루는 저장기(0.5초)로 저장소에 쓰고, 탭이 가려지거나 닫힐 때는 flush. 화면은 subscribe·get 으로 읽는다.
// 저장이 실패하면 저장 상태가 'failing' 이 되고 onSaveFailed 를 부른다 — 실패가 이어지는 동안은 한 번만, 저장이 되면 'saved' 로.
// 뒤 이슈(이름 메뉴·방금 것·파일)는 이 저장소에 여는 전이(openDocument·restoreKept)와 이름 바꾸기를 더한다
import type { Architecture } from '../sim/architecture'
import type { Timer } from '../timer'
import { createDeferredSaver } from './deferredSaver'
import { saveWorkspace, type KeyValueStorage } from './storage'
import { changeCurrent, type Workspace } from './workspace'

// 브라우저에 저장되고 있는가(이름 메뉴의 한 줄 "이 브라우저에 저절로 저장됩니다" / "저장하지 못하고 있습니다")
export type SaveState = 'saved' | 'failing'

export type WorkspaceSnapshot = {
  readonly workspace: Workspace
  readonly saveState: SaveState
}

export type WorkspaceStore = {
  subscribe(listener: () => void): () => void
  // 바뀐 것이 없으면 같은 객체
  get(): WorkspaceSnapshot
  // 편집 상태의 지금 아키텍처. 같은 객체면 아무 일도 없다(되돌리기는 다른 객체라 고친 것이 켜진 채)
  changeArchitecture(architecture: Architecture): void
  // 기다리던 저장을 바로 한다(탭 가림·닫힘)
  flush(): void
  // 지금 작업 공간을 바로 쓴다(읽지 못한 저장 값을 처음에 덮어쓸 때)
  saveNow(): void
}

export function createWorkspaceStore(options: {
  readonly initial: Workspace
  readonly storage: KeyValueStorage | null
  readonly timer: Timer
  readonly onSaveFailed: () => void
}): WorkspaceStore {
  const { storage, timer, onSaveFailed } = options
  let snapshot: WorkspaceSnapshot = { workspace: options.initial, saveState: 'saved' }
  const listeners = new Set<() => void>()

  function replace(next: WorkspaceSnapshot): void {
    snapshot = next
    for (const listener of listeners) listener()
  }

  const saver = createDeferredSaver<Workspace>({
    timer,
    save: (workspace) => saveWorkspace(storage, workspace),
    onResult(result) {
      const saveState: SaveState = result.ok ? 'saved' : 'failing'
      if (saveState === snapshot.saveState) return
      replace({ ...snapshot, saveState })
      if (saveState === 'failing') onSaveFailed()
    },
  })

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => snapshot,
    changeArchitecture(architecture) {
      const workspace = changeCurrent(snapshot.workspace, { architecture })
      if (workspace === snapshot.workspace) return
      replace({ ...snapshot, workspace })
      saver.schedule(workspace)
    },
    flush: saver.flush,
    saveNow() {
      saver.schedule(snapshot.workspace)
      saver.flush()
    },
  }
}
