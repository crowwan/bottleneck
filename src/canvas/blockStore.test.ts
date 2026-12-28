// @vitest-environment node
// 요소마다 자기 블록 값만 받는 저장소. 값이 그대로인 요소는 같은 객체를 받아 다시 그리지 않는다
import { describe, expect, it } from 'vitest'
import { setLanguage } from '../language/language'
import { createSimLoop } from '../loop/simLoop'
import { baselineAt } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { createBlockStore } from './blockStore'
import { seoulOnly } from '../sim/products'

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

    expect(store.get('alb')).toMatchObject({ name: 'ALB', primary: '10%' })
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

  // 요소가 사라지는 길(지우기·되돌리기)에서 React Flow 가 요소 목록을 따라잡기 전에 그 요소 모양이 한 번 더 그려질 수 있다(SPEC-003 #63)
  it('아키텍처에 없는 요소를 물으면 값 없음(null)을 돌려준다', () => {
    const { store } = setup(500)

    expect(store.get('nowhere')).toBeNull()
  })

  it('고리에서 요소가 빠지면 그 요소의 값은 null 이 되고, 다른 요소의 값은 그대로 받는다', () => {
    const { loop, store } = setup(500)
    expect(store.get('db')).not.toBeNull()
    const baseline = baselineAt(500)

    loop.setArchitecture({
      duration: 300,
      regions: seoulOnly(),
      elements: baseline.elements.filter((element) => element.id !== 'db'),
      connections: baseline.connections.filter((connection) => connection.to !== 'db'),
    })

    expect(store.get('db')).toBeNull()
    expect(store.get('alb')).toMatchObject({ name: 'ALB' })
  })
})

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — 연결마다의 Service 글자', () => {
  it('걸음이 지나도 글자가 그대로면 같은 객체를 돌려준다(그 연결은 다시 그리지 않는다). Service 가 없는 연결은 null 이다', () => {
    const { loop, frames, store } = setup(500)
    const service = store.getService('c2')
    expect(service).toMatchObject({ label: 'Service 16/16' })
    const before = loop.getResult()

    frames.advance(500)

    expect(loop.getResult()).not.toBe(before)
    expect(store.getService('c2')).toBe(service)
    expect(store.getService('c1')).toBeNull()
  })
})

describe('SPEC-021 영어로 보기 — 블록 값의 언어', () => {
  it('AC-5 걸음이 없어도 언어가 바뀌면 알리고 바뀐 언어의 값을 준다. 글자가 없는 블록은 같은 객체다', () => {
    const { frames, store } = setup(1000)
    for (let step = 0; step < 4; step += 1) frames.advance(500)
    const alb = store.get('alb')
    expect(store.get('queue')).toMatchObject({ badge: '쌓이는 중' })
    let told = 0
    const stop = store.subscribe(() => (told += 1))

    setLanguage('en')

    expect(told).toBe(1)
    expect(store.get('queue')).toMatchObject({ badge: 'Queuing' })
    expect(store.get('user')).toMatchObject({ primary: '1,000 req/s' })
    expect(store.get('alb')).toBe(alb)
    stop()
  })
})
