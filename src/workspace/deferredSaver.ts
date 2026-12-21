// 미루는 저장기 (SPEC-004 "저장하는 때")
// 쓰는 법: 바뀔 때마다 schedule(값) → 0.5초 동안 더 오지 않으면 save 를 한 번 부른다(그 안에 또 오면 다시 0.5초).
// 탭이 가려지거나 닫힐 때는 flush() — 기다리던 것을 바로 저장한다. 결과(됨·실패)는 onResult 로 알린다.
// 타이머는 넣어 받는다(브라우저에서는 setTimeout·clearTimeout, 테스트는 손으로 넘기는 타이머)
import type { SaveResult } from './storage'

export const SAVE_DELAY_MS = 500

export type SaveTimer = {
  set(callback: () => void, delay: number): number
  clear(handle: number): void
}

export type DeferredSaver<T> = {
  schedule(value: T): void
  flush(): void
}

export function createDeferredSaver<T>(options: {
  readonly timer: SaveTimer
  readonly save: (value: T) => SaveResult
  readonly onResult?: (result: SaveResult) => void
}): DeferredSaver<T> {
  const { timer, save, onResult } = options
  let pending: { readonly value: T; readonly handle: number } | null = null
  // 마지막으로 저장에 성공한 값. 같은 값(===)이 다시 오면 쓰지 않는다
  let lastSaved: { readonly value: T } | null = null

  function cancelPending() {
    if (pending !== null) timer.clear(pending.handle)
    pending = null
  }

  function flush() {
    if (pending === null) return
    const { value } = pending
    cancelPending()
    const result = save(value)
    lastSaved = result.ok ? { value } : null
    onResult?.(result)
  }

  return {
    schedule(value) {
      cancelPending()
      if (lastSaved !== null && lastSaved.value === value) return
      pending = { value, handle: timer.set(flush, SAVE_DELAY_MS) }
    },
    flush,
  }
}
