// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { EditCommand } from '../edit/commands'
import { createEditor, edit } from '../edit/editor'
import { createSimLoop } from '../loop/simLoop'
import { FIRST_REGION_ID, type Architecture } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { NODE_METHOD_DEFAULTS } from '../sim/methods'
import { STEP_SECONDS } from '../sim/step'
import { withNodes } from '../sim/testing'
import { largeCluster, SECOND_REGION_ID } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { createEventsStore, MAX_LINES, type EventLine } from './eventsStore'
import { podNamesOf } from './lines'

const API = exampleById('autoscaleApi').architecture // 1:15 과 1:30 에 늘고 2:15 와 2:30 에 노드가 뜬다
const REGION = FIRST_REGION_ID

function start(architecture: Architecture, speed = 16) {
  const frames = manualFrames()
  const loop = createSimLoop(architecture, { frames, visibility: manualVisibility(), speed })
  const store = createEventsStore(loop)
  loop.start()
  frames.advance(0)
  // 계산의 시각이 until 초를 넘을 때까지. 한 프레임에 frame ms 가 지난다
  const runTo = (until: number, frame = 25) => {
    while (loop.getResult().time < until - 1e-9) frames.advance(frame)
  }
  return { loop, store, frames, runTo }
}

function removed(architecture: Architecture, command: EditCommand): Architecture {
  const result = edit(createEditor(architecture), command)
  if (!result.ok) throw new Error('지우지 못했다')
  return result.editor.present
}

const round = (time: number) => Math.round(time * 100) / 100
const textsOf = (lines: readonly EventLine[]) => lines.map(({ first, last, count, type, reason, object, message, pods }) => [round(first), round(last), count, type, reason, object, pods?.count ?? 0, message].join(' '))

// 노드 최대가 둘이라 하나가 끝까지 기다린다. Cluster Autoscaler 가 10초마다 부르지 못했다고 남긴다
const CAPPED = withNodes(API, { method: 'clusterAutoscaler', ...NODE_METHOD_DEFAULTS.clusterAutoscaler.values, max: 2 })

describe('SPEC-023 Events — 쌓기', () => {
  it('AC-8 같은 문서를 두 번 돌리면 줄이 글자까지 같다', () => {
    const texts = [start(API), start(API)].map(({ store, runTo }) => {
      runTo(300)
      return textsOf(store.read(REGION))
    })
    expect(texts[0].length).toBeGreaterThan(15)
    expect(texts[1]).toEqual(texts[0])
  })

  it('AC-10 16배에서 한 프레임에 열두 걸음을 가도 빠짐없어 1배의 줄과 같다', () => {
    const slow = start(CAPPED, 1)
    const fast = start(CAPPED, 16)
    slow.runTo(300, 50)
    // 0.6초 = 12걸음씩
    fast.runTo(300, 600 / 16)
    expect(textsOf(fast.store.read(REGION))).toEqual(textsOf(slow.store.read(REGION)))
    expect(slow.store.read(REGION).map(({ reason }) => reason)).toContain('NotTriggerScaleUp')
  })

  it('AC-9 같은 오브젝트에 같은 메시지가 되풀이되면 새로 쌓지 않고 그 줄이 끝으로 오며 횟수와 처음 · 마지막 시각이 적힌다', () => {
    const { store, runTo } = start(CAPPED)
    const capped = () => store.read(REGION).filter(({ reason }) => reason === 'NotTriggerScaleUp')
    runTo(95)
    const [once] = capped()
    expect(once).toMatchObject({ count: 1, first: 90, last: 90 })
    runTo(275)
    const [repeated, ...others] = capped()
    expect(others).toEqual([])
    expect(repeated).toMatchObject({ id: once.id, count: 19, first: 90, last: 270, object: once.object })
    expect(repeated.times.map(Math.round)).toEqual(Array.from({ length: 19 }, (_, index) => 90 + index * 10))
    // 4:20 에 뜬 노드의 줄들보다 뒤다
    expect(store.read(REGION).at(-1)).toBe(repeated)
  })

  it('AC-9 되풀이가 이어져도 남은 시각은 초마다 하나이고 시험 길이만큼만 든다', () => {
    const { store, loop, runTo } = start(withNodes(CAPPED, { callInterval: 0 }))
    runTo(300)
    loop.setRunning(true)
    runTo(700)
    const line = store.read(REGION).find(({ reason, count }) => reason === 'NotTriggerScaleUp' && count > 1000)
    if (line === undefined) throw new Error('되풀이한 줄이 없다')
    expect(line.times.length).toBeLessThanOrEqual(API.duration + 1)
    expect(line.times.at(0)).toBeGreaterThan(line.last - API.duration - 1)
    expect(line.first).toBeLessThan(100)
  })

  it('AC-10 클러스터마다 가장 새 줄부터 200줄까지 남는다', () => {
    // 노드 서른에 파드 삼백이 1초마다 거의 없어졌다 다시 놓인다: 놓일 때마다 노드 수만큼의 Scheduled 가 남는다
    const base = withNodes(largeCluster(), { min: 30 })
    const swinging = (count: number): Architecture => ({
      ...base,
      elements: base.elements.map((element) =>
        element.kind === 'compute' && element.settings.autoscale !== null
          ? { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, enabled: true, interval: 1000, terminationTime: 0, min: count, max: count } } }
          : element,
      ),
    })
    const { store, loop, runTo } = start(swinging(150))
    const seen = new Set<number>()
    for (let turn = 1; turn <= 20; turn += 1) {
      loop.setArchitecture(swinging(turn % 2 === 0 ? 150 : 1))
      runTo(turn)
      for (const { id } of store.read(REGION)) seen.add(id)
    }
    const lines = store.read(REGION)
    expect(lines).toHaveLength(MAX_LINES)
    expect(seen.size).toBeGreaterThan(MAX_LINES)
    // 남은 것은 마지막으로 남은 때가 가장 새것이고 오래된 것부터다
    expect(lines.map(({ last }) => last)).toEqual(lines.map(({ last }) => last).sort((x, y) => x - y))
    expect(lines[0].last).toBeGreaterThan(3)
    expect(lines.at(-1)?.last).toBeGreaterThan(19)
  })

  it('AC-10 처음부터를 누르면 비고 알리며, 다시 돌면 같은 줄이 쌓인다. 멈추고 이어 가는 것에는 그대로다', () => {
    const { store, loop, runTo } = start(API)
    runTo(100)
    const before = textsOf(store.read(REGION))
    const deployment = { type: 'deployment', id: 'api' } as const
    expect(before.length).toBeGreaterThan(0)
    expect(store.read(REGION, deployment).length).toBeGreaterThan(0)
    loop.setRunning(false)
    loop.setRunning(true)
    expect(textsOf(store.read(REGION))).toEqual(before)

    let notified = 0
    store.subscribe(() => (notified += 1))
    loop.reset()
    expect(notified).toBe(1)
    expect(store.read(REGION)).toEqual([])
    expect(store.read(REGION, deployment)).toEqual([])
    runTo(100)
    expect(textsOf(store.read(REGION))).toEqual(before)
  })

  it('AC-10 고리의 한 걸음 앞을 물어도(멈춘 채 고친 것의 미리 보기) 줄이 쌓이지 않는다', () => {
    const { store, loop, runTo } = start(API, 1)
    runTo(75 - STEP_SECONDS, 50)
    expect(loop.getNextResult().time).toBeCloseTo(75)
    expect(store.read(REGION)).toEqual([])
  })

  it('줄이 바뀐 프레임에만 알리고, 그 사이에는 같은 객체다', () => {
    const { store, runTo } = start(API)
    let notified = 0
    store.subscribe(() => (notified += 1))
    runTo(74)
    expect(notified).toBe(0)
    runTo(76)
    expect(notified).toBe(1)
    const lines = store.read(REGION)
    runTo(89)
    expect(notified).toBe(1)
    expect(store.read(REGION)).toBe(lines)
  })

  it('고른 Deployment · 노드의 줄만 읽고, 다른 것의 줄이 생겨도 제 것이 그대로면 같은 객체다', () => {
    const { store, runTo } = start(API)
    runTo(136)
    const node = store.read(REGION, { type: 'node', number: 2 })
    expect(node.map(({ reason }) => reason)).toEqual(['Launched', 'NodeReady'])
    const all = store.read(REGION)
    runTo(151)
    expect(store.read(REGION)).not.toBe(all)
    expect(store.read(REGION, { type: 'node', number: 2 })).toBe(node)
    const deployment = store.read(REGION, { type: 'deployment', id: 'api' })
    expect(deployment.length + node.length + store.read(REGION, { type: 'node', number: 3 }).length).toBe(store.read(REGION).length)
    expect(store.read(REGION, { type: 'deployment', id: 'db' })).toEqual([])
  })

  it('클러스터는 리전마다 따로 쌓인다: 장애로 멈춘 서울에는 없고, 받아 낸 버지니아에만 남는다', () => {
    const { store, runTo } = start(exampleById('regionOutage').architecture)
    runTo(300)
    expect(store.read(REGION)).toEqual([])
    const virginia = store.read(SECOND_REGION_ID)
    expect(virginia.map(({ reason }) => reason)).toContain('Scheduled')
    expect(virginia.find(({ reason }) => reason === 'Scheduled')?.message).toMatch(/\.ec2\.internal$/)
  })

  it('"자동 확장하는 API"의 줄은 올림 → 못 놓음 → 노드를 부름 → 노드가 뜸 → 놓임 → 뜸의 차례다', () => {
    const { store, runTo } = start(API)
    runTo(160)
    const lines = store.read(REGION)
    const failed = lines.find(({ reason }) => reason === 'FailedScheduling')
    const names = (line: EventLine | undefined) => (line?.pods ? podNamesOf(line.pods, 10) : [])
    const [waiting] = names(failed)
    // 못 놓인 그 파드를 따라간다
    const story = lines.filter((line) => names(line).includes(waiting) || line.reason === 'SuccessfulRescale' || (line.subject.type === 'node' && line.subject.number === 2))
    expect(story.filter(({ first }) => first === 75 || first >= 135).map(({ reason }) => reason)).toEqual(['SuccessfulRescale', 'FailedScheduling', 'Nominated', 'Launched', 'NodeReady', 'Scheduled', 'Started'])
  })

  // 화면이 고친 것은 다음 걸음부터 쓰인다. 고치기 전 걸음의 일과 고친 문서가 한 프레임에 섞이지 않아야 한다
  it('도는 중에 Deployment 를 지워도 깨지지 않고, 남은 줄은 클러스터에 그대로이며 그 뒤로는 그 Deployment 의 줄이 없다', () => {
    // 1:15.00 의 걸음이 파드를 늘린다. 그 앞 · 그 걸음 · 뒤에서 지운다
    for (const at of [74.95, 75, 75.05, 90, 135]) {
      const { store, loop, frames, runTo } = start(API, 1)
      runTo(at, 50)
      const before = textsOf(store.read(REGION))
      loop.setArchitecture(removed(API, { type: 'removeElements', ids: ['api'] }))
      for (let step = 0; step < 1200; step += 1) frames.advance(50)
      expect(textsOf(store.read(REGION)).slice(0, before.length), `${at}초에 지움`).toEqual(before)
      expect(textsOf(store.read(REGION, { type: 'deployment', id: 'api' })), `${at}초에 지움`).toEqual(before.filter((_, index) => store.read(REGION)[index].subject.type === 'deployment'))
    }
  })

  it('도는 중에 리전을 지웠다가 되돌려도 깨지지 않는다', () => {
    const base = exampleById('regionOutage').architecture
    const { store, loop, frames, runTo } = start(base)
    // 버지니아가 서울의 몫까지 받아 늘어나는 동안
    runTo(240)
    expect(store.read(SECOND_REGION_ID).length).toBeGreaterThan(0)
    for (let turn = 0; turn < 20; turn += 1) {
      loop.setArchitecture(turn % 2 === 0 ? removed(base, { type: 'removeRegion', region: SECOND_REGION_ID }) : base)
      for (let step = 0; step < 5; step += 1) frames.advance(25)
    }
    expect(loop.getResult().time).toBeGreaterThan(270)
  })

  it('고른 것마다 읽은 것은 열여섯까지만 기억한다: 노드의 번호는 늘 새것이라 오래 켜 두면 앞의 줄들이 쌓인다', () => {
    const { store, runTo } = start(API)
    runTo(140)
    const node = (number: number) => store.read(REGION, { type: 'node', number })
    const second = node(2)
    for (let number = 3; number <= 17; number += 1) node(number)
    expect(node(2)).toBe(second)
    node(18)
    expect(node(2)).not.toBe(second)
    expect(node(2)).toEqual(second)
  })
})
