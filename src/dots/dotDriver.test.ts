// 흐르는 점을 그리는 쪽(dotDriver): 계산 고리의 결과를 읽어 연결마다 SVG 원을 그린다.
// 계산 고리와 점은 각자 손으로 넘기는 프레임으로 돌려(src/test/frames.ts) 진짜 시간에 기대지 않는다.
// 점은 장식이라 역할·이름이 없다. 그래서 점의 수(원의 수)와 모양(무리의 data-shape·data-hot)을 직접 읽는다
import { afterEach, describe, expect, it } from 'vitest'
import type { Architecture } from '../sim/architecture'
import { createSimLoop } from '../loop/simLoop'
import { baselineAt } from '../test/architectures'
import { manualFrames, manualMotion, manualVisibility } from '../test/frames'
import { createDotDriver } from './dotDriver'
import { BEAT_HOLD_MS, dotCount, MAX_DOTS_PER_CONNECTION } from './dots'

const SVG = 'http://www.w3.org/2000/svg'
const FRAME_MS = 16
const LINE = { x1: 0, y1: 0, x2: 200, y2: 0 }
const STOP = 14

const stops: Array<() => void> = []
afterEach(() => {
  for (const stop of stops.splice(0)) stop()
  document.body.replaceChildren()
})

function setup(architecture: Architecture, { speed = 1, reduced = false } = {}) {
  const loopFrames = manualFrames()
  const loop = createSimLoop(architecture, { frames: loopFrames, visibility: manualVisibility(), speed })
  loop.start()
  loopFrames.advance(0)

  const dotFrames = manualFrames()
  const motion = manualMotion(reduced)
  const driver = createDotDriver({ loop, frames: dotFrames, motion, travelMs: 900, stop: STOP })
  const svg = document.createElementNS(SVG, 'svg')
  document.body.append(svg)
  const groups = new Map<string, SVGGElement>()
  for (const connection of architecture.connections) {
    const group = document.createElementNS(SVG, 'g')
    svg.append(group)
    driver.attach(connection.id, group, LINE)
    groups.set(connection.id, group)
  }
  driver.start()
  stops.push(() => driver.stop(), () => loop.stop())

  // 계산과 점을 같이 ms 만큼 돌린다(16ms 프레임마다 고리 한 번, 점 한 번)
  function run(milliseconds: number): void {
    for (let t = 0; t < milliseconds; t += FRAME_MS) {
      loopFrames.advance(FRAME_MS)
      dotFrames.advance(FRAME_MS)
    }
  }

  function group(id: string): SVGGElement {
    const found = groups.get(id)
    if (!found) throw new Error(`연결 ${id} 의 점 무리가 없다`)
    return found
  }

  function dots(id: string): SVGCircleElement[] {
    return [...group(id).querySelectorAll('circle')]
  }

  function flow(id: string): number {
    return loop.getResult().connections.get(id)?.flow ?? 0
  }

  return { loop, motion, dotFrames, run, group, dots, flow }
}

function positions(circles: SVGCircleElement[]): string[] {
  return circles.map((circle) => `${circle.getAttribute('cx')},${circle.getAttribute('cy')}`)
}

describe('SPEC-002 흐르는 점 — 그리기', () => {
  it('AC-10 흐르는 양이 0 인 연결에는 점이 없다', () => {
    const view = setup(baselineAt(0))
    view.run(2000)

    for (const id of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) expect(view.dots(id)).toHaveLength(0)
  })

  it('AC-10 흐르는 연결에는 흐르는 양에서 나온 수만큼 점이 있다(초당 500)', () => {
    const view = setup(baselineAt(500))
    view.run(2000)

    for (const id of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) {
      expect(view.flow(id)).toBeGreaterThan(0)
      expect(view.dots(id)).toHaveLength(dotCount(view.flow(id)))
    }
  })

  it('AC-10 양이 늘면 점이 는다(사용자 → ALB, 초당 500 → 2,000)', () => {
    const low = setup(baselineAt(500))
    low.run(2000)
    const high = setup(baselineAt(2000))
    high.run(2000)

    expect(high.dots('c1').length).toBeGreaterThan(low.dots('c1').length)
  })

  it('AC-10 아주 많이 흘러도 연결 하나의 점은 상한을 넘지 않는다', () => {
    const view = setup(baselineAt(1_000_000))
    for (let i = 0; i < 20; i += 1) {
      view.run(100)
      expect(view.dots('c1').length).toBeLessThanOrEqual(MAX_DOTS_PER_CONNECTION)
    }
    expect(view.dots('c1')).toHaveLength(MAX_DOTS_PER_CONNECTION)
  })

  it('AC-10 점은 연결 선의 시작에서 화살촉 앞(stop)까지만 지난다', () => {
    const view = setup(baselineAt(2000))
    for (let i = 0; i < 30; i += 1) {
      view.run(FRAME_MS * 3)
      for (const circle of view.dots('c1')) {
        const x = Number(circle.getAttribute('cx'))
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(LINE.x2 - STOP)
        expect(Number(circle.getAttribute('cy'))).toBe(0)
      }
    }
  })

  it('AC-11 호출의 점은 채운 점(fill), 넣기·꺼내기의 점은 빈 고리(ring)다', () => {
    const view = setup(baselineAt(500))
    view.run(1000)

    for (const id of ['c1', 'c2', 'c3', 'c4', 'c7']) expect(view.group(id)).toHaveAttribute('data-shape', 'fill')
    expect(view.group('c5')).toHaveAttribute('data-shape', 'ring') // API 서버 → 큐: 넣기
    expect(view.group('c6')).toHaveAttribute('data-shape', 'ring') // 큐 → 작업 처리: 꺼내기
  })

  it('AC-11 무너진 DB 와 따라 무너진 API 서버로 가는 점은 빨갛고 큰 점(hot)이다(초당 1,500 · 60초)', () => {
    const view = setup(baselineAt(1500), { speed: 16 })
    view.run(3800)

    expect(view.loop.getResult().elements.get('db')?.downRole).toEqual({ role: 'cause' })
    expect(view.loop.getResult().elements.get('api')?.downRole?.role).toBe('follow')
    expect(view.group('c4')).toHaveAttribute('data-hot', 'true') // 캐시 → DB
    expect(view.group('c2')).toHaveAttribute('data-hot', 'true') // ALB → API 서버
    expect(view.group('c1')).toHaveAttribute('data-hot', 'false') // 사용자 → ALB(괜찮음)
  })

  it('AC-11 괜찮은 요소로 가는 점은 평소 점이다(초당 500)', () => {
    const view = setup(baselineAt(500))
    view.run(1000)

    for (const id of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) expect(view.group(id)).toHaveAttribute('data-hot', 'false')
  })

  it('AC-12 동작 줄이기가 켜져 있으면 점이 없고, 계산은 계속 돈다', () => {
    const view = setup(baselineAt(500), { reduced: true })
    view.run(1000)

    for (const id of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) expect(view.dots(id)).toHaveLength(0)
    expect(view.loop.getResult().time).toBeGreaterThan(0.9)
    expect(view.dotFrames.waiting).toBe(false)
  })

  it('AC-12 도는 중에 동작 줄이기를 켜면 점이 사라지고, 끄면 다시 흐른다', () => {
    const view = setup(baselineAt(500))
    view.run(1000)
    expect(view.dots('c1').length).toBeGreaterThan(0)

    view.motion.set(true)
    expect(view.dots('c1')).toHaveLength(0)
    view.run(500)
    expect(view.dots('c1')).toHaveLength(0)

    view.motion.set(false)
    view.run(1000)
    expect(view.dots('c1').length).toBeGreaterThan(0)
  })

  it('AC-12 동작 줄이기가 바뀐 알림이 오지 않아도 다음 걸음에서 보고 점을 지운다', () => {
    const view = setup(baselineAt(500))
    view.run(1000)
    expect(view.dots('c1').length).toBeGreaterThan(0)

    // 브라우저가 change 를 늦게 보내거나 보내지 않는 경우(알림 없이 값만 바뀜)
    view.motion.setQuietly(true)
    view.run(200)
    expect(view.dots('c1')).toHaveLength(0)
  })

  it('AC-16 계산을 멈추면 점도 멈추고 프레임을 요청하지 않으며, 이어 가면 멈춘 데서 이어 간다', () => {
    const view = setup(baselineAt(500))
    view.run(1000)

    view.loop.setRunning(false)
    view.run(BEAT_HOLD_MS + FRAME_MS * 2)
    const stopped = positions(view.dots('c1'))
    view.run(1000)
    expect(positions(view.dots('c1'))).toEqual(stopped)
    expect(view.dotFrames.waiting).toBe(false)

    view.loop.setRunning(true)
    view.run(FRAME_MS * 6)
    // 멈춘 동안(1초)을 따라잡지 않는다: 가장 뒤에 있던 점이 여섯 프레임 동안 간 거리는 그 시간 몫보다 짧다
    const behind = Math.min(...stopped.map((point) => Number(point.split(',')[0])))
    const ahead = view.dots('c1').map((circle) => Number(circle.getAttribute('cx'))).filter((x) => x > behind)
    const travelled = Math.min(...ahead) - behind
    expect(travelled).toBeGreaterThan(0)
    expect(travelled).toBeLessThanOrEqual(((LINE.x2 - STOP) * FRAME_MS * 6) / 900)
  })

  it('빠르기를 16배로 해도 점은 실제 시간으로 같은 빠르기로 지난다(점의 수만 흐르는 양을 나른다)', () => {
    function travelledIn(speed: number): number {
      const view = setup(baselineAt(500), { speed })
      view.run(1000)
      const before = view.dots('c1').map((circle) => Number(circle.getAttribute('cx')))
      view.run(FRAME_MS)
      const after = view.dots('c1').map((circle) => Number(circle.getAttribute('cx')))
      // 가장 뒤의 점이 한 프레임 동안 간 거리
      const behind = Math.min(...before)
      return Math.min(...after.filter((x) => x > behind)) - behind
    }

    expect(travelledIn(16)).toBeCloseTo(travelledIn(1), 1)
  })
})
