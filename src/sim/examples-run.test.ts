// @vitest-environment node
// 예시를 돌려 처음 트래픽 값을 고정한다. 앞의 셋은 SPEC-004 AC-17~19(재는 방법은 baseline-run.test.ts 와 같다: 60초 돌리기·firstDown),
// 넷째 "자동 확장하는 API" 는 SPEC-006 AC-39(모양 "갑자기"를 끝까지, 끝 값으로 이어 노드가 하나 남을 때까지). SPEC-005 AC-42 도 여기서 지킨다
// 계산을 고쳐 여기가 깨지면 예시의 값을 다시 재서 스펙의 숫자(SPEC-004 "예시 셋", SPEC-006 "예시 자동 확장하는 API")와 함께 고친다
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

describe('SPEC-006 클러스터 펼쳐 보기 — 예시 넷째 "자동 확장하는 API"', () => {
  const JUMP = 60 // "갑자기"가 뛰는 시각(5분의 20%)
  const DROP = 240 // 바닥으로 내리는 시각(80%)
  const END = 300
  const CAUGHT_UP = 180 // 처리 한도가 들어오는 양을 넘는 시각. 꼭대기가 끝나기 60초 전
  const DRAINED = 186 // 밀린 대기열까지 비운 시각
  const AFTER_END = 450 // 끝 값으로 이어 가 노드가 하나만 남은(435) 뒤까지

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

  function clusterOf({ api }: Moment) {
    if (api.cluster === null) throw new Error('API 서버에 클러스터가 없다')
    return api.cluster
  }

  // 스펙의 표와 같은 차례: [도는 중, 뜨는 중, 자리 없음, 뜬 노드, 뜨는 중인 노드]
  function rowOf(moment: Moment): number[] {
    const up = clusterOf(moment).nodes.filter((node) => node.up).length
    return [moment.api.count ?? 0, moment.api.starting ?? 0, clusterOf(moment).unplaced, up, clusterOf(moment).nodes.length - up]
  }

  const rowAt = (time: number) => rowOf(at(time))

  function responseTimeOf({ result }: Moment): number {
    const sent = result.sources.get('user')
    if (sent === undefined) throw new Error('사용자의 결과가 없다')
    return sent.responseTime
  }

  it('AC-39 뛰기 전(바닥, 초당 150)에는 노드 하나에 파드 셋(빈자리 하나)이고 무너진 곳이 없다', () => {
    const before = between(0, JUMP)
    expect(before.every(({ result }) => result.firstDown === null && downIds(result).length === 0)).toBe(true)
    expect(before.every((moment) => clusterOf(moment).nodes.length === 1)).toBe(true)
    expect(rowAt(59)).toEqual([3, 0, 0, 1, 0])
    expect(at(59).api).toMatchObject({ status: 'ok' })
    expect(at(59).api.incoming).toBeCloseTo(150, 5)
    expect(at(59).api.utilization ?? 0).toBeCloseTo(0.5, 2)
  })

  it('AC-39 뛴 뒤(초당 600) 넷째 파드는 빈자리에 놓이고, 다섯째부터 자리 없음으로 쌓이며 노드가 늘어난다', () => {
    expect(at(JUMP).result.firstDown).toBe('api')
    expect(rowAt(75)).toEqual([3, 1, 0, 1, 0]) // 넷째: 노드 1 의 빈자리
    expect(rowAt(90)).toEqual([3, 1, 1, 1, 1]) // 다섯째: 자리가 없어 노드 2 를 부른다
    expect(rowAt(105)).toEqual([4, 0, 2, 1, 1])
    expect(rowAt(135)).toEqual([4, 0, 4, 1, 1]) // 가장 많이 쌓였을 때
    expect(rowAt(150)).toEqual([4, 4, 1, 2, 1]) // 노드 2 가 떠 기다리던 넷이 한꺼번에 놓인다
    expect(Math.max(...moments.map((moment) => clusterOf(moment).unplaced))).toBe(4)
  })

  it('AC-39 못 따라간 동안은 1:00 부터 3:00 까지 120초이고, 꼭대기가 끝나기 60초 전에 처리 한도가 들어오는 양을 넘는다', () => {
    expect(moments.filter(isBehind)).toEqual(between(JUMP, CAUGHT_UP))
    expect(CAUGHT_UP).toBe(DROP - 60)
    expect(rowAt(CAUGHT_UP)).toEqual([8, 0, 3, 2, 1])
    // 파드 넷이 한꺼번에 들어와 처리 한도가 계단으로 뛴다
    expect(at(CAUGHT_UP - 1).api.capacity ?? 0).toBeCloseTo(400, 5)
    expect(at(CAUGHT_UP).api.capacity ?? 0).toBeCloseTo(800, 5)
  })

  it('AC-39 밀린 대기열을 비운 3:06 부터는 무너진 곳이 없다', () => {
    expect(at(DRAINED - 1).result.firstDown).toBe('api')
    expect(between(DRAINED, AFTER_END).every(({ result }) => result.firstDown === null)).toBe(true)
    // 여덟의 사용률이 75% 라 꼭대기 동안은 아슬아슬이다
    expect(between(DRAINED, DROP).every(({ api }) => api.status === 'warn')).toBe(true)
    expect(between(DROP, AFTER_END).every(({ api }) => api.status === 'ok')).toBe(true)
  })

  it('AC-39 끝 값으로 이어 가면 파드가 11 에서 4 까지 줄고, 빈 노드가 사라져 하나만 남는다', () => {
    expect(rowAt(END)).toEqual([11, 0, 0, 4, 0])
    expect(rowAt(405)).toEqual([4, 0, 0, 2, 0])
    expect(rowAt(AFTER_END)).toEqual([4, 0, 0, 1, 0])
  })

  it('파드와 노드의 수는 스펙의 표에 적힌 때에만 바뀐다', () => {
    const changed = moments.flatMap((moment, index) =>
      index > 0 && rowOf(moment).join() !== rowOf(moments[index - 1]).join() ? [[moment.time, ...rowOf(moment)]] : [],
    )
    expect(changed).toEqual([
      [75, 3, 1, 0, 1, 0],
      [90, 3, 1, 1, 1, 1],
      [105, 4, 0, 2, 1, 1],
      [120, 4, 0, 3, 1, 1],
      [135, 4, 0, 4, 1, 1],
      [150, 4, 4, 1, 2, 1],
      [165, 4, 4, 2, 2, 1],
      [180, 8, 0, 3, 2, 1],
      [195, 8, 0, 4, 2, 1],
      [210, 8, 4, 1, 3, 1],
      [225, 8, 4, 2, 3, 1],
      [240, 12, 0, 3, 3, 1],
      [255, 12, 0, 2, 3, 1],
      [270, 12, 1, 0, 4, 0],
      [285, 12, 0, 0, 4, 0],
      [300, 11, 0, 0, 4, 0],
      [315, 10, 0, 0, 3, 0],
      [330, 9, 0, 0, 3, 0],
      [345, 8, 0, 0, 3, 0],
      [360, 7, 0, 0, 3, 0],
      [375, 6, 0, 0, 2, 0],
      [390, 5, 0, 0, 2, 0],
      [405, 4, 0, 0, 2, 0],
      [435, 4, 0, 0, 1, 0],
    ])
  })

  it('응답 시간은 가장 클 때 3초(타임아웃)다', () => {
    expect(Math.max(...moments.map(responseTimeOf))).toBeCloseTo(3, 2)
  })

  // 처리 한도가 400 → 800 으로 뛰어 밀린 것까지 초당 800 이 DB 로 가는 3:00~3:06 이 가장 바쁘다. RDS 보통(800)이면 여기서 무너진다
  it('AC-39 DB 는 끝까지 무너지지 않는다(밀린 것을 받는 3:00~3:06 에도 50%, 꼭대기에서 37.5%)', () => {
    expect(moments.every(({ db }) => db.status === 'ok')).toBe(true)
    expect(at(CAUGHT_UP).db.utilization ?? 0).toBeCloseTo(0.5, 2)
    expect(Math.max(...moments.map(({ db }) => db.utilization ?? 0))).toBeCloseTo(0.5, 2)
    expect(at(239).db.utilization ?? 0).toBeCloseTo(0.375, 2)
  })
})
