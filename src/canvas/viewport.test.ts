// 처음 보이는 자리: 넓으면 모두 맞춰 넣고, 좁아서 글자가 읽히지 않을 만큼 줄어야 하면 읽히는 배율에서 왼쪽(발생원)부터 (SPEC-002 AC-26)
import { getViewportForBounds } from '@xyflow/react'
import { describe, expect, it } from 'vitest'
import { boundsWithFrame, fitViewport, initialViewport, READABLE_ZOOM, revealViewport } from './viewport'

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

describe('SPEC-009 여럿을 골랐을 때 — 복제한 것이 보이게', () => {
  const VIEW = { width: 984, height: 436 }

  it('AC-39 이름표까지 다 보이면 움직이지 않는다', () => {
    // 블록 96 + 이름표 24 가 아래 끝에 꼭 닿는다
    expect(revealViewport([{ x: 0, y: VIEW.height - 120 }], { x: 0, y: 0, zoom: 1 }, VIEW)).toBeNull()
    expect(revealViewport([{ x: 0, y: VIEW.height - 119 }], { x: 0, y: 0, zoom: 1 }, VIEW)).not.toBeNull()
  })

  it('AC-39 하나라도 벗어나면 확대는 그대로 두고 묶음이 여백 안에 들어올 만큼만 민다', () => {
    const spots = [
      { x: 400, y: 200 },
      { x: 600, y: 400 },
    ]
    // 아래로만 넘친다: 화면의 아래 끝 = (400 + 96) × 0.5 + 240 = 488
    expect(revealViewport(spots, { x: 0, y: 240, zoom: 0.5 }, VIEW)).toEqual({ x: 0, y: 240 - (488 - (VIEW.height - PADDING)), zoom: 0.5 })
    // 왼쪽·위로 넘친다
    expect(revealViewport(spots, { x: -300, y: -150, zoom: 0.5 }, VIEW)).toEqual({ x: PADDING - 200, y: PADDING - 100, zoom: 0.5 })
  })

  it('AC-39 묶음이 보이는 곳보다 크면 묶음을 "전체 보기"와 같은 여백·배율로 맞춘다', () => {
    const spots = [
      { x: 360, y: 360 },
      { x: 1160, y: 540 },
    ]
    const fitted = getViewportForBounds({ x: 360, y: 360, width: 916, height: 276 }, VIEW.width, VIEW.height, 0.25, 1, `${PADDING}px`)
    expect(revealViewport(spots, { x: 0, y: 0, zoom: 1 }, VIEW)).toEqual(fitted)
  })

  it('놓을 것이 없거나 캔버스의 크기를 모르면 움직이지 않는다', () => {
    expect(revealViewport([], { x: 0, y: 0, zoom: 1 }, VIEW)).toBeNull()
    expect(revealViewport([{ x: 9000, y: 0 }], { x: 0, y: 0, zoom: 1 }, { width: 0, height: 0 })).toBeNull()
  })
})

describe('SPEC-010 캔버스의 틀 — 전체 보기와 처음 자리', () => {
  it('AC-20 틀이 요소의 범위를 벗어나면 그만큼 넓히고, 틀이 없거나 안에 있으면 그대로다', () => {
    expect(boundsWithFrame(BASELINE_BOUNDS, null)).toBe(BASELINE_BOUNDS)
    expect(boundsWithFrame(BASELINE_BOUNDS, { x: 100, y: 10, width: 200, height: 100 })).toEqual(BASELINE_BOUNDS)
    expect(boundsWithFrame(BASELINE_BOUNDS, { x: 800, y: -52, width: 200, height: 400 })).toEqual({ x: 0, y: -52, width: 1000, height: 400 })
  })

  it('AC-20 전체 보기는 틀까지 여백 안에 들어오게 줄인다(React Flow 가 자리를 1px 로 맞춘다)', () => {
    const frame = { x: 380, y: -52, width: 220, height: 500 }
    const view = { width: 984, height: 436 }

    const { y, zoom } = fitViewport(boundsWithFrame(BASELINE_BOUNDS, frame), view)

    expect(frame.y * zoom + y).toBeGreaterThanOrEqual(PADDING - 1)
    expect((frame.y + frame.height) * zoom + y).toBeLessThanOrEqual(view.height - PADDING + 1)
  })
})
