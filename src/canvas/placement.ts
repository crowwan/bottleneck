// 캔버스가 밖(App)에 내주는 작은 길: 놓기 줄에서 놓을 자리(SPEC-003 "요소 놓기"), 포커스, 전체 보기, 새 요소 따라가기.
// 화면 좌표 → 캔버스 좌표는 React Flow 의 screenToFlowPosition 이라 ReactFlowProvider 안에서만 구할 수 있다.
// 자리는 블록의 가운데가 그 점(포인터·보이는 곳의 가운데)에 오는 블록 왼쪽 위다. 20px 격자에는 놓기 명령이 맞춘다

import type { Kind } from '../sim/architecture'
import type { Selection } from './selection'

export type Spot = { readonly x: number; readonly y: number }
export type Size = { readonly width: number; readonly height: number }
// 놓을 자리, 또는 끼워질 연결의 id(SPEC-015. 자리는 명령이 앞뒤 사이로 정한다)
export type DropPlace = { readonly spot: Spot } | { readonly connection: string }
export type ScreenRect = { readonly left: number; readonly top: number; readonly width: number; readonly height: number }

export type CanvasPlacement = {
  // 보이는 곳의 가운데(밀고 확대한 지금 화면 그대로). 넓은 화면은 조각에 가려지지 않는 안쪽 영역의 가운데다(SPEC-014). 캔버스가 아직 없으면 null
  centerSpot(): Spot | null
  // 화면 좌표의 포인터 자리. 캔버스 밖이거나 위에 뜬 조각 · 카드 위면 null(아무것도 놓지 않는다)
  dropPlace(kind: Kind, clientX: number, clientY: number): DropPlace | null
  // 놓기 줄에서 끄는 동안: 올리면 뜨는 정보를 닫고 띄우지 않는다
  dragStart(): void
  dragOver(kind: Kind, clientX: number, clientY: number): boolean // 놓으면 끼워질 연결을 파랗게 하고 안내를 띄운다. 끼워지는가
  dragEnd(): void
  // 고른 것을 지운 뒤 포커스를 캔버스로(사라진 단추·블록에 남지 않게, SPEC-003 "지우기")
  focus(): void
  // 새 요소의 블록에 포커스를 넘긴다(숫자 키로 놓기 · 복제, SPEC-009. ＋ 판은 캔버스 안에서 바로 넘긴다). 아직 그려지지 않았으면 그려진 뒤에 받는다
  focusElement(id: string): void
  // 풀 것으로 포커스를 돌려보낸다: 요소 하나는 그 블록, 클러스터는 틀의 머리, 리전은 이름표, 그 밖(연결 · 여럿)은 캔버스.
  // 카드나 ＋ 는 풀면 사라져 그 안에 있던 포커스가 갈 곳이 없다(SPEC-014). 풀기 바로 앞에 부른다
  focusSelection(selection: Selection): void
  // 고른 것은 그대로 두고 그것에 포커스를 준다(E 로 들어갔다가 나올 때, SPEC-017). focusSelection 은 풀면서 다시 그려지는 블록을 기다리는데,
  // 여기서는 다시 그려질 일이 없어 바로 준다
  focusPicked(selection: Selection): void
  // 그 리전(id)의 클러스터 틀이 화면에 있는 네모(SPEC-017 의 들어가고 나오는 움직임). 틀이 없으면 null
  clusterBox(region: string): DOMRect | null
  // 그 리전의 틀의 머리에 있는 들어가기 단추에 포커스를 준다(그 단추로 들어갔다가 나올 때, SPEC-017)
  focusEnter(region: string): void
  // 리전(id)의 이름표에 포커스를 준다. 뜻 한 줄은 뜨지 않는다(리전 복제, SPEC-018)
  focusRegion(region: string): void
  // 캔버스 단추 "전체 보기"와 같다(F 키, SPEC-009)
  fitView(): void
  // 이 자리의 블록들이 보이는 곳을 벗어났으면 보이게 화면을 민다(새로 놓거나 복제한 것, SPEC-009). 다 보이면 그대로.
  // 새 요소는 고른 상태라 카드의 자리도 보이는 곳이 아니다(SPEC-014)
  reveal(spots: readonly Spot[]): void
}

export function isInside(rect: ScreenRect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height
}

// 캔버스 좌표의 한 점에 가운데가 오는 블록의 왼쪽 위
export function blockSpotAround(center: Spot, block: Size): Spot {
  return { x: center.x - block.width / 2, y: center.y - block.height / 2 }
}
