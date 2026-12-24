// @vitest-environment node
// 연결마다 자기 길의 값만 받는 저장소. 걸음마다가 아니라 계산의 1초마다 바뀐다
import { describe, expect, it } from 'vitest'
import { createSimLoop } from '../loop/simLoop'
import { baselineAt } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { createRoadStore } from './roadStore'

function setup(requestsPerSecond: number) {
  const frames = manualFrames()
  const loop = createSimLoop(baselineAt(requestsPerSecond), { frames, visibility: manualVisibility() })
  const store = createRoadStore(loop)
  loop.start()
  frames.advance(0)
  return { loop, frames, store }
}

describe('SPEC-015 길의 굵기 — 연결마다의 길', () => {
  it('걷기 전에는 가는 선이고, 첫 걸음에 흐르는 만큼의 굵기가 된다', () => {
    const { frames, store } = setup(500)
    expect(store.get('c1')).toEqual({ width: null })

    frames.advance(50)

    expect(store.get('c1')).toEqual({ width: 8.7 })
  })

  it('AC-2 트래픽을 바꾼 것은 계산의 다음 1초에 보인다: 올리면 굵어지고 내리면 가늘어진다', () => {
    const { loop, frames, store } = setup(500)
    frames.advance(500)
    store.get('c1')

    loop.setArchitecture(baselineAt(1000))
    frames.advance(250)
    expect(store.get('c1')).toEqual({ width: 8.7 })
    frames.advance(250)
    expect(store.get('c1')).toEqual({ width: 11.5 })

    loop.setArchitecture(baselineAt(100))
    for (let i = 0; i < 4; i += 1) frames.advance(250)
    expect(store.get('c1')).toEqual({ width: 5 })
  })

  it('굵기가 그대로인 길은 1초가 지나도 같은 객체라 그 선을 다시 그리지 않는다', () => {
    const { frames, store } = setup(500)
    frames.advance(500)
    const road = store.get('c1')

    for (let i = 0; i < 8; i += 1) frames.advance(250)

    expect(store.get('c1')).toBe(road)
  })

  it('처음부터 다시 돌면 바로 가는 선으로 돌아간다', () => {
    const { loop, frames, store } = setup(500)
    frames.advance(500)
    store.get('c1')

    loop.reset()

    expect(store.get('c1')).toEqual({ width: null })
  })

  it('SPEC-015 막 이은 연결은 1초를 기다리지 않고 첫 걸음에 굵기를 갖는다', () => {
    const { loop, frames, store } = setup(500)
    frames.advance(500)
    store.get('c1')
    const architecture = loop.getArchitecture()

    loop.setArchitecture({ ...architecture, connections: architecture.connections.map((each) => (each.id === 'c1' ? { ...each, id: 'fresh' } : each)) })
    frames.advance(50)

    expect(store.get('fresh')).toEqual({ width: 8.7 })
  })

  it('계산에 아직 없는 연결(막 이은 것)은 가는 선이다', () => {
    expect(setup(500).store.get('nowhere')).toEqual({ width: null })
  })
})
