// 알림 한 줄의 저장소(SPEC-004 "알림 한 줄", AC-37). React 를 모르는 작은 저장소다.
// - 하나만 보인다. 새 알림이 오면 앞의 것과 그 타이머를 바꾼다
// - 보통 알림은 4초 뒤 사라진다. 열지 못했다는 알림(showUntilClosed)은 닫기(close)나 다음 알림까지 남는다
// - 같은 글자의 알림이 이어서 오면 알림은 그대로 두고 4초만 다시 센다. 알림 영역의 글자가 같아 보조 기술은 다시 읽지 않는다
//   (같은 말을 되풀이하지 않는다)
// - 단추 달린 알림(showWithAction, SPEC-007 "새 버전 알림")도 닫기나 다음 알림까지 남는다. 사람이 닫은 것(닫기 · 단추)만 알려 주고,
//   다른 알림에 밀려 사라진 것은 알리지 않는다
// 타이머는 넣어 받는다(앱은 App 의 timer, 테스트는 src/test/frames.ts 의 manualTimer 로 손으로 넘긴다)

import type { Timer } from '../timer'

export const NOTICE_MS = 4000

// closable: 닫기(×)가 있는 알림. 저절로 사라지지 않는다
// action: 단추 하나. 단추 달린 알림에만 있다. run 은 누르면 부르는 것으로, 알림을 닫는 것까지 한다
export type Notice = { readonly text: string; readonly closable: boolean; readonly action?: NoticeAction }

export type NoticeAction = { readonly label: string; run(): void }

export type NoticeStore = {
  subscribe(listener: () => void): () => void
  get(): Notice | null
  // 4초 뒤 저절로 사라지는 알림
  show(text: string): void
  // 닫기나 다음 알림까지 남는 알림(열지 못했다는 알림)
  showUntilClosed(text: string): void
  // 단추 하나와 닫기가 있고, 누르거나 닫거나 다음 알림이 올 때까지 남는 알림.
  // 단추를 누르면 알림이 사라지고 → action.run → onClosedByPerson 차례로 부른다. 닫기는 onClosedByPerson 만.
  // 다른 알림에 밀리면 어느 것도 부르지 않는다. 돌려주는 것은 거두기다: 아직 떠 있으면 사라지고 아무것도 부르지 않는다
  showWithAction(text: string, action: NoticeAction, onClosedByPerson: () => void): () => void
  // 사람이 닫기(×)를 눌렀다
  close(): void
}

export function createNoticeStore(timer: Timer): NoticeStore {
  let notice: Notice | null = null
  let hideTimer: number | null = null
  // 떠 있는 알림을 사람이 닫으면 부를 것(단추 달린 알림만)
  let onClosed: (() => void) | null = null
  const listeners = new Set<() => void>()

  function stopTimer(): void {
    if (hideTimer === null) return
    timer.clear(hideTimer)
    hideTimer = null
  }

  function replace(next: Notice | null, onNextClosed: (() => void) | null = null): void {
    stopTimer()
    onClosed = onNextClosed
    // 단추 달린 알림은 글자가 같아도 바꾼다(단추가 하는 일이 다를 수 있다)
    const same =
      notice !== null &&
      next !== null &&
      notice.text === next.text &&
      notice.closable === next.closable &&
      notice.action === next.action
    if (!same && notice !== next) {
      notice = next
      for (const listener of listeners) listener()
    }
    if (notice !== null && !notice.closable) hideTimer = timer.set(() => replace(null), NOTICE_MS)
  }

  function showWithAction(text: string, action: NoticeAction, onClosedByPerson: () => void): () => void {
    const shown: Notice = {
      text,
      closable: true,
      action: {
        label: action.label,
        run() {
          // 이미 사라졌거나 밀려난 알림의 단추는 아무 일도 하지 않는다
          if (notice !== shown) return
          replace(null)
          action.run()
          onClosedByPerson()
        },
      },
    }
    replace(shown, onClosedByPerson)
    return () => {
      if (notice === shown) replace(null)
    }
  }

  function close(): void {
    const closed = onClosed
    replace(null)
    closed?.()
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => notice,
    show: (text) => replace({ text, closable: false }),
    showUntilClosed: (text) => replace({ text, closable: true }),
    showWithAction,
    close,
  }
}
