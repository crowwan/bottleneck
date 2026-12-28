// 화면의 "문서 쪽"(SPEC-004): 작업 공간 저장소(src/workspace/workspaceStore.ts)를 처음 한 번 만들고 브라우저에 잇는 훅.
// - 처음 문서: 넘겨받은 문서가 있으면 그것(저장소를 읽지 않는다 — 테스트가 특정 아키텍처로 시작하는 길), 없으면 저장소를 읽는다
// - 읽지 못한 저장 값: 알림을 띄우고 지금 작업 공간(기준 예시)으로 바로 덮어쓴다(새로 고칠 때마다 알림이 되풀이되지 않게)
// - 탭이 가려지거나(visibilitychange) 닫힐 때(pagehide) 기다리던 저장을 바로 한다
// - 저장이 실패하면 알림 한 번(실패가 이어지는 동안은 다시 띄우지 않는다 — 저장소가 정한다)
// 뒤 이슈(이름 메뉴·방금 것·파일)는 돌려받은 저장소의 전이를 부른다
import { useEffect, useState } from 'react'
import { getLanguage } from '../language/language'
import { noticeWords } from '../language/words/notice'
import type { Visibility } from '../loop/simLoop'
import type { NoticeStore } from '../notice/noticeStore'
import type { Timer } from '../timer'
import type { WorkDocument } from '../workspace/document'
import { loadWorkspace, type KeyValueStorage, type LoadResult } from '../workspace/storage'
import { createWorkspaceStore, type WorkspaceStore } from '../workspace/workspaceStore'

// 페이지가 닫힐 때를 알리는 곳(브라우저의 pagehide). 테스트는 src/test/frames.ts 의 manualPageHide
export type PageHide = {
  subscribe(listener: () => void): () => void
}

export const browserPageHide: PageHide = {
  subscribe(listener) {
    window.addEventListener('pagehide', listener)
    return () => window.removeEventListener('pagehide', listener)
  },
}

// 브라우저의 localStorage. 사생활 보호 모드 등에서는 꺼내기만 해도 던질 수 있어 그때는 없는 것(null)으로 본다
export function browserStorage(): KeyValueStorage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

type WorkspaceOptions = {
  initialDocument?: WorkDocument
  storage: KeyValueStorage | null // null 이면 저장소가 없는 것
  timer: Timer
  notices: NoticeStore
  visibility: Visibility
  pageHide: PageHide
}

type OpenedWorkspace = {
  readonly workspace: WorkspaceStore
  // 저장된 것을 읽지 못해 예시로 열었는가(알림은 여기서 띄운다)
  readonly unreadable: boolean
}

export function useWorkspace({ initialDocument, storage, timer, notices, visibility, pageHide }: WorkspaceOptions): OpenedWorkspace {
  // 저장소·타이머·알림은 처음 받은 것을 쓴다(프레임·탭 가림과 같은 규칙)
  const [start] = useState(() => {
    const loaded: LoadResult = initialDocument
      ? { workspace: { current: initialDocument, kept: null }, unreadable: false }
      : loadWorkspace(storage, getLanguage())
    const store = createWorkspaceStore({
      initial: loaded.workspace,
      storage,
      timer,
      onSaveFailed: () => notices.show(() => noticeWords().saveFailed),
    })
    return { store, unreadable: loaded.unreadable }
  })
  const { store } = start

  // 읽지 못한 저장 값. 알림은 캔버스가 그려진 뒤에 띄운다(알림 영역이 붙은 뒤 글자가 들어가야 보조 기술이 읽는다)
  useEffect(() => {
    if (!start.unreadable) return
    notices.show(() => noticeWords().unreadable)
    start.store.saveNow()
  }, [start, notices])

  useEffect(() => {
    const stopVisibility = visibility.subscribe(() => {
      if (visibility.hidden()) store.flush()
    })
    const stopPageHide = pageHide.subscribe(store.flush)
    return () => {
      stopVisibility()
      stopPageHide()
    }
  }, [store, visibility, pageHide])

  return { workspace: store, unreadable: start.unreadable }
}
