// 작업 공간 저장소: 화면의 "문서 쪽"이 한곳에 모이는 작은 저장소 (SPEC-004 "저절로 저장"). React 를 모른다.
// 쓰는 법: 처음 읽은 작업 공간(loadWorkspace)으로 만들고, 편집 상태의 지금 아키텍처가 바뀔 때마다 changeArchitecture.
// 바뀐 작업 공간은 미루는 저장기(0.5초)로 저장소에 쓰고, 탭이 가려지거나 닫힐 때는 flush. 화면은 subscribe·get 으로 읽는다.
// 저장이 실패하면 저장 상태가 'failing' 이 되고 onSaveFailed 를 부른다 — 실패가 이어지는 동안은 한 번만, 저장이 되면 'saved' 로.
// 이름 메뉴(#89)는 open(다른 것 열기)·rename(이름 바꾸기)을, 방금 것 줄(#90)은 restore(방금 것 되살리기)를 부른다
import type { Architecture } from '../sim/architecture'
import type { NameLanguage } from '../sim/names'
import type { Timer } from '../timer'
import { createDeferredSaver } from './deferredSaver'
import { saveWorkspace, type KeyValueStorage } from './storage'
import { isOpenUntouched, untouchedIn, type WorkDocument } from './document'
import { changeCurrent, declineTidy, openDocument, restoreKept, type Workspace } from './workspace'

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
  // 다른 것을 연다(예시·빈 캔버스·파일). 지금 문서가 고친 것이면 방금 것 칸에 넣는다. 답: 방금 것 칸에 넣었는가(알림의 뒷말, #90)
  open(document: WorkDocument): boolean
  // 방금 것을 되살린다(되살린 문서는 고친 것). 지금 문서가 고친 것이면 둘이 자리를 바꾸고, 아니면 방금 것 칸이 빈다.
  // 답: 방금 것 칸에 넣었는가. 방금 것이 없으면 아무 일도 없이 null
  restore(): boolean | null
  // 지금 문서의 이름을 바꾼다(고친 것이 된다, 되돌리기 기록에는 들어가지 않는다). 같은 이름이면 아무 일도 없다
  rename(name: string): void
  // 화면의 언어를 바꾼다(SPEC-021): 손대지 않은 예시면 그 언어의 이름으로 된 것으로 갈아 끼운다. 고친 것이 되지 않고 방금 것 칸도 그대로다.
  // 답: 갈아 끼운 문서. 고친 문서나 사람이 만든 문서, 이미 그 언어의 것이면 아무 일도 없이 null
  changeLanguage(language: NameLanguage): WorkDocument | null
  // 틀이 겹친다는 알림을 사람이 닫았다(SPEC-016). 지금 문서에 적혀 새로 고치거나 되살려도 남는다
  declineTidy(): void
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

  // 작업 공간을 바꾸고 저장을 미뤄 둔다. 같은 작업 공간이면 아무 일도 없다
  function change(workspace: Workspace): void {
    if (workspace === snapshot.workspace) return
    replace({ ...snapshot, workspace })
    saver.schedule(workspace)
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => snapshot,
    changeArchitecture(architecture) {
      change(changeCurrent(snapshot.workspace, { architecture }))
    },
    rename(name) {
      change(changeCurrent(snapshot.workspace, { name }))
    },
    changeLanguage(language) {
      const { current } = snapshot.workspace
      const translated = untouchedIn(current, language)
      if (translated === null || isOpenUntouched(current, translated)) return null
      change({ ...snapshot.workspace, current: translated })
      return translated
    },
    declineTidy() {
      change(declineTidy(snapshot.workspace))
    },
    open(document) {
      const opened = openDocument(snapshot.workspace, document)
      change(opened.workspace)
      return opened.kept
    },
    restore() {
      const restored = restoreKept(snapshot.workspace)
      if (restored === null) return null
      change(restored.workspace)
      return restored.kept
    },
    flush: saver.flush,
    saveNow() {
      saver.schedule(snapshot.workspace)
      saver.flush()
    },
  }
}
