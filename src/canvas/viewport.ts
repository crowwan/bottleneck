// 캔버스의 보이는 자리: 확대의 끝, 전체 보기, 처음 보이는 자리 (SPEC-002 "캔버스", AC-3·AC-26)
import { getViewportForBounds, type FitViewOptions, type Rect, type Viewport } from '@xyflow/react'

// 확대의 끝. 0.25 는 폭 390 화면에도 기준 예시(가로 약 900)가 다 들어오고 요소 30개 아키텍처도 한 화면에 담기는 값,
// 2 는 블록 안 글자(12px 안팎)가 본문 글자보다 커지는 데서 멈추는 값
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 2

// 전체 보기: 모든 요소가 들어오게 맞추되 설계한 크기(1배)보다 키우지 않는다.
// 둘레 여백은 블록 위 배지와 아래 이름표(요소 크기에 들어가지 않는다)가 잘리지 않을 만큼
const FIT_PADDING = 48
const FIT_MAX_ZOOM = 1
export const FIT_VIEW: FitViewOptions = { padding: `${FIT_PADDING}px`, maxZoom: FIT_MAX_ZOOM }

// 블록의 큰 숫자(--text-canvas-num 12.5px)가 화면에서 11px 아래로 내려가지 않는 배율. 그 아래는 읽기 어렵다(#29)
export const READABLE_ZOOM = 0.88

// 처음 보이는 자리. 모두 맞춰 넣을 수 있으면 "전체 보기"와 같다.
// 맞춰 넣으려면 읽히는 배율 아래로 줄여야 하는 좁은 화면(폰)에서는 읽히는 배율에서 왼쪽 끝(발생원 쪽)부터 보이고,
// 나머지는 밀어서 본다. 세로는 들어가면 가운데, 넘치면 위쪽 끝부터
export function initialViewport(bounds: Rect, view: { width: number; height: number }): Viewport {
  const fit = getViewportForBounds(bounds, view.width, view.height, MIN_ZOOM, FIT_MAX_ZOOM, FIT_VIEW.padding)
  if (fit.zoom >= READABLE_ZOOM) return fit

  const zoom = READABLE_ZOOM
  const height = bounds.height * zoom
  const top = height + FIT_PADDING * 2 <= view.height ? (view.height - height) / 2 : FIT_PADDING
  return { x: FIT_PADDING - bounds.x * zoom, y: top - bounds.y * zoom, zoom }
}
