// 예시 작은 그림(SPEC-004 "예시 작은 그림"): 아키텍처의 요소 자리(x, y)만 줄여 네모와 선으로 그린다.
// 종류 그림은 그리지 않는다. 그림 좌표는 THUMB_VIEW 이고 화면 크기는 CSS(--doc-thumb-w)가 정한다. 순수 함수
import { BLOCK_SIZE } from '../edit/footprint'
import type { Architecture } from '../sim/architecture'

// 그림 좌표의 칸(가로·세로). 메뉴 줄의 글자 두 줄 높이와 비슷한 비율
export const THUMB_VIEW = { width: 64, height: 36 } as const
// 칸 둘레의 틈(그림 좌표)
const PAD = 4
// 가장 큰 배율. 요소가 하나·둘뿐이어도 칸을 꽉 채우지 않고 예시의 블록과 비슷한 크기로 그린다
const MAX_SCALE = 0.08

export type ThumbBox = { readonly id: string; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export type ThumbLine = { readonly id: string; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }
export type Thumbnail = { readonly boxes: readonly ThumbBox[]; readonly lines: readonly ThumbLine[] }

// 요소 자리의 범위를 칸에 맞춰 같은 배율로 줄이고 가운데에 둔다. 요소가 없으면 빈 칸
export function thumbnailOf({ elements, connections }: Architecture): Thumbnail {
  if (elements.length === 0) return { boxes: [], lines: [] }
  const left = Math.min(...elements.map((element) => element.x))
  const top = Math.min(...elements.map((element) => element.y))
  // 범위는 블록 크기를 더해 잰다. 요소 하나이거나 한 줄로만 놓여도 범위가 0 이 아니다(0 으로 나누지 않는다)
  const spanX = Math.max(...elements.map((element) => element.x)) + BLOCK_SIZE.width - left
  const spanY = Math.max(...elements.map((element) => element.y)) + BLOCK_SIZE.height - top
  const scale = Math.min((THUMB_VIEW.width - PAD * 2) / spanX, (THUMB_VIEW.height - PAD * 2) / spanY, MAX_SCALE)
  const offsetX = (THUMB_VIEW.width - spanX * scale) / 2
  const offsetY = (THUMB_VIEW.height - spanY * scale) / 2

  const boxes = elements.map(
    (element): ThumbBox => ({
      id: element.id,
      x: offsetX + (element.x - left) * scale,
      y: offsetY + (element.y - top) * scale,
      width: BLOCK_SIZE.width * scale,
      height: BLOCK_SIZE.height * scale,
    }),
  )
  const centers = new Map(boxes.map((box) => [box.id, { x: box.x + box.width / 2, y: box.y + box.height / 2 }]))
  const lines = connections.flatMap((connection): ThumbLine[] => {
    const from = centers.get(connection.from)
    const to = centers.get(connection.to)
    return from && to ? [{ id: connection.id, x1: from.x, y1: from.y, x2: to.x, y2: to.y }] : []
  })
  return { boxes, lines }
}
