// 캔버스가 밖(App)에 내주는 작은 길: 놓기 줄에서 놓을 자리(SPEC-003 "요소 놓기"), 포커스, 전체 보기, 새 요소 따라가기.
// 화면 좌표 → 캔버스 좌표는 React Flow 의 screenToFlowPosition 이라 ReactFlowProvider 안에서만 구할 수 있다.
// 자리는 블록의 가운데가 그 점(포인터·보이는 곳의 가운데)에 오는 블록 왼쪽 위다. 20px 격자에는 놓기 명령이 맞춘다

export type Spot = { readonly x: number; readonly y: number }
export type Size = { readonly width: number; readonly height: number }
export type ScreenRect = { readonly left: number; readonly top: number; readonly width: number; readonly height: number }

export type CanvasPlacement = {
  // 보이는 곳의 가운데(밀고 확대한 지금 화면 그대로). 캔버스가 아직 없으면 null
  centerSpot(): Spot | null
  // 화면 좌표의 포인터 자리. 캔버스 밖이거나 위에 뜬 조각 · 카드 위면 null(아무것도 놓지 않는다)
  dropSpot(clientX: number, clientY: number): Spot | null
  // 놓기 줄에서 끄는 동안: 올리면 뜨는 정보를 닫고 띄우지 않는다
  dragStart(): void
  dragEnd(): void
  // 고른 것을 지운 뒤 포커스를 캔버스로(사라진 단추·블록에 남지 않게, SPEC-003 "지우기")
  focus(): void
  // 새 요소의 블록에 포커스를 넘긴다(숫자 키로 놓기 · 복제, SPEC-009. ＋ 판은 캔버스 안에서 바로 넘긴다). 아직 그려지지 않았으면 그려진 뒤에 받는다
  focusElement(id: string): void
  // 캔버스 단추 "전체 보기"와 같다(F 키, SPEC-009)
  fitView(): void
  // 이 자리의 블록들이 보이는 곳을 벗어났으면 보이게 화면을 민다(새로 놓거나 복제한 것, SPEC-009). 다 보이면 그대로
  reveal(spots: readonly Spot[]): void
}

export function isInside(rect: ScreenRect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height
}

export function centerOf(rect: ScreenRect): Spot {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

// 캔버스 좌표의 한 점에 가운데가 오는 블록의 왼쪽 위
export function blockSpotAround(center: Spot, block: Size): Spot {
  return { x: center.x - block.width / 2, y: center.y - block.height / 2 }
}
