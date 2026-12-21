// 이름 메뉴의 가로 자리 (SPEC-004 "이름 메뉴", design.md "이름 메뉴"). 화면 좌표(px)만 다루는 순수 함수다.
// 메뉴는 이름 단추 아래에 왼쪽 끝을 단추 왼쪽 끝에 맞춰 뜬다. 화면 오른쪽 끝(edge 여백)을 넘으면 오른쪽 끝을 화면 끝 여백에 맞추고,
// 그래도 화면보다 넓으면 왼쪽 끝 여백에 붙인다(＋ 의 종류 판 pickerFlip·뜬 정보 placeTip 과 같은 끝 여백)

// menu: 옮기지 않은(단추 왼쪽 끝에 맞춘) 메뉴의 왼쪽 끝과 폭. 답: 왼쪽으로 옮길 거리(0 이하)
export function menuShift(menu: { readonly left: number; readonly width: number }, viewportWidth: number, edge: number): number {
  const overflow = menu.left + menu.width - (viewportWidth - edge)
  if (overflow <= 0) return 0
  return Math.max(edge - menu.left, -overflow)
}
