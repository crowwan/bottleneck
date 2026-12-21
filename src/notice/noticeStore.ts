// 알림 한 줄의 저장소(SPEC-004 "알림 한 줄", AC-37). React 를 모르는 작은 저장소다.
// - 하나만 보인다. 새 알림이 오면 앞의 것과 그 타이머를 바꾼다
// - 보통 알림은 4초 뒤 사라진다. 열지 못했다는 알림(showUntilClosed)은 닫기(close)나 다음 알림까지 남는다
// - 같은 글자의 알림이 이어서 오면 알림은 그대로 두고 4초만 다시 센다. 알림 영역의 글자가 같아 보조 기술은 다시 읽지 않는다
//   (같은 말을 되풀이하지 않는다)
// 타이머는 넣어 받는다(테스트는 src/test/frames.ts 의 manualTimer 로 손으로 넘긴다)

export const NOTICE_MS = 4000

export type NoticeTimer = {
  set(callback: () => void, milliseconds: number): number
  clear(handle: number): void
}

// closable: 닫기(×)가 있는 알림. 저절로 사라지지 않는다
export type Notice = { readonly text: string; readonly closable: boolean }

export type NoticeStore = {
  subscribe(listener: () => void): () => void
  get(): Notice | null
  // 4초 뒤 저절로 사라지는 알림
  show(text: string): void
  // 닫기나 다음 알림까지 남는 알림(열지 못했다는 알림)
  showUntilClosed(text: string): void
  close(): void
}

// 브라우저의 타이머
export const BROWSER_TIMER: NoticeTimer = {
  set: (callback, milliseconds) => window.setTimeout(callback, milliseconds),
  clear: (handle) => window.clearTimeout(handle),
}

export function createNoticeStore(timer: NoticeTimer = BROWSER_TIMER): NoticeStore {
  let notice: Notice | null = null
  let hideTimer: number | null = null
  const listeners = new Set<() => void>()

  function stopTimer(): void {
    if (hideTimer === null) return
    timer.clear(hideTimer)
    hideTimer = null
  }

  function replace(next: Notice | null): void {
    stopTimer()
    const same = notice !== null && next !== null && notice.text === next.text && notice.closable === next.closable
    if (!same && notice !== next) {
      notice = next
      for (const listener of listeners) listener()
    }
    if (notice !== null && !notice.closable) hideTimer = timer.set(() => replace(null), NOTICE_MS)
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => notice,
    show: (text) => replace({ text, closable: false }),
    showUntilClosed: (text) => replace({ text, closable: true }),
    close: () => replace(null),
  }
}
