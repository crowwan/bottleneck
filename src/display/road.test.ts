// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Architecture } from '../sim/architecture'
import { exampleById, type ExampleId } from '../sim/examples'
import { createState, readResult, step, type SimResult } from '../sim/step'
import { endsOf, flowLineOf, roadOf, type RoadEnds } from './road'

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

// 원인인 DB(한도 400)와 그것을 따라 무너진 API 서버: 500 이 들어와 400 만 처리해 DB 로 보낸다. DB 는 스스로 떨어뜨리지 않는다
const DB: RoadEnds['receiver'] = { incoming: 400, capacity: 400, rejected: 0, timedOut: 0, downRole: { role: 'cause' } }
const API: RoadEnds['sender'] = { incoming: 500, outgoing: 400, downRole: { role: 'follow', causes: ['db'] } }
const HELD: RoadEnds = { sender: API, receiver: DB, receiverId: 'db' }
const CALL = { mode: 'call', flow: 400 } as const

// 원인인 API 서버가 스스로 떨어뜨린다: 500 이 들어오는데 100 은 타임아웃. 앞의 ALB 는 다 보낸다
const DROPPING: RoadEnds = {
  sender: { incoming: 500, outgoing: 500, downRole: null },
  receiver: { incoming: 500, capacity: 400, rejected: 0, timedOut: 100, downRole: { role: 'cause' } },
  receiverId: 'api',
}
const FULL_CALL = { mode: 'call', flow: 500 } as const

// 줄이 바뀌지 않는 빈칸은 보통 빈칸으로 읽는다
const labelOf = (...args: Parameters<typeof roadOf>) => roadOf(...args).overflow?.label.replaceAll('\u00a0', ' ')

function runExample(id: ExampleId, requestsPerSecond: number, seconds: number): { architecture: Architecture; result: SimResult } {
  const { architecture: example } = exampleById(id)
  const architecture: Architecture = {
    ...example,
    elements: example.elements.map((element) => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element)),
  }
  let state = createState(architecture)
  while (readResult(state).time < seconds) state = step(architecture, state)
  return { architecture, result: readResult(state) }
}

describe('SPEC-015 넘침', () => {
  it('AC-7 원인을 따라 무너진 앞 요소가 못 보낸 양을 센다: 길은 오려던 양만큼 굵고, 빨간 줄은 그 굵기 × 못 받는 몫이다', () => {
    // 오려던 양 400 × 500/400 = 500 → 8.7, 못 받는 몫 100/500 → 8.7 × 0.2
    expect(roadOf(CALL, HELD)).toMatchObject({ width: 8.7, overflow: { width: 1.7 } })
  })

  it('AC-7 원인이 스스로 떨어뜨리는 양도 같은 값을 준다: 거절 + 타임아웃 ÷ 들어오는 양', () => {
    expect(roadOf(FULL_CALL, DROPPING)).toEqual(roadOf(CALL, HELD))
    expect(roadOf(FULL_CALL, { ...DROPPING, receiver: { ...DROPPING.receiver, rejected: 50, timedOut: 200 } }).overflow?.width).toBe(4.4)
  })

  it('앞 요소가 못 보낸 것과 받는 요소가 떨어뜨린 것이 함께 있으면 더한다', () => {
    // 오려던 양 500 가운데 100 은 못 오고, 온 400 의 1/4 은 떨어진다 → 200/500
    const both: RoadEnds = { ...HELD, receiver: { ...DB, capacity: 300, timedOut: 100 } }
    expect(roadOf(CALL, both).overflow?.width).toBe(3.5)
    expect(flowLineOf(CALL, both)).toBe('초당 500 · 200 은 못 받음')
  })

  it('못 받는 몫은 0 과 1 사이다: 줄어든 한도로 대기열이 한꺼번에 넘쳐도 길보다 굵지 않고, 앞 요소가 쌓인 것을 비우는 동안에는 없다', () => {
    expect(roadOf(FULL_CALL, { ...DROPPING, receiver: { ...DROPPING.receiver, timedOut: 900 } }).overflow?.width).toBe(8.7)
    expect(roadOf(CALL, { ...HELD, sender: { ...API, incoming: 300 } })).toEqual({ width: 8 })
  })

  it('다 받아 내면 넘침이 없다. 화면에 0 으로 적힐 만큼 적은 것도 없는 것이다', () => {
    expect(roadOf(CALL, { ...HELD, sender: { ...API, incoming: 400 } }).overflow).toBeUndefined()
    expect(roadOf(CALL, { ...HELD, sender: { ...API, incoming: 400.04 } })).toEqual({ width: 8 })
    expect(roadOf(CALL, undefined).overflow).toBeUndefined()
  })

  it('앞 요소가 하나도 처리하지 못해 흐르지 않는 길은 가는 선이다', () => {
    expect(roadOf({ mode: 'call', flow: 0 }, { ...HELD, sender: { ...API, outgoing: 0 } })).toEqual({ width: null })
  })

  it('앞 요소가 다른 원인만 따라 무너졌으면 못 보낸 양을 세지 않는다. 원인이 둘이면 두 길에서 모두 센다', () => {
    expect(roadOf(CALL, { ...HELD, sender: { ...API, downRole: { role: 'follow', causes: ['cache'] } } }).overflow).toBeUndefined()
    const two: RoadEnds['sender'] = { ...API, downRole: { role: 'follow', causes: ['cache', 'db'] } }
    for (const receiverId of ['cache', 'db']) expect(roadOf(CALL, { ...HELD, sender: two, receiverId }).overflow?.width).toBe(1.7)
  })

  it('AC-8 따라 무너진 요소로 가는 길은 그 요소가 스스로 떨어뜨리는 것이 있어도 넘침이 없다', () => {
    const follow: RoadEnds = { ...DROPPING, receiver: { ...DROPPING.receiver, downRole: { role: 'follow', causes: ['db'] } } }
    expect(roadOf(FULL_CALL, follow)).toEqual({ width: 8.7 })
    expect(flowLineOf(FULL_CALL, follow)).toBe('초당 500')
  })

  it('AC-9 이름표는 "초당 N · 한도 N"이다: 오려던 양과 받는 요소의 한도', () => {
    expect(labelOf(CALL, HELD)).toBe('초당 500 · 한도 400')
    expect(labelOf(FULL_CALL, DROPPING)).toBe('초당 500 · 한도 400')
  })

  it('AC-10 올리면 뜨는 한 줄은 흐르는 양이고, 넘치면 못 받는 양도 있다. 조사는 숫자를 읽는 소리를 따른다', () => {
    expect(flowLineOf(FULL_CALL, undefined)).toBe('초당 500')
    expect(flowLineOf(undefined, undefined)).toBe('초당 0')
    expect(flowLineOf(CALL, HELD)).toBe('초당 500 · 100 은 못 받음')
    expect(flowLineOf(FULL_CALL, { ...DROPPING, receiver: { ...DROPPING.receiver, timedOut: 102 } })).toBe('초당 500 · 102 는 못 받음')
  })

  it('AC-11 넣기 · 꺼내기 연결에는 넘침이 없다', () => {
    for (const mode of ['enqueue', 'dequeue'] as const) {
      expect(roadOf({ mode, flow: 400 }, HELD)).toEqual({ width: 8 })
      expect(flowLineOf({ mode, flow: 400 }, HELD)).toBe('초당 400')
    }
  })
})

describe('SPEC-015 넘침 — 계산의 결과로', () => {
  function roadIn(id: ExampleId, requestsPerSecond: number, seconds: number, from: string, to: string) {
    const { architecture, result } = runExample(id, requestsPerSecond, seconds)
    const connection = architecture.connections.find((candidate) => candidate.from === from && candidate.to === to)
    if (connection === undefined) throw new Error(`${from} 에서 ${to} 로 가는 연결이 없다`)
    return { result, args: [result.connections.get(connection.id), endsOf(connection, result)] as const }
  }

  it('AC-7 · AC-8 "API 서버 + DB" 초당 500: DB 는 스스로 떨어뜨리지 않지만 DB 로 가는 길이 넘치고, API 서버로 가는 길은 아니다', () => {
    const db = roadIn('apiDb', 500, 60, 'api', 'db')
    expect(db.result.elements.get('db')?.timedOut).toBe(0)
    expect(roadOf(...db.args)).toMatchObject({ width: 8.7, overflow: { width: 1.7 } })
    expect(labelOf(...db.args)).toBe('초당 500 · 한도 400')
    expect(flowLineOf(...db.args)).toBe('초당 500 · 100 은 못 받음')

    // API 서버는 스스로 떨어뜨리는 것이 있다(원인을 가리지 않으면 여기에도 빨간 줄이 생긴다)
    const api = roadIn('apiDb', 500, 60, 'alb', 'api')
    expect(api.result.elements.get('api')?.timedOut).toBeGreaterThan(0)
    expect(roadOf(...api.args)).toEqual({ width: 8.7 })
  })

  it('원인이 스스로 떨어뜨리는 "자동 확장하는 API"에서는 받는 요소의 타임아웃 ÷ 들어오는 양 그대로다', () => {
    const { result, args } = roadIn('autoscaleApi', 1500, 100, 'alb', 'api')
    const api = result.elements.get('api')
    if (api === undefined || api.timedOut === 0) throw new Error('API 서버가 떨어뜨리는 때가 아니다')
    const road = roadOf(...args)
    expect(road.width).toBe(13.6) // 초당 1,500 그대로
    expect(road.overflow?.width).toBeCloseTo((13.6 * api.timedOut) / api.incoming, 1)
  })
})
