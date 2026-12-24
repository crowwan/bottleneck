// 테스트가 넣어 주는 프레임과 탭 가림. 진짜 시계·requestAnimationFrame 대신 테스트가 "200ms 가 지났다"를 넣는다
import type { FrameSource, Visibility } from '../loop/simLoop'
import type { MotionPreference } from '../dots/dotDriver'
import type { ScreenWidth } from '../layout/wideScreen'
import type { Timer } from '../timer'
import type { PageHide } from '../doc/useWorkspace'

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

// 테스트가 넓히고 좁히는 화면 폭(760 이상인가). jsdom 에는 matchMedia 가 없다. roomy 가 false 면 넓은 동안에도 1024 미만이다
export function manualScreenWidth(wide = true, roomy = true): ManualScreenWidth {
  let value = wide
  const listeners = new Set<() => void>()
  return {
    wide: () => value,
    roomy: () => value && roomy,
    cornered: () => value && roomy,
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

export type ManualTimer = Timer & {
  // 시계를 ms 만큼 옮기고, 그 사이에 때가 된 콜백을 때 순서대로 부른다
  advance(milliseconds: number): void
  // 기다리는 콜백의 수
  readonly pending: number
}

// 테스트가 넘기는 타이머(setTimeout·clearTimeout 대신). 등록된 콜백을 손으로 넘긴 시간에 맞춰 직접 부른다
export function manualTimer(): ManualTimer {
  let now = 0
  let nextHandle = 1
  const waiting = new Map<number, { due: number; callback: () => void }>()
  return {
    set(callback, milliseconds) {
      const handle = nextHandle
      nextHandle += 1
      waiting.set(handle, { due: now + milliseconds, callback })
      return handle
    },
    clear(handle) {
      waiting.delete(handle)
    },
    advance(milliseconds) {
      const until = now + milliseconds
      for (;;) {
        // 때가 된 것 가운데 가장 이른 것부터(부른 콜백이 새로 건 것도 때가 되면 부른다)
        const due = [...waiting].filter(([, entry]) => entry.due <= until).sort(([, a], [, b]) => a.due - b.due)[0]
        if (due === undefined) break
        const [handle, entry] = due
        waiting.delete(handle)
        now = entry.due
        entry.callback()
      }
      now = until
    },
    get pending() {
      return waiting.size
    },
  }
}

export type ManualPageHide = PageHide & {
  // 페이지가 닫힌다(브라우저의 pagehide)
  fire(): void
}

// 테스트가 일으키는 페이지 닫힘
export function manualPageHide(): ManualPageHide {
  const listeners = new Set<() => void>()
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    fire() {
      for (const listener of listeners) listener()
    },
  }
}
