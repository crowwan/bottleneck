// 알림만 막았다 열 수 있는 계산 고리(SPEC-017 "들어가고 나오기"). 클러스터 안에 있는 동안 바깥 캔버스는 자리와 배율을 잃지 않게 그대로 두되,
// 보이지 않는 블록 · 길 · 점을 걸음마다 다시 그리지 않게 알림만 끊는다. 계산과 값(getResult …)은 원래 고리의 것 그대로다
import type { SimLoop } from './simLoop'

export type GatedLoop = SimLoop & {
  setOpen(open: boolean): void // 다시 열면 그동안 밀린 것을 한 번 알린다
}

export function createGatedLoop(loop: SimLoop): GatedLoop {
  const listeners = new Set<() => void>()
  let open = true
  return {
    ...loop,
    subscribe(listener) {
      listeners.add(listener)
      const stop = loop.subscribe(() => {
        if (open) listener()
      })
      return () => {
        listeners.delete(listener)
        stop()
      }
    },
    setOpen(next) {
      if (next === open) return
      open = next
      if (open) for (const listener of listeners) listener()
    },
  }
}
