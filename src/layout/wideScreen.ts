// 화면 폭의 경계 둘. CSS 변수는 미디어 쿼리에 쓸 수 없어 경계는 여기에만 둔다
// - 넓은 화면(wide, SPEC-003 "화면 틀"): 놓기 줄·설정 패널이 있고 옮기고 고를 수 있다. 그보다 좁으면 SPEC-002 화면 그대로(보기만)
// - 넉넉한 화면(roomy, SPEC-005 "그래프 띠"): 놓기 줄·패널 사이의 그래프가 이름표를 선 옆에 두고도 남을 만큼 길다. 위 줄의 비용 단추도 여기부터 긴 글자다(SPEC-013)
import { useState, useSyncExternalStore } from 'react'

export const WIDE_MIN_WIDTH = 760
const ROOMY_MIN_WIDTH = 1024

export type ScreenWidth = {
  wide(): boolean
  roomy(): boolean
  subscribe(listener: () => void): () => void
}

// 브라우저의 화면 폭(matchMedia)
export function browserScreenWidth(): ScreenWidth {
  const wide = matchMedia(`(min-width: ${WIDE_MIN_WIDTH}px)`)
  const roomy = matchMedia(`(min-width: ${ROOMY_MIN_WIDTH}px)`)
  return {
    wide: () => wide.matches,
    roomy: () => roomy.matches,
    subscribe(listener) {
      for (const query of [wide, roomy]) query.addEventListener('change', listener)
      return () => {
        for (const query of [wide, roomy]) query.removeEventListener('change', listener)
      }
    },
  }
}

// 지금 화면의 폭. 경계를 넘나들면 다시 그린다. 테스트는 source 를 넣는다
export function useScreenWidth(source?: ScreenWidth): { wide: boolean; roomy: boolean } {
  const [screenWidth] = useState(() => source ?? browserScreenWidth())
  const wide = useSyncExternalStore(screenWidth.subscribe, screenWidth.wide)
  const roomy = useSyncExternalStore(screenWidth.subscribe, screenWidth.roomy)
  return { wide, roomy }
}
