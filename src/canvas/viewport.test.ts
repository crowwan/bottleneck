// 처음 보이는 자리: 넓으면 모두 맞춰 넣고, 좁아서 글자가 읽히지 않을 만큼 줄어야 하면 읽히는 배율에서 왼쪽(발생원)부터 (SPEC-002 AC-26)
import { getViewportForBounds } from '@xyflow/react'
import { describe, expect, it } from 'vitest'
import { initialViewport, READABLE_ZOOM } from './viewport'

// 기준 예시의 요소가 차지하는 자리(블록 116×96, 가로 200·세로 180 간격으로 다섯 칸·두 줄)
const BASELINE_BOUNDS = { x: 0, y: 0, width: 916, height: 276 }
const PADDING = 48

describe('SPEC-002 흐름 보기 — 처음 보이는 자리', () => {
  it('넓은 화면(1280)에서는 모든 요소를 맞춰 넣고 1배보다 키우지 않는다("전체 보기"와 같다)', () => {
    const view = { width: 1280, height: 703 }

    expect(initialViewport(BASELINE_BOUNDS, view)).toEqual(getViewportForBounds(BASELINE_BOUNDS, 1280, 703, 0.25, 1, `${PADDING}px`))
    expect(initialViewport(BASELINE_BOUNDS, view).zoom).toBe(1)
  })

  it('AC-26 좁은 화면(390)에서는 읽히는 배율 아래로 줄이지 않고, 왼쪽 끝 요소를 여백만큼 띄워 놓는다', () => {
    const viewport = initialViewport(BASELINE_BOUNDS, { width: 390, height: 646 })

    expect(viewport.zoom).toBe(READABLE_ZOOM)
    expect(viewport.x).toBe(PADDING)
  })

  it('AC-26 좁은 화면에서 세로로 들어가면 세로는 가운데에 놓는다', () => {
    const viewport = initialViewport(BASELINE_BOUNDS, { width: 390, height: 646 })

    const top = viewport.y
    const bottom = 646 - (viewport.y + BASELINE_BOUNDS.height * READABLE_ZOOM)
    expect(top).toBeCloseTo(bottom, 6)
  })

  it('AC-26 좁은 화면에서 세로로도 넘치면 위쪽 끝 요소를 여백만큼 띄워 놓는다', () => {
    const tall = { x: 0, y: 0, width: 1100, height: 1300 }

    expect(initialViewport(tall, { width: 390, height: 646 })).toEqual({ x: PADDING, y: PADDING, zoom: READABLE_ZOOM })
  })

  it('요소가 0,0 에서 시작하지 않아도 왼쪽·위 끝을 기준으로 놓는다', () => {
    const shifted = { x: -200, y: 100, width: 1100, height: 1300 }

    expect(initialViewport(shifted, { width: 390, height: 646 })).toEqual({
      x: PADDING + 200 * READABLE_ZOOM,
      y: PADDING - 100 * READABLE_ZOOM,
      zoom: READABLE_ZOOM,
    })
  })

  it('읽히는 배율은 블록의 큰 숫자(--text-canvas-num)가 화면에서 11px 아래로 내려가지 않는 값이다', () => {
    const bigNumber = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--text-canvas-num'))

    expect(bigNumber * READABLE_ZOOM).toBeGreaterThanOrEqual(11)
  })
})
