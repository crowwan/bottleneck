// @vitest-environment node
// 예시를 돌려 처음 트래픽 값을 고정한다. 앞의 셋은 SPEC-004 AC-17~19(재는 방법은 baseline-run.test.ts 와 같다: 60초 돌리기·firstDown),
// 넷째 "자동 확장하는 API" 는 SPEC-005 AC-42(모양 "갑자기"를 끝까지, 끝 값으로 더 돌리기)
// 계산을 고쳐 여기가 깨지면 예시의 처음 트래픽을 다시 재서 스펙의 숫자(SPEC-004 "예시 셋", SPEC-005 "예시 넷째")와 함께 고친다
import { beforeAll, describe, expect, it } from 'vitest'
import type { Architecture } from './architecture'
import { exampleById, type ExampleId } from './examples'
import { createState, readResult, step, type ElementResult, type SimResult } from './step'
import { elementOf, ONE_SECOND, run } from './testing'

// 슬라이더 끝은 처음 값의 4배다(src/controls/traffic.ts 의 sliderMax). src/sim 은 화면 쪽(controls)을 가져올 수 없어 여기에 적는다
const SLIDER_RANGE = 4

const SIXTY_SECONDS = ONE_SECOND * 60

function initialTraffic(architecture: Architecture): number {
  const source = architecture.elements.find((element) => element.kind === 'source')
  if (source === undefined || source.kind !== 'source') throw new Error('발생원이 없다')
  return source.settings.requestsPerSecond
}

// 발생원의 초당 요청 수만 바꾼 아키텍처
function withTraffic(architecture: Architecture, requestsPerSecond: number): Architecture {
  return {
    ...architecture,
    elements: architecture.elements.map((element) =>
      element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element,
    ),
  }
}

function runSixtySeconds(id: ExampleId, requestsPerSecond: number): SimResult {
  return readResult(run(withTraffic(exampleById(id).architecture, requestsPerSecond), SIXTY_SECONDS))
}

function downIds(result: SimResult): string[] {
  return [...result.elements].flatMap(([id, element]) => (element.status === 'down' ? [id] : []))
}

describe('SPEC-004 저장과 예시 — 예시의 처음 트래픽', () => {
  const API_DB_END = initialTraffic(exampleById('apiDb').architecture) * SLIDER_RANGE

  it('처음 트래픽은 "API 서버 + DB" 초당 200, "캐시를 둔 API"·"큐로 나눈 비동기 작업" 초당 500 이다', () => {
    expect(initialTraffic(exampleById('apiDb').architecture)).toBe(200)
    expect(initialTraffic(exampleById('cachedApi').architecture)).toBe(500)
    expect(initialTraffic(exampleById('asyncQueue').architecture)).toBe(500)
  })

  describe('AC-17 예시마다 처음 트래픽으로 60초', () => {
    let results: Map<ExampleId, SimResult>

    beforeAll(() => {
      const ids: ExampleId[] = ['apiDb', 'cachedApi', 'asyncQueue']
      results = new Map(ids.map((id) => [id, runSixtySeconds(id, initialTraffic(exampleById(id).architecture))]))
    })

    function resultOf(id: ExampleId): SimResult {
      const found = results.get(id)
      if (found === undefined) throw new Error(`${id} 를 돌리지 않았다`)
      return found
    }

    it('AC-17 예시마다 처음 트래픽으로 60초를 돌리면 먼저 무너진 곳이 없다', () => {
      for (const id of results.keys()) {
        expect(resultOf(id).firstDown, id).toBeNull()
        expect(downIds(resultOf(id)), id).toEqual([])
      }
    })

    it('AC-17 "API 서버 + DB" 의 DB 는 처음 트래픽에서 사용률 50% 로 괜찮음이다', () => {
      const db = elementOf(resultOf('apiDb'), 'db')
      expect(db.status).toBe('ok')
      expect(db.utilization ?? 0).toBeCloseTo(0.5, 2)
    })
  })

  describe('AC-18·19 "API 서버 + DB" 의 슬라이더 끝(처음 값의 4배)', () => {
    let apiDbAtEnd: SimResult
    let cachedApiAtApiDbEnd: SimResult

    beforeAll(() => {
      apiDbAtEnd = runSixtySeconds('apiDb', API_DB_END)
      cachedApiAtApiDbEnd = runSixtySeconds('cachedApi', API_DB_END)
    })

    it('AC-18 "API 서버 + DB" 는 트래픽을 슬라이더 끝까지 올리면 DB 가 먼저 무너진다', () => {
      expect(API_DB_END).toBe(800)
      expect(apiDbAtEnd.firstDown).toBe('db')
      expect(elementOf(apiDbAtEnd, 'db').downRole).toEqual({ role: 'cause' })
    })

    it('AC-19 "캐시를 둔 API" 는 "API 서버 + DB" 의 DB 가 무너지는 트래픽에서 무너지는 곳이 없다', () => {
      expect(cachedApiAtApiDbEnd.firstDown).toBeNull()
      expect(downIds(cachedApiAtApiDbEnd)).toEqual([])
    })
  })

  it('예시마다 자기 슬라이더 끝에서는 무너지는 곳이 생긴다', () => {
    for (const id of ['apiDb', 'cachedApi', 'asyncQueue'] as const) {
      const end = initialTraffic(exampleById(id).architecture) * SLIDER_RANGE
      expect(runSixtySeconds(id, end).firstDown, id).not.toBeNull()
    }
  })
})

describe('SPEC-005 부하 테스트 — 예시 넷째 "자동 확장하는 API"', () => {
  const JUMP = 60 // "갑자기"가 뛰는 시각(5분의 20%)
  const DROP = 240 // 바닥으로 내리는 시각(80%)
  const END = 300
  const AFTER_END = END + 120 // 끝 값으로 이어 돌리는 시간까지

  // 걸음마다의 값. 시각은 걸은 수로 세어 소수 오차가 쌓이지 않게 한다
  type Moment = { readonly time: number; readonly api: ElementResult; readonly db: ElementResult; readonly result: SimResult }
  let moments: Moment[]

  beforeAll(() => {
    const architecture = exampleById('autoscaleApi').architecture
    let state = createState(architecture)
    moments = Array.from({ length: AFTER_END * ONE_SECOND }, (_, index) => {
      state = step(architecture, state)
      const result = readResult(state)
      return { time: (index + 1) / ONE_SECOND, api: elementOf(result, 'api'), db: elementOf(result, 'db'), result }
    })
  })

  const between = (from: number, to: number) => moments.filter(({ time }) => time >= from && time < to)
  const isBehind = ({ api }: Moment) => api.incoming > (api.capacity ?? Infinity)

  function at(time: number): Moment {
    const found = moments.find((moment) => moment.time === time)
    if (found === undefined) throw new Error(`${time}초의 값이 없다`)
    return found
  }

  function responseTimeOf({ result }: Moment): number {
    const sent = result.sources.get('user')
    if (sent === undefined) throw new Error('사용자의 결과가 없다')
    return sent.responseTime
  }

  it('AC-42 뛰기 전(바닥, 초당 150)에는 무너진 곳이 없고 API 서버는 3개로 사용률 50% 다', () => {
    const before = between(0, JUMP)
    expect(before.every(({ result }) => result.firstDown === null && downIds(result).length === 0)).toBe(true)
    expect(at(59).api).toMatchObject({ count: 3, starting: 0, status: 'ok' })
    expect(at(59).api.incoming).toBeCloseTo(150, 5)
    expect(at(59).api.utilization ?? 0).toBeCloseTo(0.5, 2)
  })

  it('AC-42 뛴 뒤(초당 600) API 서버가 1:00 부터 2:15 까지 못 따라가고 먼저 무너진 곳이 된다', () => {
    expect(between(JUMP, 135).every(isBehind)).toBe(true)
    expect(at(JUMP).result.firstDown).toBe('api')
    // 처음 늘린 것은 뜨는 시간(30초) 뒤에야 처리 한도에 들어간다
    expect(at(104).api).toMatchObject({ count: 3 })
    expect(at(105).api).toMatchObject({ count: 4 })
  })

  it('AC-42 꼭대기가 끝나기 전(2:15)에 처리 한도가 들어오는 양을 따라잡고 3:00 부터는 괜찮음이다', () => {
    expect(at(135).api.count).toBe(6)
    expect(between(136, DROP).some(isBehind)).toBe(false)
    // 여섯째는 한도가 들어오는 양과 같고, 일곱째부터 넘는다
    expect(at(150).api.capacity ?? 0).toBeGreaterThan(at(150).api.incoming)
    // 밀린 대기열까지 비우면 무너진 곳이 없다
    expect(between(165, AFTER_END).every(({ result }) => result.firstDown === null)).toBe(true)
    expect(between(180, DROP).every(({ api }) => api.status === 'ok')).toBe(true)
  })

  it('응답 시간은 가장 클 때 3초(타임아웃), 개수는 가장 많을 때 11 이다', () => {
    expect(Math.max(...moments.map(responseTimeOf))).toBeCloseTo(3, 2)
    expect(Math.max(...moments.map(({ api }) => api.count ?? 0))).toBe(11)
  })

  it('AC-42 끝 값으로 이어 가면 개수가 7 에서 4 까지 줄어든다', () => {
    expect(at(END).api.count).toBe(7)
    expect(at(345).api.count).toBe(4)
    expect(at(AFTER_END).api.count).toBe(4)
  })

  it('AC-42 DB 는 끝까지 무너지지 않는다(사용률은 가장 클 때 87.5%, 꼭대기에서 75%)', () => {
    expect(moments.every(({ db }) => db.status !== 'down')).toBe(true)
    expect(Math.max(...moments.map(({ db }) => db.utilization ?? 0))).toBeCloseTo(0.875, 2)
    expect(at(239).db.utilization ?? 0).toBeCloseTo(0.75, 2)
  })
})
