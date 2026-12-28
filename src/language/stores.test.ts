// @vitest-environment node
// SPEC-021 AC-5 글자가 든 값을 들고 있는 저장소는 계산이 멈춰 있어도 언어가 바뀌면 알리고, 그 언어의 글자를 준다
import { describe, expect, it } from 'vitest'
import { createBlockStore } from '../canvas/blockStore'
import { createRoadStore } from '../canvas/roadStore'
import { createSimLoop } from '../loop/simLoop'
import { exampleById } from '../sim/examples'
import { baselineAt } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { connectionTipId, createTipStore } from '../tip/tipStore'
import { setLanguage } from './language'

function stopped(architecture = baselineAt(1500), quarters = 80) {
  const frames = manualFrames()
  const loop = createSimLoop(architecture, { frames, visibility: manualVisibility() })
  loop.start()
  frames.advance(0)
  for (let quarter = 0; quarter < quarters; quarter += 1) frames.advance(250)
  return { loop, frames }
}

function counting(subscribe: (listener: () => void) => () => void) {
  let told = 0
  const stop = subscribe(() => (told += 1))
  return { told: () => told, stop }
}

describe('SPEC-021 영어로 보기 — 글자가 든 저장소', () => {
  it('올리면 뜨는 정보: 요소와 연결의 글자가 바뀐다', () => {
    const { loop } = stopped()
    const tips = createTipStore(loop, createBlockStore(loop))
    const { told, stop } = counting(tips.subscribe)
    const [element, connection] = ['db', connectionTipId('c1')]
    expect([tips.get(element), tips.get(connection)]).toMatchObject([{ rows: expect.arrayContaining([['사용률', expect.any(String)]]) }, { mode: '호출' }])

    setLanguage('en')

    expect(told()).toBe(1)
    expect([tips.get(element), tips.get(connection)]).toMatchObject([{ rows: expect.arrayContaining([['Utilization', expect.any(String)]]) }, { mode: 'Call' }])
    stop()
    setLanguage('ko')
    expect(told()).toBe(1)
  })

  it('길: 이름표는 마지막으로 센 양 그대로 말만 바뀌고, 글자가 없는 길은 같은 객체다', () => {
    const { architecture } = exampleById('apiDb')
    const at = (requestsPerSecond: number) => ({ ...architecture, elements: architecture.elements.map((element) => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element)) })
    const { loop, frames } = stopped(at(500))
    const roads = createRoadStore(loop)
    const { told } = counting(roads.subscribe)
    expect(roads.get('c3').overflow?.label).toEqual({ amount: '초당 500', limit: '한도 400' })
    const plain = roads.get('c1')
    // 다음 1초가 되기 전에 값이 달라졌다. 언어를 바꿨다고 먼저 세지 않는다
    loop.setArchitecture(at(600))
    frames.advance(250)
    const before = told()

    setLanguage('en')

    expect(told()).toBe(before + 1)
    expect(roads.get('c3').overflow?.label).toEqual({ amount: '500 req/s', limit: 'Capacity 400' })
    expect(roads.get('c1')).toBe(plain)
  })
})
