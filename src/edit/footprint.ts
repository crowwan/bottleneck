// 블록이 차지하는 자리와 겹침 (SPEC-003 "요소 놓기"). 놓기와 ＋ 가 비킬 때만 쓰고, 옮기기는 겹쳐도 막지 않는다
// src/edit 는 CSS 를 모르므로 블록 크기를 값으로 갖는다. 토큰(--block-w·--block-h)과 같은지는 src/styles/tokens.test.ts 가 본다

export type Spot = { readonly x: number; readonly y: number }
export type Rect = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

export const BLOCK_SIZE = { width: 116, height: 96 } as const
export const LABEL_SPACE = 24 // 블록 아래 가운데 이름표가 놓이는 높이(띄움 4px + 글자 한 줄 약 20px)
const BREATHING = 20 // 둘레의 숨 쉴 틈. 기준 예시의 간격(가로 200·세로 180)에서 서로 겹침이 되지 않는 값

// 블록 하나가 차지하는 상자(블록 + 아래 이름표 자리 + 둘레 틈)의 크기
const FOOTPRINT = { width: BLOCK_SIZE.width + 2 * BREATHING, height: BLOCK_SIZE.height + LABEL_SPACE + 2 * BREATHING }

// 왼쪽 위가 a, b 인 두 블록의 차지하는 상자가 겹치는가. 변이 맞닿기만 한 것은 겹침이 아니다
export function overlaps(a: Spot, b: Spot): boolean {
  return Math.abs(a.x - b.x) < FOOTPRINT.width && Math.abs(a.y - b.y) < FOOTPRINT.height
}

export function overlapsAny(blocks: readonly Spot[], spot: Spot): boolean {
  return blocks.some((block) => overlaps(block, spot))
}

// start 에서 시작해 어떤 블록과도 겹치지 않는 자리가 나올 때까지 step 씩 간다
export function freeSpot(blocks: readonly Spot[], start: Spot, step: Spot): Spot {
  let spot = start
  while (overlapsAny(blocks, spot)) spot = { x: spot.x + step.x, y: spot.y + step.y }
  return spot
}
