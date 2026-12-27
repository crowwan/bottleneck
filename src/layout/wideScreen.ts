// 화면 폭의 경계 셋. CSS 변수는 미디어 쿼리에 쓸 수 없어 경계는 여기에만 둔다
// - 넓은 화면(wide, SPEC-003 "화면 틀"): 놓기 줄·설정 패널이 있고 옮기고 고를 수 있다. 그보다 좁으면 SPEC-002 화면 그대로(보기만)
// - 넉넉한 화면(roomy, SPEC-014): 요약 조각에 응답 시간·오류율이, 조작 조각에 트래픽 슬라이더가 있고 비용 단추가 긴 글자다(SPEC-013). 그보다 좁으면 조작 조각이 창의 왼쪽 끝까지 온다
// - 구석이 빈 화면(cornered, SPEC-016): 조작 조각의 왼쪽에 "전체 보기"와 "정리"가 나란히 든다. (폭 − 조작 조각 744) ÷ 2 가 단추 둘과 양쪽 띄움(164)보다 넓다. 744 로 줄인 뒤(#371)에는 1072 부터 들지만 경계는 776 일 때의 것을 그대로 둔다
import { useState, useSyncExternalStore } from 'react'

export const WIDE_MIN_WIDTH = 760
const ROOMY_MIN_WIDTH = 1024
const CORNERED_MIN_WIDTH = 1104

export type ScreenWidth = {
  wide(): boolean
  roomy(): boolean
  cornered(): boolean
  subscribe(listener: () => void): () => void
}

// 브라우저의 화면 폭(matchMedia)
export function browserScreenWidth(): ScreenWidth {
  const wide = matchMedia(`(min-width: ${WIDE_MIN_WIDTH}px)`)
  const roomy = matchMedia(`(min-width: ${ROOMY_MIN_WIDTH}px)`)
  const cornered = matchMedia(`(min-width: ${CORNERED_MIN_WIDTH}px)`)
  return {
    wide: () => wide.matches,
    roomy: () => roomy.matches,
    cornered: () => cornered.matches,
    subscribe(listener) {
      for (const query of [wide, roomy, cornered]) query.addEventListener('change', listener)
      return () => {
        for (const query of [wide, roomy, cornered]) query.removeEventListener('change', listener)
      }
    },
  }
}

// 지금 화면의 폭. 경계를 넘나들면 다시 그린다. 테스트는 source 를 넣는다
export function useScreenWidth(source?: ScreenWidth): { wide: boolean; roomy: boolean; cornered: boolean } {
  const [screenWidth] = useState(() => source ?? browserScreenWidth())
  const wide = useSyncExternalStore(screenWidth.subscribe, screenWidth.wide)
  const roomy = useSyncExternalStore(screenWidth.subscribe, screenWidth.roomy)
  const cornered = useSyncExternalStore(screenWidth.subscribe, screenWidth.cornered)
  return { wide, roomy, cornered }
}
