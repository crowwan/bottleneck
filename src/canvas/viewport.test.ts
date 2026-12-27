// 처음 보이는 자리: 넓으면 모두 맞춰 넣고, 좁아서 글자가 읽히지 않을 만큼 줄어야 하면 읽히는 배율에서 왼쪽(발생원)부터 (SPEC-002 AC-26)
import { getViewportForBounds } from '@xyflow/react'
import { describe, expect, it } from 'vitest'
import { boundsWithFrame, fitViewport, followFingers, initialViewport, MAX_ZOOM, MIN_ZOOM, READABLE_ZOOM, revealViewport, shifted, uncoverViewport, wheelFactor, zoomAround } from './viewport'

// 기준 예시의 요소가 차지하는 자리(블록 116×96, 가로 200·세로 180 간격으로 다섯 칸·두 줄)
const BASELINE_BOUNDS = { x: 0, y: 0, width: 916, height: 276 }
const PADDING = 48

describe('SPEC-002 흐름 보기 — 처음 보이는 자리', () => {
  it('넓은 화면(1280)에서는 모든 요소를 맞춰 넣고 1배보다 키우지 않는다("전체 보기"와 같다)', () => {
    const view = { x: 0, y: 0, width: 1280, height: 703 }

    expect(initialViewport(BASELINE_BOUNDS, view)).toEqual(getViewportForBounds(BASELINE_BOUNDS, 1280, 703, 0.25, 1, `${PADDING}px`))
    expect(initialViewport(BASELINE_BOUNDS, view).zoom).toBe(1)
  })

  it('AC-26 좁은 화면(390)에서는 읽히는 배율 아래로 줄이지 않고, 왼쪽 끝 요소를 여백만큼 띄워 놓는다', () => {
    const viewport = initialViewport(BASELINE_BOUNDS, { x: 0, y: 0, width: 390, height: 646 })

    expect(viewport.zoom).toBe(READABLE_ZOOM)
    expect(viewport.x).toBe(PADDING)
  })

  it('AC-26 좁은 화면에서 세로로 들어가면 세로는 가운데에 놓는다', () => {
    const viewport = initialViewport(BASELINE_BOUNDS, { x: 0, y: 0, width: 390, height: 646 })

    const top = viewport.y
    const bottom = 646 - (viewport.y + BASELINE_BOUNDS.height * READABLE_ZOOM)
    expect(top).toBeCloseTo(bottom, 6)
  })

  it('좁은 화면에서 틀(SPEC-016)까지의 높이가 여백 48 은 못 남겨도 다 들어가면 가운데에 놓는다', () => {
    const height = 300 // 0.88 배면 264. 띠를 펼친 캔버스 높이 283 에 여백 9.5 씩이 남는다
    const viewport = initialViewport({ x: 0, y: -100, width: 900, height }, { x: 0, y: 0, width: 390, height: 283 })

    expect(viewport.y - 100 * READABLE_ZOOM).toBeCloseTo((283 - height * READABLE_ZOOM) / 2, 6)
  })

  it('AC-26 좁은 화면에서 세로로도 넘치면 위쪽 끝 요소를 여백만큼 띄워 놓는다', () => {
    const tall = { x: 0, y: 0, width: 1100, height: 1300 }

    expect(initialViewport(tall, { x: 0, y: 0, width: 390, height: 646 })).toEqual({ x: PADDING, y: PADDING, zoom: READABLE_ZOOM })
  })

  it('요소가 0,0 에서 시작하지 않아도 왼쪽·위 끝을 기준으로 놓는다', () => {
    const shifted = { x: -200, y: 100, width: 1100, height: 1300 }

    expect(initialViewport(shifted, { x: 0, y: 0, width: 390, height: 646 })).toEqual({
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
  const VIEW = { x: 0, y: 0, width: 984, height: 436 }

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
    expect(revealViewport([{ x: 9000, y: 0 }], { x: 0, y: 0, zoom: 1 }, { x: 0, y: 0, width: 0, height: 0 })).toBeNull()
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
    const view = { x: 0, y: 0, width: 984, height: 436 }

    const { y, zoom } = fitViewport(boundsWithFrame(BASELINE_BOUNDS, frame), view)

    expect(frame.y * zoom + y).toBeGreaterThanOrEqual(PADDING - 1)
    expect((frame.y + frame.height) * zoom + y).toBeLessThanOrEqual(view.height - PADDING + 1)
  })
})

// 안쪽 영역과 카드의 자리(1280×720). 네모를 구하는 것은 innerArea.test.ts
const INNER = { x: 16, y: 76, width: 1172, height: 568 }
const BESIDE_CARD = { x: 316, y: 76, width: 872, height: 568 }
const CARD = { x: 16, y: 76, width: 288, height: 568 }

describe('SPEC-014 가려지지 않게 — 전체 보기와 처음 자리', () => {
  it.each([
    ['기준 예시', BASELINE_BOUNDS],
    ['가로로 긴 것', { x: -300, y: 40, width: 2400, height: 276 }],
    ['세로로 긴 것', { x: 0, y: -500, width: 500, height: 1800 }],
  ])('AC-10 전체 보기는 모든 요소를 안쪽 영역의 가운데에 여백을 두고 맞춘다: %s', (_name, bounds) => {
    const { x, y, zoom } = fitViewport(bounds, INNER)
    const [left, top] = [bounds.x * zoom + x, bounds.y * zoom + y]
    const [right, bottom] = [left + bounds.width * zoom, top + bounds.height * zoom]

    // React Flow 가 자리를 1px 로 맞춘다
    expect(left).toBeGreaterThanOrEqual(INNER.x + PADDING - 1)
    expect(top).toBeGreaterThanOrEqual(INNER.y + PADDING - 1)
    expect(right).toBeLessThanOrEqual(INNER.x + INNER.width - PADDING + 1)
    expect(bottom).toBeLessThanOrEqual(INNER.y + INNER.height - PADDING + 1)
    expect(Math.abs((left + right) / 2 - (INNER.x + INNER.width / 2))).toBeLessThanOrEqual(1)
    expect(Math.abs((top + bottom) / 2 - (INNER.y + INNER.height / 2))).toBeLessThanOrEqual(1)
  })

  it('새 요소 따라가기는 받은 네모의 끝을 기준으로 삼는다: 조각이나 카드 아래면 밀고, 안이면 그대로다', () => {
    const still = { x: 0, y: 0, zoom: 1 }
    expect(revealViewport([{ x: 400, y: 200 }], still, BESIDE_CARD)).toBeNull()
    // 놓기 조각 밑(오른쪽 끝 1188 을 넘는다)
    expect(revealViewport([{ x: 1100, y: 200 }], still, BESIDE_CARD)).toEqual({ x: 1188 - PADDING - (1100 + 116), y: 0, zoom: 1 })
    // 카드 밑
    expect(revealViewport([{ x: 100, y: 200 }], still, BESIDE_CARD)).toEqual({ x: 316 + PADDING - 100, y: 0, zoom: 1 })
    // 묶음이 네모보다 크면 네모 안에 맞춘다
    const wide = [{ x: 0, y: 200 }, { x: 2000, y: 200 }]
    expect(revealViewport(wide, still, BESIDE_CARD)).toEqual(fitViewport({ x: 0, y: 200, width: 2116, height: 96 }, BESIDE_CARD))
  })
})

describe('SPEC-014 가려지지 않게 — 카드에 가려지는 블록', () => {
  const still = { x: 0, y: 0, zoom: 1 }

  it('AC-11 카드의 자리에 조금이라도 걸치면 확대는 그대로 두고 블록과 이름표가 카드 밖에 여백을 두고 보이게 민다', () => {
    expect(uncoverViewport({ x: 100, y: 200 }, still, CARD, BESIDE_CARD)).toEqual({ x: 316 + PADDING - 100, y: 0, zoom: 1 })
    expect(uncoverViewport({ x: 303, y: 200 }, still, CARD, BESIDE_CARD)).toEqual({ x: 316 + PADDING - 303, y: 0, zoom: 1 })
    // 이름표(블록 아래 24)까지 여백 안으로: 520 + 96 + 24 = 640 > 644 − 48
    expect(uncoverViewport({ x: 100, y: 520 }, still, CARD, BESIDE_CARD)).toEqual({ x: 264, y: 596 - 640, zoom: 1 })
  })

  it('AC-12 카드의 자리에 걸치지 않으면 움직이지 않는다. 놓기 조각이나 조작 조각에 걸쳐도 그렇다', () => {
    expect(uncoverViewport({ x: 304, y: 200 }, still, CARD, BESIDE_CARD)).toBeNull()
    expect(uncoverViewport({ x: 1150, y: 200 }, still, CARD, BESIDE_CARD)).toBeNull()
    expect(uncoverViewport({ x: 100, y: 644 }, still, CARD, BESIDE_CARD)).toBeNull()
  })

  it('남는 자리가 여백까지 두기에 모자라면 배율은 그대로 두고 그 가운데에 놓는다', () => {
    const low = { x: 316, y: 76, width: 872, height: 140 }
    // 76 + (140 − 120) / 2 = 86
    expect(uncoverViewport({ x: 100, y: 200 }, still, CARD, low)).toEqual({ x: 264, y: 86 - 200, zoom: 1 })
  })
})

describe('SPEC-017 안쪽 화면의 밀기와 확대', () => {
  const VIEW = { x: 40, y: -20, zoom: 0.8 }
  // 화면의 점에 지금 보이는 그림의 좌표
  const worldAt = (point: { x: number; y: number }, { x, y, zoom }: typeof VIEW) => ({ x: (point.x - x) / zoom, y: (point.y - y) / zoom })

  it('AC-17 밀면 배율은 그대로고 민 만큼 옮겨 간다', () => {
    expect(shifted(VIEW, 30, -5)).toEqual({ x: 70, y: -25, zoom: 0.8 })
  })

  it('AC-17 확대하면 포인터 아래의 것이 그 자리에 있다', () => {
    const point = { x: 500, y: 300 }
    const next = zoomAround(VIEW, 1.5, point)
    expect(next.zoom).toBeCloseTo(1.2, 9)
    expect(worldAt(point, next).x).toBeCloseTo(worldAt(point, VIEW).x, 9)
    expect(worldAt(point, next).y).toBeCloseTo(worldAt(point, VIEW).y, 9)
  })

  it('확대의 끝은 바깥과 같고, 끝에 닿으면 옮겨 가지 않는다', () => {
    const point = { x: 500, y: 300 }
    expect(zoomAround(VIEW, 100, point).zoom).toBe(MAX_ZOOM)
    expect(zoomAround(VIEW, 0.001, point).zoom).toBe(MIN_ZOOM)
    const most = zoomAround(VIEW, 100, point)
    expect(zoomAround(most, 2, { x: 10, y: 10 })).toEqual(most)
  })

  it('AC-17 두 손가락: 벌린 만큼 커지고, 손가락 아래의 것이 손가락을 따라간다', () => {
    const before = [{ x: 400, y: 300 }, { x: 500, y: 300 }] as const
    const after = [{ x: 380, y: 340 }, { x: 530, y: 340 }] as const
    const next = followFingers(VIEW, before, after)
    expect(next.zoom).toBeCloseTo(1.2, 9)
    for (const index of [0, 1] as const) {
      expect(worldAt(after[index], next).x).toBeCloseTo(worldAt(before[index], VIEW).x, 9)
      expect(worldAt(after[index], next).y).toBeCloseTo(worldAt(before[index], VIEW).y, 9)
    }
  })

  it('두 손가락이 한 점에 겹쳐도 배율이 깨지지 않는다', () => {
    const same = [{ x: 400, y: 300 }, { x: 400, y: 300 }] as const
    expect(followFingers(VIEW, same, [{ x: 300, y: 300 }, { x: 500, y: 300 }]).zoom).toBe(0.8)
  })

  it('휠을 위로 굴리면 커지고 아래로 굴리면 같은 만큼 작아진다. 줄 단위로 오는 휠도 받는다', () => {
    const up = wheelFactor({ deltaY: -100, deltaMode: 0, pinch: false })
    expect(up).toBeGreaterThan(1)
    expect(up * wheelFactor({ deltaY: 100, deltaMode: 0, pinch: false })).toBeCloseTo(1, 9)
    expect(wheelFactor({ deltaY: -3, deltaMode: 1, pinch: false })).toBeGreaterThan(1)
    // 트랙패드로 벌리면 아주 작은 값이 와서 더 크게 센다
    expect(wheelFactor({ deltaY: -10, deltaMode: 0, pinch: true })).toBeGreaterThan(wheelFactor({ deltaY: -10, deltaMode: 0, pinch: false }))
  })
})
