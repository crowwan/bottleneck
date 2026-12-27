// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, FIRST_REGION_ID, type Architecture, type ConnectionMode } from '../sim/architecture'
import { exampleById, type ExampleId } from '../sim/examples'
import { createElement, seoulOnly } from '../sim/products'
import { createState, readResult, step, type ElementResult, type SimResult } from '../sim/step'
import { ONE_SECOND, run } from '../sim/testing'
import { regionOutage, twoRegions } from '../test/architectures'
import { flowLineOf, outageLineOf, roadOf, roadsOf, type RoadEnds } from './road'

describe('SPEC-015 길의 굵기', () => {
  it.each([
    [100, 5],
    [500, 8.7],
    [1000, 11.5],
    [2000, 15.4],
    [10_000, 16],
  ])('AC-1 초당 %d 이 흐르는 길의 굵기는 %d px 이다', (flow, width) => {
    expect(roadOf({ mode: 'call', flow }, undefined)).toEqual({ width })
  })

  it('AC-1 흐르지 않는 연결은 길이 없다(가는 선)', () => {
    expect(roadOf({ mode: 'call', flow: 0 }, undefined)).toEqual({ width: null })
    expect(roadOf(undefined, undefined)).toEqual({ width: null })
  })

  it('굵기는 방식과 상관없이 같은 자다: 넣기 · 꺼내기도 양이 같으면 호출과 같다', () => {
    for (const mode of ['enqueue', 'dequeue'] as const) expect(roadOf({ mode, flow: 500 }, undefined)).toEqual(roadOf({ mode: 'call', flow: 500 }, undefined))
  })
})

// 원인으로 무너진 요소(한도 400). 스스로 떨어뜨리지 않는다
const DB: RoadEnds['receiver'] = { incoming: 400, capacity: 400, rejected: 0, timedOut: 0, downRole: { role: 'cause' } }
const CALL = { mode: 'call', flow: 400 } as const
const FULL_CALL = { mode: 'call', flow: 500 } as const
// 스스로 떨어뜨리는 원인: 500 이 들어오는데 100 은 타임아웃
const DROPPING: RoadEnds = { stretch: 1, receiver: { incoming: 500, capacity: 400, rejected: 0, timedOut: 100, downRole: { role: 'cause' } } }

describe('SPEC-015 넘침 — 길 하나', () => {
  it('AC-7 앞에서 못 보낸 만큼 늘린 것이 오려던 양이다: 길은 그 양만큼 굵고, 빨간 줄은 그 굵기 × 못 받는 몫이다', () => {
    // 오려던 양 400 × 1.25 = 500 → 8.7, 못 받는 몫 100/500 → 8.7 × 0.2
    expect(roadOf(CALL, { stretch: 1.25, receiver: DB })).toEqual({ width: 8.7, overflow: { width: 1.7 } })
  })

  it('AC-7 원인이 스스로 떨어뜨리는 양도 같은 값을 준다: 거절 + 타임아웃 ÷ 들어오는 양', () => {
    expect(roadOf(FULL_CALL, DROPPING)).toEqual({ width: 8.7, overflow: { width: 1.7 } })
    expect(roadOf(FULL_CALL, { ...DROPPING, receiver: { ...DROPPING.receiver, rejected: 50, timedOut: 200 } }).overflow?.width).toBe(4.4)
  })

  it('앞에서 못 보낸 것과 받는 요소가 떨어뜨린 것이 함께 있으면 더한다', () => {
    // 오려던 양 500 가운데 100 은 못 오고, 온 400 의 1/4 은 떨어진다 → 200/500
    expect(roadOf(CALL, { stretch: 1.25, receiver: { ...DB, capacity: 300, timedOut: 100 } }).overflow?.width).toBe(3.5)
  })

  it('줄어든 한도로 대기열이 한꺼번에 넘쳐도 빨간 줄은 길보다 굵지 않다', () => {
    expect(roadOf(FULL_CALL, { ...DROPPING, receiver: { ...DROPPING.receiver, timedOut: 900 } }).overflow?.width).toBe(8.7)
  })

  it('다 받아 내면 넘침이 없다. 화면에 0 으로 적힐 만큼 적은 것도, 흐르지 않는 길도 그렇다', () => {
    expect(roadOf(CALL, { stretch: 1, receiver: DB })).toEqual({ width: 8 })
    expect(roadOf(CALL, { stretch: 1.0001, receiver: DB })).toEqual({ width: 8 })
    expect(roadOf(CALL, undefined)).toEqual({ width: 8 })
    expect(roadOf({ mode: 'call', flow: 0 }, { stretch: 1.25, receiver: DB })).toEqual({ width: null })
  })

  it('AC-8 따라 무너진 요소로 가는 길은 그 요소가 스스로 떨어뜨리는 것이 있어도 넘침이 없다', () => {
    expect(roadOf(FULL_CALL, { stretch: 1.25, receiver: { ...DROPPING.receiver, downRole: { role: 'follow', causes: ['db'] } } })).toEqual({ width: 8.7 })
  })

  it('AC-11 넣기 · 꺼내기 연결에는 넘침이 없다', () => {
    for (const mode of ['enqueue', 'dequeue'] as const) expect(roadOf({ mode, flow: 400 }, { stretch: 1.25, receiver: DB })).toEqual({ width: 8 })
  })
})

// 손으로 적은 결과: 요소마다 [들어온 양, 처리한 양, 따라간 원인], 연결마다 [앞, 뒤, 흐른 양, 방식]. db 가 원인이고 한도는 capacity 다
type Passed = readonly [incoming: number, outgoing: number, causes?: readonly string[]]
type Line = readonly [from: string, to: string, flow: number, mode?: ConnectionMode]

function scene(passed: Readonly<Record<string, Passed>>, lines: readonly Line[], capacity = 400, timedOut = 0): [Architecture, SimResult] {
  const ids = [...new Set(lines.flatMap(([from, to]) => [from, to]))]
  const architecture: Architecture = {
    duration: 300,
    regions: seoulOnly(),
    elements: ids.map((id) => createElement('alb', { id, name: id, x: 0, y: 0 })),
    connections: lines.map(([from, to]) => createConnection(`${from}-${to}`, from, to)),
  }
  const base = readResult(createState(architecture))
  const toDb = lines.filter(([, to]) => to === 'db').reduce((total, [, , flow]) => total + flow, 0)
  const elements = new Map(
    [...base.elements].map(([id, element]): [string, ElementResult] => {
      if (id === 'db') return [id, { ...element, incoming: toDb, outgoing: Math.min(toDb, capacity), capacity, timedOut, status: 'down', downRole: { role: 'cause' } }]
      const [incoming, outgoing, causes] = passed[id] ?? [0, 0]
      return [id, { ...element, incoming, outgoing, downRole: causes === undefined ? null : { role: 'follow', causes } }]
    }),
  )
  const connections = new Map(lines.map(([from, to, flow, mode = 'call']) => [`${from}-${to}`, { mode, flow }] as const))
  return [architecture, { ...base, elements, connections }]
}

const labelsIn = (at: [Architecture, SimResult]) => [...roadsOf(...at)].flatMap(([id, { overflow }]) => (overflow?.label ? [[id, `${overflow.label.amount} · ${overflow.label.limit}`]] : []))

describe('SPEC-015 넘침 — 원인까지 이어진 길을 거슬러', () => {
  it('AC-7 · AC-9 · AC-10 바로 앞의 따라 무너진 요소가 못 보낸 것을 센다', () => {
    const at = scene({ user: [500, 500], api: [500, 400, ['db']] }, [['user', 'api', 500], ['api', 'db', 400]])
    expect(roadsOf(...at).get('api-db')).toEqual({ width: 8.7, overflow: { width: 1.7, label: { amount: '초당 500', limit: '한도 400' } } })
    expect(flowLineOf(...at, 'api-db')).toBe('초당 500 · 100 은 못 받음')
    expect(roadsOf(...at).get('user-api')).toEqual({ width: 8.7 })
    expect(flowLineOf(...at, 'user-api')).toBe('초당 500')
    expect(flowLineOf(...at, 'nowhere')).toBe('초당 0')
  })

  it('떨어뜨리지 않는 캐시를 사이에 두어도, 그 앞에서 못 보낸 만큼이 원인으로 가는 길에 보인다', () => {
    // API 서버는 1,500 가운데 1,200 을 처리하고, 캐시는 그 1/3 을 DB 로 흘린다 → 오려던 양 500
    const at = scene({ api: [1500, 1200, ['db']], cache: [1200, 1200] }, [['user', 'api', 1500], ['api', 'cache', 1200], ['cache', 'db', 400]])
    expect(flowLineOf(...at, 'cache-db')).toBe('초당 500 · 100 은 못 받음')
    expect(roadsOf(...at).get('api-cache')?.overflow).toBeUndefined()
  })

  it('따라 무너진 요소가 줄지어 있으면 못 보낸 비율을 곱한다', () => {
    const at = scene({ alb: [1000, 800, ['db']], api: [800, 400, ['db']] }, [['alb', 'api', 800], ['api', 'db', 400]])
    expect(flowLineOf(...at, 'api-db')).toBe('초당 1,000 · 600 은 못 받음')
  })

  it('여러 길이 모이는 요소는 오려던 양의 합 ÷ 흐른 양의 합으로 늘린다', () => {
    // 한쪽은 두 배로 오려 했고(100 → 200) 한쪽은 그대로(300): (200 + 300) ÷ 400
    const at = scene({ a: [200, 100, ['db']], b: [300, 300], alb: [400, 400] }, [['a', 'alb', 100], ['b', 'alb', 300], ['alb', 'db', 400]])
    expect(flowLineOf(...at, 'alb-db')).toBe('초당 500 · 100 은 못 받음')
  })

  it('다른 원인을 따라 무너졌거나 무너지지 않은 요소는 그대로 지나간다. 원인이 둘이면 그 가운데 하나여도 센다', () => {
    const lines: Line[] = [['api', 'db', 400]]
    expect(flowLineOf(...scene({ api: [500, 400, ['other']] }, lines), 'api-db')).toBe('초당 400')
    expect(flowLineOf(...scene({ api: [500, 400] }, lines), 'api-db')).toBe('초당 400')
    expect(flowLineOf(...scene({ api: [500, 400, ['other', 'db']] }, lines), 'api-db')).toBe('초당 500 · 100 은 못 받음')
  })

  it('앞 요소가 쌓인 것을 비우는 동안에는 들어온 것보다 많이 보내도 넘침이 없다. 하나도 처리하지 못한 요소에서도 값이 선다', () => {
    expect(flowLineOf(...scene({ api: [300, 400, ['db']] }, [['api', 'db', 400]]), 'api-db')).toBe('초당 400')
    expect(flowLineOf(...scene({ api: [300, 0, ['db']] }, [['api', 'db', 0]]), 'api-db')).toBe('초당 0')
  })

  it('AC-11 큐 너머로는 거슬러 가지 않는다: 큐에 쌓이는 것은 못 받는 것이 아니다', () => {
    const at = scene({ queue: [900, 400, ['db']], worker: [400, 400] }, [['queue', 'worker', 400, 'dequeue'], ['worker', 'db', 400]])
    expect(flowLineOf(...at, 'worker-db')).toBe('초당 400')
  })

  it('AC-9 넘치는 길이 둘 이상 들어오면 이름표는 오려던 양이 가장 큰 길 하나에 합친 양으로 붙고, 빨간 줄과 뜨는 정보는 길마다다', () => {
    const at = scene({}, [['a', 'db', 1000], ['b', 'db', 2000]], 1000, 2000)
    expect(labelsIn(at)).toEqual([['b-db', '합쳐 초당 3,000 · 한도 1,000']])
    expect([...roadsOf(...at).values()].map(({ overflow }) => overflow?.width)).toEqual([7.7, 10.3])
    expect(flowLineOf(...at, 'a-db')).toBe('초당 1,000 · 667 은 못 받음')
  })

  it('AC-9 오려던 양이 같으면 이름표는 앞의 길에 붙는다', () => {
    expect(labelsIn(scene({}, [['a', 'db', 1500], ['b', 'db', 1500]], 1000, 2000))).toEqual([['a-db', '합쳐 초당 3,000 · 한도 1,000']])
  })

  it('못 받는 양 뒤의 조사는 숫자를 읽는 소리를 따른다', () => {
    expect(flowLineOf(...scene({}, [['a', 'db', 500]], 398, 102), 'a-db')).toBe('초당 500 · 102 는 못 받음')
    expect(flowLineOf(...scene({}, [['a', 'db', 500]], 397, 103), 'a-db')).toBe('초당 500 · 103 은 못 받음')
  })
})

describe('SPEC-015 넘침 — 계산의 결과로', () => {
  function runExample(id: ExampleId, requestsPerSecond: number, seconds: number): [Architecture, SimResult] {
    const { architecture: example } = exampleById(id)
    const architecture: Architecture = {
      ...example,
      elements: example.elements.map((element) => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element)),
    }
    let state = createState(architecture)
    while (readResult(state).time < seconds) state = step(architecture, state)
    return [architecture, readResult(state)]
  }

  it('AC-7 · AC-8 "API 서버 + DB" 초당 500: DB 는 스스로 떨어뜨리지 않지만 DB 로 가는 길만 넘친다', () => {
    const at = runExample('apiDb', 500, 60)
    expect(at[1].elements.get('db')?.timedOut).toBe(0)
    // API 서버는 스스로 떨어뜨리는 것이 있다(원인을 가리지 않으면 그 길에도 빨간 줄이 생긴다)
    expect(at[1].elements.get('api')?.timedOut).toBeGreaterThan(0)
    expect(labelsIn(at)).toEqual([['c3', '초당 500 · 한도 400']])
    expect(flowLineOf(...at, 'c3')).toBe('초당 500 · 100 은 못 받음')
  })

  it.each(['cachedApi', 'asyncQueue'] as const)('%s 초당 1,500: 캐시를 사이에 둔 DB 로 가는 길만 넘친다(1,500 의 30%)', (id) => {
    expect(labelsIn(runExample(id, 1500, 120)).map(([, label]) => label)).toEqual(['초당 450 · 한도 400'])
  })

  it('원인이 스스로 떨어뜨리는 "자동 확장하는 API"에서는 받는 요소의 타임아웃 ÷ 들어오는 양 그대로다', () => {
    const at = runExample('autoscaleApi', 1500, 100)
    const api = at[1].elements.get('api')
    if (api === undefined || api.timedOut === 0) throw new Error('API 서버가 떨어뜨리는 때가 아니다')
    const road = roadsOf(...at).get('c2')
    expect(road?.width).toBe(13.6) // 초당 1,500 그대로
    expect(road?.overflow?.width).toBeCloseTo((13.6 * api.timedOut) / api.incoming, 1)
  })
})

describe('SPEC-020 멈춘 리전으로 가는 길', () => {
  const roadsAfter = (architecture: Architecture, seconds: number) => roadsOf(architecture, readResult(run(architecture, seconds * ONE_SECOND)))
  const seoulRoad = (architecture: Architecture, seconds: number) => roadsAfter(architecture, seconds).get('c-to-seoul')

  it('AC-13 판정 전에는 평소의 굵기로 가서 실패하고, 넘어가는 동안 가늘어지며, 다 넘어가면 끊긴다. 남은 리전의 길은 그만큼 굵어진다', () => {
    const architecture = regionOutage()
    const usual = seoulRoad(architecture, 59)
    expect(usual).toEqual({ width: 7.2 })
    expect(seoulRoad(architecture, 70)).toEqual({ width: 7.2, outage: 'failing' })
    expect(seoulRoad(architecture, 180)).toEqual({ width: 5.7, outage: 'failing' })
    expect(seoulRoad(architecture, 211)).toEqual({ width: null, outage: 'cut' })
    expect(roadsAfter(architecture, 70).get('c-to-virginia')).toEqual({ width: 6.2 })
    expect(roadsAfter(architecture, 211).get('c-to-virginia')?.width).toBe(8.7)
  })

  it('AC-13 장애가 끝나도 다시 건강하다고 판정될 때까지는 끊긴 채이고, 돌아오는 동안에는 평소의 길이다', () => {
    const architecture = regionOutage('latency', { start: 10, length: 160 }) // 판정 1:40, 다 넘어감 2:40, 끝 2:50, 다시 건강함 4:20
    expect(seoulRoad(architecture, 200)).toEqual({ width: null, outage: 'cut' })
    expect(seoulRoad(architecture, 290)).toEqual({ width: 5.7 })
  })

  it('멈춘 리전 안의 길에는 흐르는 것이 없다', () => {
    const roads = roadsAfter(regionOutage(), 70)
    for (const { id } of regionOutage().connections.filter(({ from }) => from.startsWith('seoul'))) expect(roads.get(id)).toEqual({ width: null })
  })

  it('Route 53 을 지나지 않고 멈춘 리전으로 가는 길도 가서 실패한다', () => {
    const base = twoRegions()
    const architecture: Architecture = { ...base, regions: base.regions.map((region) => (region.id === FIRST_REGION_ID ? { ...region, outage: { start: 5, length: null } } : region)) }
    const roads = roadsAfter(architecture, 10)
    expect(roads.get('c-korea')?.outage).toBe('failing')
    expect(roads.get('c-us')?.outage).toBeUndefined()
  })

  it('AC-13 올리면 왜 실패하는지 · 왜 가지 않는지가 한 줄로 뜬다', () => {
    const architecture = regionOutage()
    const line = (seconds: number) => outageLineOf(architecture, readResult(run(architecture, seconds * ONE_SECOND)), 'c-to-seoul')
    expect([line(59), line(70), line(211)]).toEqual([null, '리전 장애 — 가서 모두 실패한다', '건강하지 않다고 판정해 보내지 않는다'])
  })
})
