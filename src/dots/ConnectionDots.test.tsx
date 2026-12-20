// 캔버스의 연결 선마다 흐르는 점이 붙는다. 연결 선은 이름("호출: 사용자에서 ALB까지")으로 찾고,
// 점은 장식이라(역할·이름 없음, aria-hidden) 그 선 안의 원과 무리의 data-shape·data-hot 을 직접 읽는다
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Canvas } from '../canvas/Canvas'
import { createSimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import { baselineAt } from '../test/architectures'
import { manualFrames, manualMotion, manualVisibility } from '../test/frames'

const CONNECTIONS = [
  '호출: 사용자에서 ALB까지',
  '호출: ALB에서 API 서버까지',
  '호출: API 서버에서 캐시까지',
  '호출: 캐시에서 DB까지',
  '넣기: API 서버에서 큐까지',
  '꺼내기: 큐에서 작업 처리까지',
  '호출: 작업 처리에서 외부 AI API까지',
]

function renderCanvas(architecture: Architecture, { reduced = false } = {}) {
  const loopFrames = manualFrames()
  const loop = createSimLoop(architecture, { frames: loopFrames, visibility: manualVisibility() })
  const dotFrames = manualFrames()
  const motion = manualMotion(reduced)
  render(<Canvas architecture={architecture} loop={loop} dotSources={{ frames: dotFrames, motion }} />)
  act(() => {
    loop.start()
    loopFrames.advance(0)
  })

  function run(milliseconds: number): void {
    act(() => {
      for (let t = 0; t < milliseconds; t += 16) {
        loopFrames.advance(16)
        dotFrames.advance(16)
      }
    })
  }

  return { run, motion }
}

function dotsOf(connection: string): Element {
  const dots = screen.getByRole('img', { name: connection }).querySelector('.connection-dots')
  if (!dots) throw new Error(`${connection} 에 점 무리가 없다`)
  return dots
}

describe('SPEC-002 흐르는 점 — 캔버스', () => {
  it('AC-10 연결 선마다 점이 흐른다(초당 500)', () => {
    const { run } = renderCanvas(baselineAt(500))
    run(1500)

    for (const connection of CONNECTIONS) expect(dotsOf(connection).querySelectorAll('circle').length).toBeGreaterThan(0)
  })

  it('AC-10 흐르는 양이 0 이면 연결 선에 점이 없다', () => {
    const { run } = renderCanvas(baselineAt(0))
    run(1500)

    for (const connection of CONNECTIONS) expect(dotsOf(connection).querySelectorAll('circle')).toHaveLength(0)
  })

  it('AC-11 호출의 선에는 채운 점, 넣기·꺼내기의 선에는 빈 고리가 흐른다', () => {
    const { run } = renderCanvas(baselineAt(500))
    run(500)

    expect(dotsOf('호출: 사용자에서 ALB까지')).toHaveAttribute('data-shape', 'fill')
    expect(dotsOf('넣기: API 서버에서 큐까지')).toHaveAttribute('data-shape', 'ring')
    expect(dotsOf('꺼내기: 큐에서 작업 처리까지')).toHaveAttribute('data-shape', 'ring')
  })

  it('AC-12 동작 줄이기가 켜져 있으면 어느 연결 선에도 점이 없다', () => {
    const { run } = renderCanvas(baselineAt(500), { reduced: true })
    run(1500)

    for (const connection of CONNECTIONS) expect(dotsOf(connection).querySelectorAll('circle')).toHaveLength(0)
  })

  it('점은 장식이라 보조 기술에 읽히지 않는다', () => {
    renderCanvas(baselineAt(500))

    for (const connection of CONNECTIONS) expect(dotsOf(connection)).toHaveAttribute('aria-hidden', 'true')
  })
})
