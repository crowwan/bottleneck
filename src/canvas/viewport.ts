// 캔버스의 보이는 자리: 확대의 끝, 전체 보기, 처음 보이는 자리 (SPEC-002 "캔버스", AC-3·AC-26), 새 요소 따라가기(SPEC-009)
import { getViewportForBounds, type Rect, type Viewport } from '@xyflow/react'
import { BLOCK_SIZE, LABEL_SPACE } from '../edit/footprint'
import type { Size, Spot } from './placement'

// 확대의 끝. 0.25 는 폭 390 화면에도 기준 예시(가로 약 900)가 다 들어오고 요소 30개 아키텍처도 한 화면에 담기는 값,
// 2 는 블록 안 글자(12px 안팎)가 본문 글자보다 커지는 데서 멈추는 값
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 2

// 전체 보기: 모든 요소가 들어오게 맞추되 설계한 크기(1배)보다 키우지 않는다.
// 둘레 여백은 블록 위 배지와 아래 이름표(요소 크기에 들어가지 않는다)가 잘리지 않을 만큼
const FIT_PADDING = 48
const FIT_MAX_ZOOM = 1
const FIT_VIEW_PADDING = `${FIT_PADDING}px` as const

// 블록의 큰 숫자(--text-canvas-num 12.5px)가 화면에서 11px 아래로 내려가지 않는 배율. 그 아래는 읽기 어렵다(#29)
export const READABLE_ZOOM = 0.88

// 요소의 범위에 클러스터 틀(머리까지, frameRect.ts)을 더한 것. 전체 보기와 처음 자리가 이것을 맞춘다(SPEC-010 AC-20)
export function boundsWithFrame(bounds: Rect, frame: Rect | null): Rect {
  if (frame === null) return bounds
  const x = Math.min(bounds.x, frame.x)
  const y = Math.min(bounds.y, frame.y)
  const right = Math.max(bounds.x + bounds.width, frame.x + frame.width)
  const bottom = Math.max(bounds.y + bounds.height, frame.y + frame.height)
  return { x, y, width: right - x, height: bottom - y }
}

// "전체 보기"의 자리
export function fitViewport(bounds: Rect, view: Size): Viewport {
  return getViewportForBounds(bounds, view.width, view.height, MIN_ZOOM, FIT_MAX_ZOOM, FIT_VIEW_PADDING)
}

// 처음 보이는 자리. 모두 맞춰 넣을 수 있으면 "전체 보기"와 같다.
// 맞춰 넣으려면 읽히는 배율 아래로 줄여야 하는 좁은 화면(폰)에서는 읽히는 배율에서 왼쪽 끝(발생원 쪽)부터 보이고,
// 나머지는 밀어서 본다. 세로는 들어가면 가운데, 넘치면 위쪽 끝부터
export function initialViewport(bounds: Rect, view: Size): Viewport {
  const fit = fitViewport(bounds, view)
  if (fit.zoom >= READABLE_ZOOM) return fit

  const zoom = READABLE_ZOOM
  const height = bounds.height * zoom
  const top = height + FIT_PADDING * 2 <= view.height ? (view.height - height) / 2 : FIT_PADDING
  return { x: FIT_PADDING - bounds.x * zoom, y: top - bounds.y * zoom, zoom }
}

// 이 자리(블록 왼쪽 위)의 블록들이 다 보이게 하는 자리(SPEC-009 "복제"). 이름표까지 이미 다 보이면 null(움직이지 않는다).
// 확대는 그대로 두고 둘레 여백 안으로 들어올 만큼만 민다. 묶음이 보이는 곳보다 크면 묶음을 "전체 보기"의 여백과 배율로 맞춘다
export function revealViewport(spots: readonly Spot[], current: Viewport, view: Size): Viewport | null {
  if (spots.length === 0 || view.width === 0 || view.height === 0) return null
  const bounds = blockBounds(spots)
  const { zoom } = current
  const left = bounds.x * zoom + current.x
  const top = bounds.y * zoom + current.y
  const right = left + bounds.width * zoom
  const bottom = top + bounds.height * zoom
  if (left >= 0 && top >= 0 && right <= view.width && bottom + LABEL_SPACE * zoom <= view.height) return null

  if (right - left + FIT_PADDING * 2 > view.width || bottom - top + FIT_PADDING * 2 > view.height) {
    return fitViewport(bounds, view)
  }
  return { zoom, x: current.x + shiftInside(left, right, view.width), y: current.y + shiftInside(top, bottom, view.height) }
}

function blockBounds(spots: readonly Spot[]): Rect {
  const x = Math.min(...spots.map((spot) => spot.x))
  const y = Math.min(...spots.map((spot) => spot.y))
  const right = Math.max(...spots.map((spot) => spot.x)) + BLOCK_SIZE.width
  const bottom = Math.max(...spots.map((spot) => spot.y)) + BLOCK_SIZE.height
  return { x, y, width: right - x, height: bottom - y }
}

// start~end 가 0~length 의 여백 안에 들어오게 밀 만큼
function shiftInside(start: number, end: number, length: number): number {
  if (start < FIT_PADDING) return FIT_PADDING - start
  return Math.min(0, length - FIT_PADDING - end)
}
