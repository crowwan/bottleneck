// 넓은 화면인가 (SPEC-003 "화면 틀"). 폭 760px 이상이면 놓기 줄·설정 패널이 있고 옮기고 고를 수 있다.
// 그보다 좁으면 SPEC-002 화면 그대로(보기만). CSS 변수는 미디어 쿼리에 쓸 수 없어 경계는 여기에만 둔다
import { useState, useSyncExternalStore } from 'react'

export const WIDE_MIN_WIDTH = 760

export type ScreenWidth = {
  wide(): boolean
  subscribe(listener: () => void): () => void
}

// 브라우저의 화면 폭(matchMedia)
export function browserScreenWidth(): ScreenWidth {
  const query = matchMedia(`(min-width: ${WIDE_MIN_WIDTH}px)`)
  return {
    wide: () => query.matches,
    subscribe(listener) {
      query.addEventListener('change', listener)
      return () => query.removeEventListener('change', listener)
    },
  }
}

// 넓은 화면인가. 폭이 경계를 넘나들면 다시 그린다. 테스트는 source 를 넣는다
export function useWideScreen(source?: ScreenWidth): boolean {
  const [screenWidth] = useState(() => source ?? browserScreenWidth())
  return useSyncExternalStore(screenWidth.subscribe, screenWidth.wide)
}
