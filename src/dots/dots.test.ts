// @vitest-environment node
// 흐르는 점의 규칙(SPEC-002 "흐르는 점"): 흐르는 양 → 점의 수, 방식·가는 요소의 상태 → 점의 모양, 넣어 준 시간 → 점의 자리.
// 자리는 진짜 시계가 아니라 넣어 준 시간(연결 하나를 지나는 시간에 대한 몫)으로 계산해 시간에 기대지 않는다
import { describe, expect, it } from 'vitest'
import {
  advanceTrack,
  BEAT_HOLD_MS,
  dotCount,
  dotLook,
  dotPoint,
  EMPTY_TRACK,
  MAX_DOTS_PER_CONNECTION,
  movingTime,
  type DotTrack,
} from './dots'

// 같은 점의 수로 travel 몫씩 n 번 나아간 뒤
function advanceMany(track: DotTrack, count: number, fraction: number, times: number): DotTrack {
  let next = track
  for (let i = 0; i < times; i += 1) next = advanceTrack(next, count, fraction)
  return next
}

describe('SPEC-002 흐르는 점 — 점의 수', () => {
  it('AC-10 흐르는 양이 0 인 연결에는 점이 없다', () => {
    expect(dotCount(0)).toBe(0)
  })

  it('AC-10 흐르는 양이 조금이라도 있으면 점이 하나는 있다', () => {
    expect(dotCount(0.5)).toBe(1)
    expect(dotCount(5)).toBe(1)
  })

  it('AC-10 양이 늘면 점이 늘고, 양의 제곱근에 비례한다(양이 네 배면 점은 두 배)', () => {
    expect(dotCount(500)).toBeGreaterThan(dotCount(100))
    expect(dotCount(1500)).toBeGreaterThan(dotCount(500))
    expect(dotCount(4 * 324)).toBe(2 * dotCount(324))
  })

  it('AC-10 아주 많이 흘러도 연결 하나의 상한을 넘지 않는다', () => {
    expect(dotCount(1_000_000)).toBe(MAX_DOTS_PER_CONNECTION)
    expect(dotCount(Number.POSITIVE_INFINITY)).toBe(MAX_DOTS_PER_CONNECTION)
  })

  it('AC-10 기준 예시의 양(초당 500·2,000)은 상한에 닿기 전이다', () => {
    expect(dotCount(500)).toBeLessThan(dotCount(2000))
    expect(dotCount(2000)).toBeLessThan(MAX_DOTS_PER_CONNECTION)
  })
})

describe('SPEC-002 흐르는 점 — 점의 모양', () => {
  it('AC-11 호출의 점은 채운 점이고, 넣기·꺼내기의 점은 빈 고리다', () => {
    expect(dotLook('call', 'ok').shape).toBe('fill')
    expect(dotLook('enqueue', 'ok').shape).toBe('ring')
    expect(dotLook('dequeue', 'ok').shape).toBe('ring')
  })

  it('AC-11 무너진(원인이든 따라 무너짐이든) 요소로 가는 점은 빨갛고 크다(hot)', () => {
    expect(dotLook('call', 'down')).toEqual({ shape: 'fill', hot: true })
    expect(dotLook('dequeue', 'down')).toEqual({ shape: 'ring', hot: true })
  })

  it('AC-11 괜찮거나 아슬아슬한 요소로 가는 점은 평소 점이다', () => {
    expect(dotLook('call', 'ok').hot).toBe(false)
    expect(dotLook('call', 'warn').hot).toBe(false)
  })
})

describe('SPEC-002 흐르는 점 — 점의 자리', () => {
  it('AC-10 점이 연결 하나를 지나는 시간은 점의 수와 상관없이 같다(몫 1 을 지나면 사라진다)', () => {
    // 점 하나가 생긴 뒤 몫 0.25 씩 나아가면 네 번째에 끝에 닿아 사라진다
    const one = advanceTrack(EMPTY_TRACK, 1, 0.001)
    expect(one.progress).toHaveLength(1)
    const before = advanceMany(one, 0, 0.25, 3)
    expect(before.progress).toHaveLength(1)
    expect(advanceTrack(before, 0, 0.25).progress).toHaveLength(0)
  })

  // 몫은 2진수로 딱 떨어지는 1/64 로 나아간다. 점이 끝에 닿는 순간과 새 점이 생기는 순간이 부동소수 오차로 어긋나지 않게
  it('AC-10 같은 양이 흐르면 연결 위의 점의 수가 점의 수에 모이고, 고른 간격이다', () => {
    const track = advanceMany(EMPTY_TRACK, 4, 1 / 64, 640)
    expect(track.progress).toHaveLength(4)
    const sorted = [...track.progress].sort((a, b) => a - b)
    for (let i = 1; i < sorted.length; i += 1) expect(sorted[i] - sorted[i - 1]).toBeCloseTo(0.25, 6)
  })

  it('AC-10 점의 수가 줄면 새 점이 덜 생기고, 흐르는 양이 0 이 되면 있던 점이 끝까지 간 뒤 없다', () => {
    const full = advanceMany(EMPTY_TRACK, 6, 1 / 64, 128)
    expect(full.progress).toHaveLength(6)
    const fewer = advanceMany(full, 2, 1 / 64, 128)
    expect(fewer.progress).toHaveLength(2)
    expect(advanceMany(fewer, 0, 1 / 64, 64).progress).toHaveLength(0)
  })

  it('AC-10 한 번에 크게 나아가도 연결 하나의 상한을 넘지 않는다', () => {
    const track = advanceMany(EMPTY_TRACK, MAX_DOTS_PER_CONNECTION, 0.5, 10)
    expect(track.progress.length).toBeLessThanOrEqual(MAX_DOTS_PER_CONNECTION)
    expect(track.progress.every((p) => p >= 0 && p < 1)).toBe(true)
  })

  it('AC-10 상한보다 큰 점의 수를 넣어도 연결 위의 점은 상한까지다', () => {
    const track = advanceMany(EMPTY_TRACK, 50, 1 / 64, 64)
    expect(track.progress).toHaveLength(MAX_DOTS_PER_CONNECTION)
  })

  it('AC-10 나아가지 않으면(몫 0) 점이 그대로다', () => {
    const track = advanceMany(EMPTY_TRACK, 3, 0.1, 5)
    expect(advanceTrack(track, 3, 0)).toEqual(track)
  })
})

describe('SPEC-002 흐르는 점 — 캔버스 위의 자리', () => {
  const line = { x1: 0, y1: 0, x2: 100, y2: 0 }

  it('몫 0 은 선의 시작, 몫이 늘면 선을 따라 나아간다', () => {
    expect(dotPoint(line, 0, 20)).toEqual({ x: 0, y: 0 })
    expect(dotPoint(line, 0.5, 20)).toEqual({ x: 40, y: 0 })
  })

  it('끝에 닿기 전(화살촉 앞) stop 만큼에서 멈춘다', () => {
    expect(dotPoint(line, 1, 20)).toEqual({ x: 80, y: 0 })
  })

  it('비스듬한 선과 거꾸로 가는 선도 선 위를 지난다', () => {
    const point = dotPoint({ x1: 30, y1: 40, x2: 0, y2: 0 }, 1, 25)
    expect(point.x).toBeCloseTo(15)
    expect(point.y).toBeCloseTo(20)
  })

  it('stop 보다 짧은 선에서는 시작에 머문다', () => {
    expect(dotPoint({ x1: 0, y1: 0, x2: 10, y2: 0 }, 0.7, 20)).toEqual({ x: 0, y: 0 })
  })
})

describe('SPEC-002 흐르는 점 — 점의 시계(AC-16 멈추면 점도 멈춤)', () => {
  it('고리가 걸음을 알린 직후의 프레임은 지난 시간만큼 움직인다', () => {
    expect(movingTime({ previousFrame: 1000, now: 1016, lastBeat: 1000 })).toBe(16)
  })

  it('고리가 알리지 않은 채 BEAT_HOLD_MS 가 지나면(멈춤·탭 가림) 점이 움직이지 않는다', () => {
    expect(movingTime({ previousFrame: 1000, now: 1000 + BEAT_HOLD_MS + 16, lastBeat: 1000 })).toBe(0)
  })

  it('한 번도 알리지 않았거나 첫 프레임이면 움직이지 않는다', () => {
    expect(movingTime({ previousFrame: null, now: 1016, lastBeat: 1000 })).toBe(0)
    expect(movingTime({ previousFrame: 1000, now: 1016, lastBeat: null })).toBe(0)
  })

  it('멈췄다 이어 가면 멈춘 동안을 따라잡지 않는다(한 프레임에 BEAT_HOLD_MS 넘게 움직이지 않는다)', () => {
    expect(movingTime({ previousFrame: 1000, now: 61_000, lastBeat: 61_000 })).toBe(BEAT_HOLD_MS)
  })
})
