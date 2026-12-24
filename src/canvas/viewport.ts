// 캔버스의 보이는 자리: 확대의 끝, 전체 보기, 처음 보이는 자리 (SPEC-002 "캔버스", AC-3·AC-26), 새 요소 따라가기(SPEC-009).
// 보이는 곳(area)은 캔버스에서 위에 뜬 조각에 가려지지 않는 네모다(innerArea.ts, SPEC-014). 조각이 없는 좁은 화면은 캔버스 전체
import { getViewportForBounds, type Rect, type Viewport } from '@xyflow/react'
import { BLOCK_SIZE, LABEL_SPACE } from '../edit/footprint'
import type { Spot } from './placement'

// 확대의 끝. 0.25 는 폭 390 화면에도 기준 예시(가로 약 900)가 다 들어오고 요소 30개 아키텍처도 한 화면에 담기는 값,
// 2 는 블록 안 글자(12px 안팎)가 본문 글자보다 커지는 데서 멈추는 값
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 2

// 전체 보기: 모든 요소가 들어오게 맞추되 설계한 크기(1배)보다 키우지 않는다.
// 둘레 여백은 블록 위 배지와 아래 이름표(요소 크기에 들어가지 않는다)가 잘리지 않을 만큼
const FIT_PADDING = 48
const FIT_MAX_ZOOM = 1

// 블록의 큰 숫자(--text-canvas-num 12.5px)가 화면에서 11px 아래로 내려가지 않는 배율. 그 아래는 읽기 어렵다(#29)
export const READABLE_ZOOM = 0.88

// 요소의 범위에 가장 바깥의 틀(diagramRects.ts, 클러스터 틀도 그 안에 있다)을 더한 것. 전체 보기와 처음 자리가 이것을 맞춘다(SPEC-010 AC-20, SPEC-016)
export function boundsWithFrame(bounds: Rect, frame: Rect | null): Rect {
  if (frame === null) return bounds
  const x = Math.min(bounds.x, frame.x)
  const y = Math.min(bounds.y, frame.y)
  const right = Math.max(bounds.x + bounds.width, frame.x + frame.width)
  const bottom = Math.max(bounds.y + bounds.height, frame.y + frame.height)
  return { x, y, width: right - x, height: bottom - y }
}

// 조각이 뜬 넓은 화면의 둘레 여백(SPEC-016): 안쪽 영역이 이미 조각에서 --piece-gap 떨어져 있고, 맞추는 네모가 배지와 이름표까지 감싼다.
// 틀의 선(--edge-w)이 반쯤 네모 밖으로 나오는 만큼만 남긴다. 48 을 남기면 기준 예시가 0.75배로 줄어 글자가 작아진다
export const FRAMED_PADDING = 1

// "전체 보기"의 자리. 안쪽 화면(SPEC-017)은 그림의 네모에 이름표까지 들어 있어 padding 을 줄여 부른다
export function fitViewport(bounds: Rect, area: Rect, padding = FIT_PADDING): Viewport {
  const { x, y, zoom } = getViewportForBounds(bounds, area.width, area.height, MIN_ZOOM, FIT_MAX_ZOOM, `${padding}px`)
  return { x: x + area.x, y: y + area.y, zoom }
}

// 좁은 화면의 처음 보이는 자리. 모두 맞춰 넣을 수 있으면 "전체 보기"와 같다.
// 맞춰 넣으려면 읽히는 배율 아래로 줄여야 하는 좁은 화면(폰)에서는 읽히는 배율에서 왼쪽 끝(발생원 쪽)부터 보이고,
// 나머지는 밀어서 본다. 세로는 들어가면 가운데(여백은 남는 만큼. 틀이 배지와 이름표까지 감싸고 있다), 넘치면 위쪽 끝부터
export function initialViewport(bounds: Rect, area: Rect): Viewport {
  const fit = fitViewport(bounds, area)
  if (fit.zoom >= READABLE_ZOOM) return fit

  const zoom = READABLE_ZOOM
  const height = bounds.height * zoom
  const top = height <= area.height ? (area.height - height) / 2 : FIT_PADDING
  return { x: area.x + FIT_PADDING - bounds.x * zoom, y: area.y + top - bounds.y * zoom, zoom }
}

// 이 자리(블록 왼쪽 위)의 블록들이 다 보이게 하는 자리(SPEC-009 "복제"). 이름표까지 이미 다 보이면 null(움직이지 않는다).
// 확대는 그대로 두고 둘레 여백 안으로 들어올 만큼만 민다. 묶음이 보이는 곳보다 크면 묶음을 "전체 보기"의 여백과 배율로 맞춘다
export function revealViewport(spots: readonly Spot[], current: Viewport, area: Rect): Viewport | null {
  if (spots.length === 0 || area.width === 0 || area.height === 0) return null
  const bounds = blockBounds(spots)
  const { left, top, right, bottom } = onScreen(bounds, current)
  const end = { x: area.x + area.width, y: area.y + area.height }
  if (left >= area.x && top >= area.y && right <= end.x && bottom + LABEL_SPACE * current.zoom <= end.y) return null

  if (right - left + FIT_PADDING * 2 > area.width || bottom - top + FIT_PADDING * 2 > area.height) {
    return fitViewport(bounds, area)
  }
  return shifted(current, shiftInside(left, right, area.x, area.width), shiftInside(top, bottom, area.y, area.height))
}

// 고른 블록이 카드의 자리(card)에 조금이라도 걸치면 이름표까지 카드 밖(area)에 다 보이게 하는 자리(SPEC-014 AC-11).
// 걸치지 않으면 null(움직이지 않는다). 고르기만 했으므로 확대는 늘 그대로 둔다
export function uncoverViewport(spot: Spot, current: Viewport, card: Rect, area: Rect): Viewport | null {
  const { left, top, right, bottom } = onScreen({ ...spot, width: BLOCK_SIZE.width, height: BLOCK_SIZE.height + LABEL_SPACE }, current)
  const covered = left < card.x + card.width && right > card.x && top < card.y + card.height && bottom > card.y
  if (!covered) return null
  return shifted(current, shiftInside(left, right, area.x, area.width), shiftInside(top, bottom, area.y, area.height))
}

// 화면의 한 점(포인터) 아래의 것을 그 자리에 두고 factor 배로. 끝(MIN_ZOOM · MAX_ZOOM)에 닿으면 멈춘다.
// 바깥 캔버스의 밀기 · 확대는 React Flow 가 하고, 여기 셋은 안쪽 화면(SPEC-017)이 쓴다
export function zoomAround(current: Viewport, factor: number, point: Spot): Viewport {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.zoom * factor))
  const grown = zoom / current.zoom
  return { zoom, x: point.x - (point.x - current.x) * grown, y: point.y - (point.y - current.y) * grown }
}

// 두 손가락: 벌린 만큼 커지고 가운데를 따라 밀린다
export function followFingers(current: Viewport, before: readonly [Spot, Spot], after: readonly [Spot, Spot]): Viewport {
  const [apart, apartNow] = [distanceOf(before), distanceOf(after)]
  const [middle, middleNow] = [middleOf(before), middleOf(after)]
  return shifted(zoomAround(current, apart === 0 ? 1 : apartNow / apart, middle), middleNow.x - middle.x, middleNow.y - middle.y)
}

const distanceOf = ([a, b]: readonly [Spot, Spot]): number => Math.hypot(a.x - b.x, a.y - b.y)
const middleOf = ([a, b]: readonly [Spot, Spot]): Spot => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// 휠 한 번에 몇 배가 되는가. 바깥 캔버스(React Flow)와 같은 빠르기다.
// deltaMode 1 은 줄 단위로 오는 휠, pinch 는 트랙패드로 벌리기(브라우저가 Ctrl + 휠로 준다. 값이 작아 크게 센다)
export function wheelFactor({ deltaY, deltaMode, pinch }: { deltaY: number; deltaMode: number; pinch: boolean }): number {
  const unit = deltaMode === 1 ? 0.05 : deltaMode === 0 ? 0.002 : 1
  return 2 ** (-deltaY * unit * (pinch ? 10 : 1))
}

function blockBounds(spots: readonly Spot[]): Rect {
  const x = Math.min(...spots.map((spot) => spot.x))
  const y = Math.min(...spots.map((spot) => spot.y))
  const right = Math.max(...spots.map((spot) => spot.x)) + BLOCK_SIZE.width
  const bottom = Math.max(...spots.map((spot) => spot.y)) + BLOCK_SIZE.height
  return { x, y, width: right - x, height: bottom - y }
}

// 캔버스 좌표의 네모가 지금 화면에서 차지하는 네 끝
function onScreen({ x, y, width, height }: Rect, { x: panX, y: panY, zoom }: Viewport) {
  const [left, top] = [x * zoom + panX, y * zoom + panY]
  return { left, top, right: left + width * zoom, bottom: top + height * zoom }
}

// 배율은 그대로 두고 민다(화면의 px)
export function shifted(current: Viewport, x: number, y: number): Viewport {
  return { zoom: current.zoom, x: current.x + x, y: current.y + y }
}

// start~end 가 from 에서 length 만큼의 여백 안에 들어오게 밀 만큼. 여백까지 둘 자리가 없으면 가운데에
function shiftInside(start: number, end: number, from: number, length: number): number {
  const padding = Math.min(FIT_PADDING, (length - (end - start)) / 2)
  if (start < from + padding) return from + padding - start
  return Math.min(0, from + length - padding - end)
}
