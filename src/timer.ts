// 넣어 받는 타이머(setTimeout·clearTimeout 의 모양). 알림의 4초(src/notice)와 저장을 미루는 0.5초(src/workspace)가 같이 쓴다.
// 순수 모듈은 타입만 가져오고, 브라우저 값(BROWSER_TIMER)은 화면 쪽이 넣는다. 테스트는 src/test/frames.ts 의 manualTimer
export type Timer = {
  set(callback: () => void, milliseconds: number): number
  clear(handle: number): void
}

// 브라우저의 타이머
export const BROWSER_TIMER: Timer = {
  set: (callback, milliseconds) => window.setTimeout(callback, milliseconds),
  clear: (handle) => window.clearTimeout(handle),
}
