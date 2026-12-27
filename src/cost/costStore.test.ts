// @vitest-environment node
// 비용을 다시 세는 때(SPEC-013 "위 줄의 값"): 1초마다 · 처음부터 · 고친 순간. 세는 법 자체는 src/sim/cost.test.ts 가 본다
import { describe, expect, it } from 'vitest'
import { applyCommand, type EditCommand } from '../edit/commands'
import { createSimLoop } from '../loop/simLoop'
import { FIRST_REGION_ID, type Architecture } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { INSTANCES } from '../sim/instances'
import { manualFrames, manualVisibility } from '../test/frames'
import { createCostStore } from './costStore'

// 기준 예시(스펙 "기준 예시의 값"): 처음 $0.8177, 초당 500 이 흐르면 $1.6121
const IDLE = 0.8177
const FLOWING = 1.6121012

function start(initial: Architecture = exampleById('asyncQueue').architecture) {
  const frames = manualFrames()
  const loop = createSimLoop(initial, { frames, visibility: manualVisibility() })
  const costs = createCostStore(loop)
  let notified = 0
  costs.subscribe(() => (notified += 1))
  loop.start()
  frames.advance(0)
  let nextId = 100

  // 앱이 고친 것을 넘기는 차례 그대로: 고리 먼저, 그다음 비용
  function change(next: Architecture): void {
    loop.setArchitecture(next)
    costs.setArchitecture(next)
  }
  return {
    loop,
    costs,
    notified: () => notified,
    // 0.1초씩 간다(한 프레임에 두 걸음)
    run: (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 10); i += 1) frames.advance(100)
    },
    change,
    edit: (command: EditCommand) => {
      const result = applyCommand(loop.getArchitecture(), command, nextId)
      if (!result.ok) throw new Error(`명령을 받지 않았다: ${result.reason}`)
      nextId = result.nextId
      change(result.architecture)
    },
    hourly: () => costs.get().hourly,
  }
}

// 3.5초 흐르고 멈춘 기준 예시
function paused() {
  const app = start()
  app.run(3.5)
  app.loop.setRunning(false)
  expect(app.hourly()).toBeCloseTo(FLOWING, 4)
  return app
}

describe('SPEC-013 비용을 다시 세는 때', () => {
  it('AC-10 도는 동안 1초마다 한 번 바뀌고 그 사이에는 같은 객체다', () => {
    const { costs, run, notified, hourly } = start()
    const first = costs.get()
    expect(first.hourly).toBeCloseTo(IDLE, 4)

    run(0.9)
    expect(costs.get()).toBe(first)
    run(0.1)
    expect(costs.get()).not.toBe(first)
    expect(notified()).toBe(1)

    run(3)
    expect(notified()).toBe(4)
    expect(hourly()).toBeCloseTo(FLOWING, 4)
  })

  it('AC-10 멈춘 동안에는 마지막 값이고, 처음부터 다시 돌면 처음 값이다', () => {
    const { costs, loop, run, hourly } = paused()
    const last = costs.get()
    run(5)
    expect(costs.get()).toBe(last)

    loop.reset()
    expect(hourly()).toBeCloseTo(IDLE, 4)
  })

  it('AC-9 AC-10 멈춘 동안 제품을 바꾸거나 놓거나 지우면 그 차이만큼 바로 바뀐다', () => {
    const { edit, hourly } = paused()
    edit({ type: 'changeProduct', id: 'db', product: 'rdsLarge' })
    expect(hourly()).toBeCloseTo(FLOWING - 0.102 + 0.4688, 4)

    edit({ type: 'removeElements', ids: ['db'] })
    expect(hourly()).toBeCloseTo(FLOWING - 0.102, 4)

    edit({ type: 'addElement', kind: 'cache', x: 0, y: 600 })
    expect(hourly()).toBeCloseTo(FLOWING - 0.102 + 0.192, 4)
  })

  it('AC-10 멈춘 동안 인스턴스 종류를 바꾸면 노드의 값이 바로 바뀐다', () => {
    const { edit, costs } = paused()
    // CPU 가 같아 파드 16개가 그대로 노드 넷에 놓인다
    edit({ type: 'setInstanceType', region: FIRST_REGION_ID, instanceType: 'r7g.large' })
    const line = costs.get().lines.find(({ unit }) => unit === 'cluster')
    expect(line).toMatchObject({ instanceType: 'r7g.large', nodes: 4 })
    expect(line?.hourly).toBeCloseTo(0.1 + 4 * INSTANCES['r7g.large'].hourlyPrice, 4)
  })

  it('AC-10 멈춘 동안 Lambda 의 자기 일 시간을 바꾸면 GB-초가 바로 바뀐다', () => {
    const { loop, edit, hourly } = paused()
    const worker = loop.getArchitecture().elements.find(({ product }) => product === 'lambda')
    if (worker?.kind !== 'compute') throw new Error('작업 처리는 컴퓨트다')
    edit({ type: 'setSettings', id: worker.id, change: { kind: 'compute', settings: { ...worker.settings, workTime: worker.settings.workTime + 1 } } })
    // 한 건이 1초 길어진다: 초당 10건 × 3,600 × 0.5GB × 1초
    expect(hourly()).toBeCloseTo(FLOWING + 18_000 * 0.0000166667, 3)
  })

  it('AC-10 멈춘 동안 트래픽을 반으로 줄이면 흐름의 끝까지 쓴 만큼 내는 몫이 바로 반이 된다', () => {
    const { edit, hourly } = paused()
    edit({ type: 'setSettings', id: 'user', change: { kind: 'source', settings: { requestsPerSecond: 250, shape: 'flat', location: 'korea' } } })
    expect(hourly()).toBeCloseTo((IDLE + FLOWING) / 2, 3)
  })

  it('AC-9 멈춘 동안 놓은 Deployment 의 노드도 이어 가기 전에 센다', () => {
    const { edit, costs } = start({ ...exampleById('asyncQueue').architecture, elements: [], connections: [] })
    expect(costs.get()).toMatchObject({ lines: [], hourly: 0 })
    edit({ type: 'addElement', kind: 'compute', x: 0, y: 0 })
    const [line] = costs.get().lines
    expect(line).toMatchObject({ unit: 'cluster' })
    expect(line.hourly).toBeGreaterThan(0.1)
  })

  it('AC-10 고친 것을 되돌리면 앞의 값이다. 멈춘 채 지웠다 되살린 Deployment 의 노드도 센다', () => {
    const { loop, costs, edit, change, hourly } = paused()
    const before = loop.getArchitecture()
    edit({ type: 'changeProduct', id: 'db', product: 'rdsLarge' })
    change(before)
    expect(hourly()).toBeCloseTo(FLOWING, 4)

    edit({ type: 'removeElements', ids: ['api'] })
    expect(hourly()).toBeLessThan(FLOWING - 0.4)
    change(before)
    // 결과에서는 빠져 있어, 아키텍처가 앞의 것이어도 한 걸음 간 결과로 센다
    expect(costs.get().lines.find(({ unit }) => unit === 'cluster')).toMatchObject({ nodes: 4 })
  })

  it('AC-10 0초에 멈춘 채 고치고 처음부터를 눌러도 처음 값이다', () => {
    const { loop, edit, hourly } = start()
    loop.setRunning(false)
    edit({ type: 'changeProduct', id: 'db', product: 'rdsLarge' })
    expect(hourly()).toBeGreaterThan(IDLE + 0.4)
    loop.reset()
    expect(hourly()).toBeCloseTo(IDLE - 0.102 + 0.4688, 4)
  })

  it('AC-9 도는 동안에도 고친 순간에 바뀐다', () => {
    const { edit, run, costs } = start()
    run(1.2)
    edit({ type: 'removeElements', ids: ['db'] })
    expect(costs.get().lines.some(({ id }) => id === 'db')).toBe(false)
  })

  it('AC-10 블록을 옮기거나 이름을 바꾸는 것은 값을 다시 세지 않는다', () => {
    const { edit, run, costs } = start()
    run(1.2)
    const before = costs.get()
    edit({ type: 'moveElements', ids: ['db'], dx: 20, dy: 0 })
    edit({ type: 'rename', id: 'db', name: '주문 DB' })
    expect(costs.get()).toBe(before)
  })
})
