// 테스트가 넣어 주는 프레임과 탭 가림. 진짜 시계·requestAnimationFrame 대신 테스트가 "200ms 가 지났다"를 넣는다
import type { FrameSource, Visibility } from '../loop/simLoop'
import type { MotionPreference } from '../dots/dotDriver'
import type { ScreenWidth } from '../layout/wideScreen'

export type ManualFrames = FrameSource & {
  // 시계를 ms 만큼 옮기고, 기다리는 프레임이 있으면 그 시각으로 부른다
  advance(milliseconds: number): void
  // 기다리는 프레임 요청이 있는가
  readonly waiting: boolean
}

export function manualFrames(start = 1000): ManualFrames {
  let now = start
  let pending: { handle: number; callback: (time: number) => void } | null = null
  let nextHandle = 1
  return {
    request(callback) {
      pending = { handle: nextHandle, callback }
      nextHandle += 1
      return pending.handle
    },
    cancel(handle) {
      if (pending?.handle === handle) pending = null
    },
    advance(milliseconds) {
      now += milliseconds
      const due = pending
      pending = null
      due?.callback(now)
    },
    get waiting() {
      return pending !== null
    },
  }
}

export type ManualVisibility = Visibility & {
  set(hidden: boolean): void
  // 지금 듣고 있는 쪽의 수
  readonly listening: number
}

export function manualVisibility(): ManualVisibility {
  let hidden = false
  const listeners = new Set<() => void>()
  return {
    hidden: () => hidden,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(value) {
      hidden = value
      for (const listener of listeners) listener()
    },
    get listening() {
      return listeners.size
    },
  }
}

export type ManualMotion = MotionPreference & {
  set(reduced: boolean): void
  // 바뀐 알림 없이 값만 바꾼다(브라우저가 change 를 보내지 않는 경우)
  setQuietly(reduced: boolean): void
}

// 테스트가 켜고 끄는 동작 줄이기(prefers-reduced-motion)
export function manualMotion(reduced = false): ManualMotion {
  let value = reduced
  const listeners = new Set<() => void>()
  return {
    reduced: () => value,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(next) {
      value = next
      for (const listener of listeners) listener()
    },
    setQuietly(next) {
      value = next
    },
  }
}

export type ManualScreenWidth = ScreenWidth & { set(wide: boolean): void }

// 테스트가 넓히고 좁히는 화면 폭(760 이상인가). jsdom 에는 matchMedia 가 없다
export function manualScreenWidth(wide = true): ManualScreenWidth {
  let value = wide
  const listeners = new Set<() => void>()
  return {
    wide: () => value,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(next) {
      value = next
      for (const listener of listeners) listener()
    },
  }
}
