// @vitest-environment node
// 요소마다 자기 블록 값만 받는 저장소. 값이 그대로인 요소는 같은 객체를 받아 다시 그리지 않는다
import { describe, expect, it } from 'vitest'
import { createSimLoop } from '../loop/simLoop'
import { baselineAt } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { createBlockStore } from './blockStore'

function setup(requestsPerSecond: number) {
  const frames = manualFrames()
  const loop = createSimLoop(baselineAt(requestsPerSecond), { frames, visibility: manualVisibility() })
  loop.start()
  frames.advance(0)
  return { loop, frames, store: createBlockStore(loop) }
}

describe('SPEC-002 흐름 보기 — 요소마다의 블록 값', () => {
  it('AC-5 고리의 지금 결과로 요소의 블록 값을 준다', () => {
    const { frames, store } = setup(500)
    expect(store.get('alb')).toMatchObject({ name: 'ALB', primary: '0%' })

    frames.advance(500)

    expect(store.get('alb')).toMatchObject({ name: 'ALB', primary: '10%', secondary: '초당 500' })
  })

  it('걸음이 지나도 값이 그대로인 요소는 같은 객체를 돌려준다(그 블록은 다시 그리지 않는다)', () => {
    const { frames, store } = setup(500)
    frames.advance(500)
    frames.advance(500)
    const alb = store.get('alb')

    frames.advance(500)

    expect(store.get('alb')).toBe(alb)
  })

  it('값이 바뀐 요소는 새 객체를 돌려준다', () => {
    // 초당 1,000: 큐에 쌓인 것이 걸음마다 는다
    const { frames, store } = setup(1000)
    frames.advance(500)
    const queue = store.get('queue')

    frames.advance(500)

    expect(store.get('queue')).not.toBe(queue)
    expect(store.get('queue')).toMatchObject({ kind: 'queue', state: 'warn', badge: '쌓이는 중' })
  })

  it('고리의 아키텍처가 바뀌면 걸음을 기다리지 않고 새 아키텍처로 값을 만든다(#26 이 트래픽을 바꾸는 자리)', () => {
    const { loop, store } = setup(500)
    const renamed = baselineAt(500)
    expect(store.get('alb')).toMatchObject({ name: 'ALB' })

    loop.setArchitecture({
      ...renamed,
      elements: renamed.elements.map((element) => (element.id === 'alb' ? { ...element, name: '앞 ALB' } : element)),
    })

    expect(store.get('alb')).toMatchObject({ name: '앞 ALB' })
  })

  it('없는 요소를 물으면 알 수 없다고 실패한다', () => {
    const { store } = setup(500)

    expect(() => store.get('nowhere')).toThrow('nowhere')
  })
})
