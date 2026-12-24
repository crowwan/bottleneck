// 올리면 뜨는 정보의 자리 (SPEC-002 "올리면 뜨는 정보", AC-20·21·24). 화면 좌표(px)만 다루는 순수 함수다.
// 기준의 오른쪽 아래에 간격(--tip-gap)만큼 떨어져 뜨고, 보이는 곳(화면이나 안쪽 영역)의 끝(--tip-edge 여백)을 넘으면 그 축만 반대쪽으로 뒤집는다.
// 뒤집어도 들어가지 않으면(좁은 화면) 끝 여백에 붙인다. 캔버스의 확대·축소와 상관없이 화면 좌표로 놓는다

// 뜬 것을 비켜 놓을 기준. 포인터는 크기가 없는 점, 포커스는 블록의 옆
export type TipAnchor = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }
export type Size = { readonly width: number; readonly height: number }
export type TipSpacing = {
  readonly gap: number // 기준과 뜬 것 사이
  readonly edge: number // 화면 끝과 뜬 것 사이의 가장 작은 거리
}

// 포인터 자리
export function pointAnchor(x: number, y: number): TipAnchor {
  return { left: x, top: y, right: x, bottom: y }
}

// 블록 옆: 가로는 블록의 양옆, 세로는 블록의 위 끝에서 내려온다
export function sideAnchor(block: TipAnchor): TipAnchor {
  return { left: block.left, top: block.top, right: block.right, bottom: block.top }
}

// 뜬 것의 왼쪽 위
export function placeTip(anchor: TipAnchor, size: Size, viewport: Size, spacing: TipSpacing): { left: number; top: number } {
  return placeTipWithin(anchor, size, { left: 0, top: 0, right: viewport.width, bottom: viewport.height }, spacing)
}

// 화면이 아니라 화면의 한 네모(조각에 가려지지 않는 안쪽 영역, SPEC-014) 안에서
export function placeTipWithin(anchor: TipAnchor, size: Size, bound: TipAnchor, { gap, edge }: TipSpacing): { left: number; top: number } {
  return {
    left: along(anchor.left, anchor.right, size.width, bound.left + edge, bound.right - edge, gap),
    top: along(anchor.top, anchor.bottom, size.height, bound.top + edge, bound.bottom - edge, gap),
  }
}

// 네모의 네 끝
export function edgesOf({ x, y, width, height }: { x: number; y: number; width: number; height: number }): TipAnchor {
  return { left: x, top: y, right: x + width, bottom: y + height }
}

// 한 축(from~to 안): 기준 뒤(after)에 놓고, 끝을 넘으면 기준 앞(before)으로, 그래도 모자라면 끝에 붙인다
export function along(before: number, after: number, length: number, from: number, to: number, gap: number): number {
  const start = after + gap
  if (start >= from && start + length <= to) return start
  const flipped = before - gap - length
  if (flipped >= from && flipped + length <= to) return flipped
  return Math.max(from, Math.min(start, to - length))
}
