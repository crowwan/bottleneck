// @vitest-environment node
// 예시를 돌려 처음 트래픽 값을 고정한다. 앞의 셋은 SPEC-004 AC-17~19(재는 방법은 baseline-run.test.ts 와 같다: 60초 돌리기·firstDown),
// 넷째 "자동 확장하는 API" 는 SPEC-008 AC-30(모양 "갑자기"를 끝까지, 끝 값으로 이어 노드가 하나 남을 때까지). SPEC-005 AC-42·SPEC-006 AC-39 도 여기서 지킨다
// 다섯째 "쉬다가 깨어나는 워커" 는 SPEC-008 AC-31(모양 "몰아서"를 끝까지, 끝 값으로 이어 다시 0개가 될 때까지)
// 여섯째 "노드를 나눠 쓰는 API 와 워커" 는 SPEC-010 AC-40(모양 "갑자기"를 끝까지)
// 일곱째 "메모리가 먼저 차는 워커" 는 SPEC-012 AC-28(모양 "갑자기"를 끝까지, 인스턴스 종류를 바꿔 한 번 더)
// 여덟째 "두 리전에 나눈 서비스" 는 SPEC-019 AC-14(모양 "일정"을 끝까지, 정책 셋으로)
// 아홉째 "리전 하나가 죽는 서비스" 는 SPEC-020 AC-17(상태 확인의 간격 둘로 끝까지)
// 열째 "배포하는 동안의 서비스" 는 SPEC-024 AC-21(maxUnavailable 둘로 끝까지)
// 계산을 고쳐 여기가 깨지면 예시의 값을 다시 재서 스펙의 숫자(SPEC-004 "예시 셋", SPEC-008·SPEC-010·SPEC-012 "예시")와 함께 고친다
import { beforeAll, describe, expect, it } from 'vitest'
import type { Architecture, InstanceType, RoutingPolicy } from './architecture'
import { exampleById, type ExampleId } from './examples'
import type { HealthCheck } from './failover'
import { INSTANCES } from './instances'
import { NODE_METHOD_DEFAULTS } from './methods'
import { emptyRoomOf, fitOf } from './room'
import { createState, readResult, step, type ElementResult, type QueueResult, type SimResult } from './step'
import { clusterOf, elementOf, ONE_SECOND, run, withNodes } from './testing'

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

// 스펙의 표와 같은 차례: [도는 중(Ready), 뜨는 중(준비 전인 Running 0/1 까지), 자리 없음, 뜬 노드, 뜨는 중인 노드]. Terminating 은 표에 없다(SPEC-022)
function podRowOf(result: SimResult, id: string): number[] {
  const { count, starting, notReady, unplaced } = elementOf(result, id)
  const { nodes } = clusterOf(result)
  const up = nodes.filter((node) => node.up).length
  return [count ?? 0, (starting ?? 0) + (notReady ?? 0), unplaced ?? 0, up, nodes.length - up]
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

describe('SPEC-008 확장 방식 설정 — 예시 넷째 "자동 확장하는 API"', () => {
  const JUMP = 60 // "갑자기"가 뛰는 시각(5분의 20%)
  const DROP = 240 // 바닥으로 내리는 시각(80%)
  const END = 300
  const CAUGHT_UP = 165 // 처리 한도가 들어오는 양을 넘는 시각. 꼭대기가 끝나기 75초 전
  const DRAINED = 171 // 밀린 대기열까지 비운 시각
  const AFTER_END = 555 // 끝 값으로 이어 가 노드가 하나만 남은(545.05) 뒤까지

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

  // 값을 바꾼 예시를 시험이 끝날 때까지 돌린 걸음마다의 결과
  function untilEnd(architecture: Architecture): SimResult[] {
    let state = createState(architecture)
    return Array.from({ length: END * ONE_SECOND }, () => {
      state = step(architecture, state)
      return readResult(state)
    })
  }

  const between = (from: number, to: number) => moments.filter(({ time }) => time >= from && time < to)
  const isBehind = ({ api }: Moment) => api.incoming > (api.capacity ?? Infinity)

  function at(time: number): Moment {
    const found = moments.find((moment) => moment.time === time)
    if (found === undefined) throw new Error(`${time}초의 값이 없다`)
    return found
  }

  const rowOf = ({ result }: Moment) => podRowOf(result, 'api')

  const rowAt = (time: number) => rowOf(at(time))

  function responseTimeOf({ result }: Moment): number {
    const sent = result.sources.get('user')
    if (sent === undefined) throw new Error('사용자의 결과가 없다')
    return sent.responseTime
  }

  it('AC-30 뛰기 전(바닥, 초당 150)에는 노드 하나에 파드 셋(빈자리 하나)이고 무너진 곳이 없다', () => {
    const before = between(0, JUMP)
    expect(before.every(({ result }) => result.firstDown === null && downIds(result).length === 0)).toBe(true)
    expect(before.every(({ result }) => clusterOf(result).nodes.length === 1)).toBe(true)
    expect(rowAt(59)).toEqual([3, 0, 0, 1, 0])
    expect(at(59).api).toMatchObject({ status: 'ok' })
    expect(at(59).api.incoming).toBeCloseTo(150, 5)
    expect(at(59).api.utilization ?? 0).toBeCloseTo(0.5, 2)
  })

  it('AC-30 뛴 뒤(초당 600) 첫 확인에 두 배까지(3 → 7), 다음 확인에 원하는 수 9 까지 만들고, 빈자리 하나 밖의 파드는 노드를 기다린다', () => {
    expect(at(JUMP).result.firstDown).toBe('api')
    expect(rowAt(75)).toEqual([3, 1, 3, 1, 1])
    expect(rowAt(90)).toEqual([3, 1, 5, 1, 2])
    expect(rowAt(105)).toEqual([4, 0, 5, 1, 2])
    expect(rowAt(134)).toEqual([4, 0, 5, 1, 2]) // 이미 만든 것으로 세어 더 만들지 않는다
    expect(rowAt(135)).toEqual([4, 4, 1, 2, 1]) // 노드 2 가 떠 기다리던 넷이 한꺼번에 놓인다
    expect(Math.max(...moments.map(({ api }) => api.unplaced ?? 0))).toBe(5)
  })

  it('AC-30 못 따라간 동안은 1:00 부터 2:45 까지 105초이고, 꼭대기가 끝나기 75초 전에 처리 한도가 들어오는 양을 넘는다', () => {
    expect(moments.filter(isBehind)).toEqual(between(JUMP, CAUGHT_UP))
    expect(CAUGHT_UP).toBe(DROP - 75)
    expect(rowAt(CAUGHT_UP)).toEqual([8, 1, 0, 3, 0])
    // 파드 넷이 한꺼번에 들어와 처리 한도가 계단으로 뛴다
    expect(at(CAUGHT_UP - 1).api.capacity ?? 0).toBeCloseTo(400, 5)
    expect(at(CAUGHT_UP).api.capacity ?? 0).toBeCloseTo(800, 5)
  })

  it('AC-30 밀린 대기열을 비운 2:51 부터는 무너진 곳이 없고, 파드 아홉이 다 도는 3:00 부터는 괜찮음이다', () => {
    expect(at(DRAINED - 1).result.firstDown).toBe('api')
    expect(between(DRAINED, AFTER_END).every(({ result }) => result.firstDown === null)).toBe(true)
    // 여덟이면 75% 로 아슬아슬, 아홉이면 67% 다. 기준 70% 의 ±10% 안이라 더 만들지 않는다
    expect(between(DRAINED, 180).every(({ api }) => api.status === 'warn')).toBe(true)
    expect(between(180, AFTER_END).every(({ api }) => api.status === 'ok')).toBe(true)
    expect(at(239).api.utilization ?? 0).toBeCloseTo(600 / 900, 2)
  })

  it('AC-30 내린 뒤 300초(줄이기 전 기다림) 동안 파드가 그대로이고, 지나면 한 번에 셋까지 줄고, 끝나는 시간 5초 뒤 비고 그 다음 걸음에 빈 노드가 사라져 하나만 남는다', () => {
    expect(between(180, DROP + 300).every((moment) => rowOf(moment).join() === '9,0,0,3,0')).toBe(true)
    expect(rowAt(END)).toEqual([9, 0, 0, 3, 0])
    expect(rowAt(DROP + 300)).toEqual([3, 0, 0, 3, 0])
    expect(rowAt(AFTER_END)).toEqual([3, 0, 0, 1, 0])
  })

  it('파드와 노드의 수는 스펙의 표에 적힌 때에만 바뀐다', () => {
    const changed = moments.flatMap((moment, index) =>
      index > 0 && rowOf(moment).join() !== rowOf(moments[index - 1]).join() ? [[moment.time, ...rowOf(moment)]] : [],
    )
    expect(changed).toEqual([
      [75, 3, 1, 3, 1, 1],
      [90, 3, 1, 5, 1, 2],
      [105, 4, 0, 5, 1, 2],
      [135, 4, 4, 1, 2, 1],
      [150, 4, 5, 0, 3, 0],
      [165, 8, 1, 0, 3, 0],
      [180, 9, 0, 0, 3, 0],
      [540, 3, 0, 0, 3, 0],
      [545.05, 3, 0, 0, 1, 0], // Terminating 5초 뒤에 비고, 빈 노드를 지우기까지가 0 이라 바로 다음 걸음
    ])
  })

  it('AC-33 노드 방식만 Cluster Autoscaler 로 바꾸면 꼭대기가 끝날 때까지 따라잡지 못해, 못 따라간 동안이 105초가 아니라 180초다', () => {
    const changed = withNodes(exampleById('autoscaleApi').architecture, { method: 'clusterAutoscaler', ...NODE_METHOD_DEFAULTS.clusterAutoscaler.values })
    const behind = untilEnd(changed).map((result) => elementOf(result, 'api')).flatMap(({ incoming, capacity }, index) => (incoming > (capacity ?? Infinity) ? [(index + 1) / ONE_SECOND] : []))

    expect(behind).toEqual(between(JUMP, DROP).map(({ time }) => time))
  })

  it('확인 주기 15초를 나누어떨어지게 하는 부르기까지(1·3·5·15초)는 바꿔도 결과가 같고, 10초는 다르다', () => {
    const { architecture } = exampleById('autoscaleApi')
    const rowsWith = (callInterval: number) => untilEnd(withNodes(architecture, { callInterval })).map((result) => podRowOf(result, 'api').join())
    const asIs = rowsWith(1)

    for (const callInterval of [3, 5, 15]) expect(rowsWith(callInterval), `${callInterval}초`).toEqual(asIs)
    expect(rowsWith(10)).not.toEqual(asIs)
  })

  it('응답 시간은 가장 클 때 3초(타임아웃)다', () => {
    expect(Math.max(...moments.map(responseTimeOf))).toBeCloseTo(3, 2)
  })

  // 처리 한도가 400 → 800 으로 뛰어 밀린 것까지 초당 800 이 DB 로 가는 2:45~2:51 이 가장 바쁘다. RDS 보통(800)이면 여기서 무너진다
  it('AC-30 DB 는 끝까지 무너지지 않는다(밀린 것을 받는 2:45~2:51 에도 50%, 꼭대기에서 37.5%)', () => {
    expect(moments.every(({ db }) => db.status === 'ok')).toBe(true)
    expect(at(CAUGHT_UP).db.utilization ?? 0).toBeCloseTo(0.5, 2)
    expect(Math.max(...moments.map(({ db }) => db.utilization ?? 0))).toBeCloseTo(0.5, 2)
    expect(at(239).db.utilization ?? 0).toBeCloseTo(0.375, 2)
  })
})

describe('SPEC-008 확장 방식 설정 — 예시 다섯째 "쉬다가 깨어나는 워커"', () => {
  const ARRIVE = 60 // "몰아서"가 뛰는 시각(5분의 20%)
  const STOP = 180 // 0 으로 끊기는 시각(60%)
  const END = 300
  const WAKE = 90 // 0개에서 깨우는 확인(30초마다)
  const FIRST_POD = 120 // 깨어난 파드가 도는 시각
  const DRAINED = 208.1 // 큐가 다 빈 시각
  const ASLEEP = 495 // 줄이기 전 기다림이 지나 다시 0개가 되는 확인
  const AFTER_END = 510

  type Moment = {
    readonly time: number
    readonly api: ElementResult
    readonly worker: ElementResult
    readonly db: ElementResult
    readonly queue: ElementResult
    readonly store: QueueResult
    readonly result: SimResult
  }
  let moments: Moment[]

  beforeAll(() => {
    const architecture = exampleById('idleWorker').architecture
    let state = createState(architecture)
    moments = Array.from({ length: AFTER_END * ONE_SECOND }, (_, index) => {
      state = step(architecture, state)
      const result = readResult(state)
      const store = result.queues.get('queue')
      if (store === undefined) throw new Error('큐의 결과가 없다')
      const [api, worker, db, queue] = ['api', 'worker', 'db', 'queue'].map((id) => elementOf(result, id))
      return { time: (index + 1) / ONE_SECOND, api, worker, db, queue, store, result }
    })
  })

  const between = (from: number, to: number) => moments.filter(({ time }) => time >= from && time < to)

  function at(time: number): Moment {
    const found = moments.find((moment) => moment.time === time)
    if (found === undefined) throw new Error(`${time}초의 값이 없다`)
    return found
  }

  const API_NODES = 2 // API 서버의 파드 여덟이 채운 노드. 두 EKS 가 한 클러스터에 있어(SPEC-010) 워커의 노드는 나머지다

  // 스펙의 표와 같은 차례이고, 뜬 노드는 API 서버의 것을 뺀 수다
  function rowOf(result: SimResult): number[] {
    const [count, starting, unplaced, up, startingNodes] = podRowOf(result, 'worker')
    return [count, starting, unplaced, up - API_NODES, startingNodes]
  }

  it('AC-31 처음 1분은 아무것도 오지 않아 워커가 파드 0개로 괜찮음이고, 무너진 곳도 쌓인 것도 없다', () => {
    const before = between(0, ARRIVE)
    expect(before.every(({ worker, result }) => rowOf(result).join() === '0,0,0,1,0' && worker.status === 'ok')).toBe(true)
    expect(before.every(({ result, store }) => result.firstDown === null && store.stored === 0)).toBe(true)
  })

  it('AC-31 1:00 에 초당 300 이 몰려와 큐에 쌓이고, 파드가 도는 2:00 까지 하나도 꺼내지 못한다. 먼저 무너진 곳은 워커, 큐는 따라 무너짐이다', () => {
    const waking = between(ARRIVE, FIRST_POD)
    expect(waking.every(({ store }) => store.outgoing === 0 && store.waitTime === null)).toBe(true)
    expect(waking.every(({ result, worker }) => result.firstDown === 'worker' && worker.canGrow)).toBe(true)
    expect(waking.every(({ queue }) => queue.downRole?.role === 'follow')).toBe(true)
    expect(at(WAKE).store.stored).toBeCloseTo(9_015, 0)
  })

  it('AC-31 큐는 2:15 에 약 2만 1천 건까지 쌓였다가 줄기 시작하고, 요청이 끊긴 뒤 3:28 에 다 비워진다. 시험이 끝날 때까지 비어 있다', () => {
    expect(Math.max(...moments.map(({ store }) => store.stored))).toBeCloseTo(21_000, 0)
    expect(at(135).store.growth).toBeLessThan(0)
    expect(at(STOP).store.stored).toBeCloseTo(16_480, 0)
    expect(at(208.05).store.stored).toBeGreaterThan(0)
    expect(between(DRAINED, AFTER_END).every(({ store }) => store.stored === 0)).toBe(true)
    expect(DRAINED).toBeLessThan(END)
  })

  it('AC-31 2:15 부터는 무너진 곳이 없다(대기 시간이 기다려도 되는 시간 60초 안이다)', () => {
    expect(at(134.95).result.firstDown).toBe('worker')
    expect(between(135, AFTER_END).every(({ result }) => result.firstDown === null)).toBe(true)
    expect(at(135).store.waitTime ?? Infinity).toBeCloseTo(52.5, 1)
  })

  it('AC-31 파드와 노드의 수는 스펙의 표에 적힌 때에만 바뀐다. 이어 가면 8:15 에 다시 0개가 된다', () => {
    const changed = moments.flatMap(({ time, result }, index) =>
      index > 0 && rowOf(result).join() !== rowOf(moments[index - 1].result).join() ? [[time, ...rowOf(result)]] : [],
    )
    expect(changed).toEqual([
      [WAKE, 0, 1, 0, 1, 0],
      [105, 0, 4, 1, 1, 1], // 1 → 5. 넷은 노드 1 에 놓이고 하나는 노드 2 를 부른다
      [FIRST_POD, 1, 3, 4, 1, 1], // 5 → 8(파드 최대)
      [135, 4, 0, 4, 1, 1],
      [165, 4, 4, 0, 2, 0],
      [195, 8, 0, 0, 2, 0],
      [ASLEEP, 0, 0, 0, 2, 0],
      [ASLEEP + 5.05, 0, 0, 0, 1, 0], // Terminating 5초 뒤에 비고, 빈 노드를 지우기까지가 0 이라 바로 다음 걸음. 노드 최소 하나는 남는다
    ])
    expect(at(ASLEEP).worker.status).toBe('ok')
  })

  it('AC-31 API 서버와 DB 는 끝까지 괜찮음이다(가장 바쁠 때 28%, 50%)', () => {
    expect(moments.every(({ api, db }) => api.status === 'ok' && db.status === 'ok')).toBe(true)
    expect(Math.max(...moments.map(({ api }) => api.utilization ?? 0))).toBeCloseTo(0.28, 2)
    expect(Math.max(...moments.map(({ db }) => db.utilization ?? 0))).toBeCloseTo(0.5, 2)
  })
})

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — 예시 여섯째 "노드를 나눠 쓰는 API 와 워커"', () => {
  const JUMP = 60 // "갑자기"가 뛰는 시각(5분의 20%)
  const PENDING = 75 // 뛴 뒤 첫 확인. api 의 파드 넷이 Pending 이 되고 노드를 부른다
  const NODE_UP = 135 // 노드가 떠 넷이 모두 놓이는 시각
  const CAUGHT_UP = 165 // 넷이 Running 이 되어 처리 한도가 들어오는 양을 넘는 시각
  const DRAINED = 167.65 // 밀린 것까지 비운 시각
  const END = 300

  type Moment = { readonly time: number; readonly api: ElementResult; readonly worker: ElementResult; readonly result: SimResult }
  let moments: Moment[]

  beforeAll(() => {
    const { architecture } = exampleById('sharedNodes')
    let state = createState(architecture)
    moments = Array.from({ length: END * ONE_SECOND }, (_, index) => {
      state = step(architecture, state)
      const result = readResult(state)
      return { time: (index + 1) / ONE_SECOND, api: elementOf(result, 'api'), worker: elementOf(result, 'worker'), result }
    })
  })

  const between = (from: number, to: number) => moments.filter(({ time }) => time >= from && time < to)

  function at(time: number): Moment {
    const found = moments.find((moment) => moment.time === time)
    if (found === undefined) throw new Error(`${time}초의 값이 없다`)
    return found
  }

  // 노드마다 놓인 파드의 Deployment
  const placedAt = (time: number) => clusterOf(at(time).result).nodes.map(({ pods }) => pods.map(({ deployment }) => deployment))

  it('AC-40 뛰기 전에는 api 둘과 worker 여섯이 노드 둘을 나눠 꽉 채우고, 무너진 곳이 없다', () => {
    expect(placedAt(59)).toEqual([
      ['api', 'api', 'worker', 'worker'],
      ['worker', 'worker', 'worker', 'worker'],
    ])
    expect(between(0, JUMP).every(({ result }) => result.firstDown === null)).toBe(true)
    expect(at(59).api.utilization ?? 0).toBeCloseTo(0.47, 2)
  })

  it('AC-40 api 의 파드 넷이 1:15 에 Pending 이 되어 기다리다, 노드가 뜬 2:15 에 모두 그 노드에 놓이고 2:45 에 Running 이 된다', () => {
    const rowOf = ({ result }: Moment) => podRowOf(result, 'api')
    const changed = moments.flatMap((moment, index) =>
      index > 0 && rowOf(moment).join() !== rowOf(moments[index - 1]).join() ? [[moment.time, ...rowOf(moment)]] : [],
    )
    expect(rowOf(moments[0])).toEqual([2, 0, 0, 2, 0])
    expect(changed).toEqual([
      [PENDING, 2, 0, 4, 2, 1],
      [NODE_UP, 2, 4, 0, 3, 0],
      [CAUGHT_UP, 6, 0, 0, 3, 0],
    ])
    expect(placedAt(NODE_UP)[2]).toEqual(['api', 'api', 'api', 'api'])
    // 장면이 시험의 앞쪽 절반 안에 있다
    expect(NODE_UP).toBeLessThan(END / 2)
  })

  it('AC-40 api 가 못 따라간 동안은 1:00 부터 2:45 까지 105초이고 그동안 "늘리는 중"이다. 먼저 무너진 곳은 api 다', () => {
    expect(moments.filter(({ api }) => api.incoming > (api.capacity ?? Infinity))).toEqual(between(JUMP, CAUGHT_UP))
    expect(between(JUMP, CAUGHT_UP).every(({ api }) => api.status === 'down' && api.canGrow)).toBe(true)
    expect(between(JUMP, DRAINED).every(({ result }) => result.firstDown === 'api')).toBe(true)
    expect(between(DRAINED, END).every(({ result }) => result.firstDown === null)).toBe(true)
    expect(at(239).api.utilization ?? 0).toBeCloseTo(0.625, 3)
  })

  it('AC-40 worker 는 파드 여섯이 끝까지 Running 이고 무너지지 않으며, 큐에 쌓이는 것이 없다', () => {
    expect(moments.every(({ worker }) => worker.count === 6 && worker.unplaced === 0 && worker.status !== 'down')).toBe(true)
    expect(moments.every(({ result }) => (result.queues.get('queue')?.stored ?? Infinity) < 1)).toBe(true)
  })
})

describe('SPEC-012 노드의 크기 — 예시 일곱째 "메모리가 먼저 차는 워커"', () => {
  const JUMP = 60 // "갑자기"가 뛰는 시각(5분의 20%)
  const END = 300

  type Moment = { readonly time: number; readonly worker: ElementResult; readonly intake: ElementResult; readonly stored: number; readonly result: SimResult }

  // 인스턴스 종류만 바꿔 시험의 끝까지
  function untilEnd(instanceType: InstanceType): Moment[] {
    const architecture = withNodes(exampleById('memoryWorker').architecture, { instanceType })
    let state = createState(architecture)
    return Array.from({ length: END * ONE_SECOND }, (_, index) => {
      state = step(architecture, state)
      const result = readResult(state)
      const stored = result.queues.get('queue')?.stored
      if (stored === undefined) throw new Error('큐의 결과가 없다')
      return { time: (index + 1) / ONE_SECOND, worker: elementOf(result, 'worker'), intake: elementOf(result, 'intake'), stored, result }
    })
  }

  let asIs: Moment[] // m7g.large
  let roomy: Moment[] // r7g.large

  beforeAll(() => {
    asIs = untilEnd('m7g.large')
    roomy = untilEnd('r7g.large')
  })

  // 파드와 노드의 수가 바뀐 때마다. 첫 줄은 처음 상태
  function rowsOf(moments: readonly Moment[]): number[][] {
    const rowOf = ({ result }: Moment) => podRowOf(result, 'worker')
    return moments.flatMap((moment, index) => (index === 0 || rowOf(moment).join() !== rowOf(moments[index - 1]).join() ? [[index === 0 ? 0 : moment.time, ...rowOf(moment)]] : []))
  }

  // 노드에 놓인 파드의 요청량 합 ÷ 줄 수 있는 양
  function filledOf({ result }: Moment): { cpu: number; memory: number } {
    const { instanceType, nodes } = clusterOf(result)
    const { allocatable } = INSTANCES[instanceType]
    const sum = (key: 'cpu' | 'memory') => nodes.reduce((total, { used }) => total + used[key], 0) / (allocatable[key] * nodes.length)
    return { cpu: sum('cpu'), memory: sum('memory') }
  }

  const downTimes = (moments: readonly Moment[]) => moments.filter(({ result }) => result.firstDown !== null)

  it('AC-28 워커의 파드는 m7g.large 하나에 둘, r7g.large 하나에 다섯이고 둘 다 메모리가 먼저 찬다', () => {
    const worker = exampleById('memoryWorker').architecture.elements.find(({ id }) => id === 'worker')
    if (worker?.kind !== 'compute') throw new Error('워커가 없다')
    expect(fitOf(emptyRoomOf('m7g.large'), worker.settings.requests)).toEqual({ count: 2, limitedBy: 'memory' })
    expect(fitOf(emptyRoomOf('r7g.large'), worker.settings.requests)).toEqual({ count: 5, limitedBy: 'memory' })
  })

  it('AC-28 m7g.large 에서는 파드 넷이 노드 2, 늘어난 파드 열이 노드 5 에 놓인다', () => {
    expect(rowsOf(asIs)).toEqual([
      [0, 4, 0, 0, 2, 0],
      [75, 4, 0, 4, 2, 2], // 4 → 8. 빈자리가 없어 넷이 모두 노드를 기다린다
      [90, 4, 0, 6, 2, 3], // 8 → 10(파드 최대)
      [135, 4, 4, 2, 4, 1],
      [150, 4, 6, 0, 5, 0],
      [165, 8, 2, 0, 5, 0],
      [180, 10, 0, 0, 5, 0],
    ])
  })

  it('AC-28 인스턴스 종류를 r7g.large 로 바꾸면 같은 파드 넷이 노드 1, 열이 노드 2 에 놓인다', () => {
    expect(rowsOf(roomy)).toEqual([
      [0, 4, 0, 0, 1, 0],
      [75, 4, 1, 3, 1, 1], // 하나는 노드 1 의 남은 자리에 놓인다
      [90, 4, 1, 5, 1, 1], // 둘 더 만들어도 뜨는 중인 노드에 다 들어가 더 부르지 않는다
      [105, 5, 0, 5, 1, 1],
      [135, 5, 5, 0, 2, 0],
      [165, 10, 0, 0, 2, 0],
    ])
  })

  it('AC-28 파드 열이 다 돌 때 m7g.large 는 CPU 가 26% 만 차고 메모리는 82% 다. r7g.large 는 65% 와 98% 다', () => {
    const [before, after] = [asIs, roomy].map((moments) => filledOf(moments[moments.length - 1]))
    expect(before.cpu).toBeCloseTo(0.26, 2)
    expect(before.memory).toBeCloseTo(0.82, 2)
    expect(after.cpu).toBeCloseTo(0.65, 2)
    expect(after.memory).toBeCloseTo(0.98, 2)
  })

  it('AC-28 먼저 무너지는 곳은 워커다: m7g.large 는 128.55초부터 노드를 기다린 파드가 도는 2:45 까지, r7g.large 는 161.95초부터 2:45 까지다', () => {
    for (const [moments, from] of [[asIs, 128.55], [roomy, 161.95]] as const) {
      const down = downTimes(moments)
      expect(down).toEqual(moments.filter(({ time }) => time >= from && time < 165))
      expect(down.every(({ result, worker }) => result.firstDown === 'worker' && worker.canGrow)).toBe(true)
      expect(down.every(({ result }) => elementOf(result, 'queue').downRole?.role === 'follow')).toBe(true)
    }
  })

  it('AC-28 큐에 쌓인 것은 시험 안에 다 비워진다(m7g.large 는 4:26 무렵, r7g.large 는 4:15 무렵). 접수(Lambda)는 끝까지 괜찮음이다', () => {
    for (const [moments, most, emptied] of [[asIs, 49_000, 265.8], [roomy, 41_000, 254.75]] as const) {
      expect(Math.max(...moments.map(({ stored }) => stored))).toBeCloseTo(most, 0)
      expect(moments.filter(({ time, stored }) => time >= JUMP && stored < 1)[0].time).toBe(emptied)
      expect(moments.every(({ intake }) => intake.status === 'ok')).toBe(true)
    }
  })
})

describe('SPEC-019 리전에 나누기 — 예시 여덟째 "두 리전에 나눈 서비스"', () => {
  const END = 300

  type Outcome = { readonly down: ReadonlySet<string>; readonly firstDown: string | null; readonly end: SimResult }

  // 정책만 바꿔 시험의 끝까지. 도는 동안 무너진 적이 있는 요소를 모은다
  function untilEnd(policy: RoutingPolicy): Outcome {
    const { architecture } = exampleById('twoRegions')
    const routed: Architecture = {
      ...architecture,
      elements: architecture.elements.map((element) => (element.kind === 'dns' ? { ...element, settings: { ...element.settings, policy } } : element)),
    }
    const down = new Set<string>()
    let state = createState(routed)
    for (let count = 0; count < END * ONE_SECOND; count += 1) {
      state = step(routed, state)
      for (const id of downIds(readResult(state))) down.add(id)
    }
    const end = readResult(state)
    return { down, firstDown: end.firstDown, end }
  }

  let outcomes: Record<RoutingPolicy, Outcome>
  beforeAll(() => {
    outcomes = { latency: untilEnd('latency'), weighted: untilEnd('weighted'), failover: untilEnd('failover') }
  })

  // 스펙의 표와 같은 차례: [서울의 API 서버, 서울의 DB, 버지니아의 API 서버, 버지니아의 DB]. 사용률의 퍼센트
  const usageOf = ({ end }: Outcome) => ['seoul-api', 'seoul-db', 'virginia-api', 'virginia-db'].map((id) => Math.round((elementOf(end, id).utilization ?? 0) * 1000) / 10)
  const responseOf = ({ end }: Outcome) => ['korea', 'us'].map((id) => Math.round((end.sources.get(id)?.responseTime ?? NaN) * 1000))

  it('AC-14 그대로 돌리면 끝까지 무너지는 곳이 없고 두 사용자 모두 80ms 에 답을 받는다', () => {
    expect([...outcomes.latency.down]).toEqual([])
    expect(outcomes.latency.firstDown).toBeNull()
    expect(usageOf(outcomes.latency)).toEqual([37.5, 75, 25, 50])
    expect(responseOf(outcomes.latency)).toEqual([80, 80])
  })

  it('AC-14 가중치(같은 값)로 바꾸면 무너지는 곳은 없는데 두 사용자의 응답 시간이 169ms 로 길어진다', () => {
    expect([...outcomes.weighted.down]).toEqual([])
    expect(usageOf(outcomes.weighted)).toEqual([31.3, 62.5, 31.3, 62.5])
    expect(responseOf(outcomes.weighted)).toEqual([169, 169])
  })

  it('AC-14 장애 조치로 바꾸면 주 리전(서울)이 넘친다: DB 가 먼저 무너지고 버지니아는 받지 않는다', () => {
    expect(outcomes.failover.firstDown).toBe('seoul-db')
    expect([...outcomes.failover.down].sort()).toEqual(['seoul-api', 'seoul-db'])
    expect(elementOf(outcomes.failover.end, 'virginia-alb').incoming).toBe(0)
  })
})

describe('SPEC-020 리전 장애 — 예시 아홉째 "리전 하나가 죽는 서비스"', () => {
  const END = 300
  const [SEOUL, VIRGINIA] = exampleById('regionOutage').architecture.regions.map(({ id }) => id)

  // 간격만 바꿔 시험의 끝까지, 걸음마다의 결과. resultAt(초)
  function resultsWith(interval: HealthCheck['interval']): readonly SimResult[] {
    const { architecture } = exampleById('regionOutage')
    const checked: Architecture = {
      ...architecture,
      elements: architecture.elements.map((element) => (element.kind === 'dns' ? { ...element, settings: { ...element.settings, healthCheck: { ...element.settings.healthCheck, interval } } } : element)),
    }
    let state = createState(checked)
    const results = [readResult(state)]
    for (let count = 0; count < END * ONE_SECOND; count += 1) {
      state = step(checked, state)
      results.push(readResult(state))
    }
    return results
  }

  let runs: Record<HealthCheck['interval'], readonly SimResult[]>
  beforeAll(() => {
    runs = { 30: resultsWith(30), 10: resultsWith(10) }
  })

  const errorsAt = (result: SimResult) => ['korea', 'us'].map((id) => Math.round((result.sources.get(id)?.errorRate ?? NaN) * 100))
  const responsesAt = (result: SimResult) => ['korea', 'us'].map((id) => Math.round((result.sources.get(id)?.responseTime ?? NaN) * 1000))
  const healthAt = (result: SimResult) => result.health.get('dns')?.get(SEOUL)?.kind
  const amountTo = (result: SimResult, region: string) => result.routes.filter((route) => route.region === region).reduce((sum, { flow }) => sum + flow, 0)
  const usageAt = (result: SimResult, id: string) => Math.round((elementOf(result, id).utilization ?? 0) * 1000) / 10
  // 무너져 있던 시간(초). 이어져 있지 않으면 실패한다
  function downSpan(results: readonly SimResult[], id: string): readonly [number, number] | null {
    const steps = results.flatMap((result, index) => (downIds(result).includes(id) ? [index] : []))
    if (steps.length === 0) return null
    const [first, last] = [steps[0], steps[steps.length - 1]]
    expect(last - first + 1).toBe(steps.length)
    return [first / ONE_SECOND, (last + 1) / ONE_SECOND]
  }

  // [간격, 판정, 다 넘어감, 버지니아의 API 서버가 무너져 있던 시간]
  it.each([
    [30, 150, 210, [190, 229.95]],
    [10, 90, 150, [130, 169.95]],
  ] as const)('AC-17 간격 %d초: 1:00 부터 한국 사용자가 모두 실패하고 %d초에 판정되어 %d초에 다 넘어간다. 버지니아는 잠시 넘쳤다가 버틴다', (interval, judged, moved, overloaded) => {
    const results = runs[interval]
    const at = (seconds: number) => results[Math.round(seconds * ONE_SECOND)]
    const before = 1 / ONE_SECOND

    expect(errorsAt(at(60 - before))).toEqual([0, 0])
    expect(errorsAt(at(60))).toEqual([100, 0])
    expect(errorsAt(at(judged - before))).toEqual([100, 0])
    expect([healthAt(at(judged - before)), healthAt(at(judged))]).toEqual(['checking', 'unhealthy'])
    expect(errorsAt(at(judged + 30))).toEqual([50, 0])
    expect(amountTo(at(moved - before), SEOUL)).toBeGreaterThan(0)
    expect([amountTo(at(moved), SEOUL), amountTo(at(moved), VIRGINIA)]).toEqual([0, 500])
    // 다 넘어간 때부터 실패는 없다. 느릴 뿐이다
    for (const result of results.slice(Math.round(moved * ONE_SECOND))) expect(errorsAt(result)).toEqual([0, 0])

    expect(downSpan(results, 'virginia-api')).toEqual(overloaded)
    expect(new Set(results.flatMap(downIds))).toEqual(new Set(['virginia-api']))
  })

  // 스펙의 표와 같은 차례: [한국 사용자의 오류율(%), 버지니아의 파드, 응답 시간(한국, 미국 동부 — ms)]. 다 실패하는 동안의 응답 시간은 뜻이 없어 뺀다
  it.each([
    [59, 59, [0, 4, 80, 80]],
    [190, 130, [33, 4, 171, 80]],
    [210, 150, [0, 5, 2738, 2561]],
    [230, 170, [0, 7, 268, 91]],
    [300, 300, [0, 8, 257, 80]],
  ] as const)('AC-17 간격 30초의 %d초와 간격 10초의 %d초가 스펙의 표와 같다', (slow, fast, row) => {
    const rowOf = (result: SimResult) => [errorsAt(result)[0], elementOf(result, 'virginia-api').count, ...responsesAt(result)]
    expect(rowOf(runs[30][slow * ONE_SECOND])).toEqual(row)
    expect(rowOf(runs[10][fast * ONE_SECOND])).toEqual(row)
  })

  it('AC-17 끝에는 버지니아가 파드 여덟로 버티고, 한국 사용자의 응답 시간은 177ms 만큼 길어진 채다', () => {
    const [before, end] = [runs[30][59 * ONE_SECOND], runs[30][END * ONE_SECOND]]
    expect([usageAt(before, 'virginia-api'), usageAt(before, 'virginia-db')]).toEqual([50, 25])
    expect(responsesAt(before)).toEqual([80, 80])
    expect([usageAt(end, 'virginia-api'), usageAt(end, 'virginia-db')]).toEqual([62.5, 62.5])
    expect(responsesAt(end)).toEqual([257, 80])
    expect(end.clusters.get(VIRGINIA)?.nodes).toHaveLength(2)
    expect(end.firstDown).toBeNull()
  })

  // 파드가 한꺼번에 들어와 밀린 것이 DB 로 쏟아지는 때가 가장 높다
  it('AC-17 버지니아의 DB 는 88% 까지 찬다', () => {
    expect(Math.max(...runs[30].map((result) => usageAt(result, 'virginia-db')))).toBe(87.5)
  })
})

describe('SPEC-024 롤링 배포 — 예시 열째 "배포하는 동안의 서비스"', () => {
  const END = 300

  // maxUnavailable 만 바꿔 시험의 끝까지, 걸음마다의 결과. 첨자는 걸음의 수
  function resultsWith(maxUnavailable: number): readonly SimResult[] {
    const { architecture } = exampleById('rollingUpdate')
    const changed: Architecture = {
      ...architecture,
      elements: architecture.elements.map((element) =>
        element.kind === 'compute' && element.settings.rollout !== null ? { ...element, settings: { ...element.settings, rollout: { ...element.settings.rollout, maxUnavailable } } } : element,
      ),
    }
    let state = createState(changed)
    const results = [readResult(state)]
    for (let count = 0; count < END * ONE_SECOND; count += 1) {
      state = step(changed, state)
      results.push(readResult(state))
    }
    return results
  }

  let runs: Record<25 | 0, readonly SimResult[]>
  beforeAll(() => {
    runs = { 25: resultsWith(25), 0: resultsWith(0) }
  })

  const apiOf = (result: SimResult) => elementOf(result, 'api')
  const usageOf = (result: SimResult, id: string) => Math.round((elementOf(result, id).utilization ?? 0) * 100)
  const readyLeast = (results: readonly SimResult[]) => Math.min(...results.map((result) => apiOf(result).count ?? 0))
  const failedIn = (results: readonly SimResult[]) => results.reduce((sum, result) => sum + (apiOf(result).rejected + apiOf(result).timedOut) / ONE_SECOND, 0)
  const pendingIn = (results: readonly SimResult[]) => Math.max(...results.map((result) => apiOf(result).unplaced ?? 0))
  const secondsWhere = (results: readonly SimResult[], when: (result: SimResult) => boolean) => results.flatMap((result, index) => (when(result) ? [index / ONE_SECOND] : []))

  it('AC-21 평소에는 버틴다: 파드 여덟로 API 서버 81% · DB 41%, 응답 시간 80ms 이고 실패가 없다', () => {
    const before = runs[25][59 * ONE_SECOND]
    expect([apiOf(before).count, usageOf(before, 'api'), usageOf(before, 'db')]).toEqual([8, 81, 41])
    expect(Math.round((before.sources.get('user')?.responseTime ?? 0) * 1000)).toBe(80)
    expect(secondsWhere(runs[25], (result) => downIds(result).length > 0)[0]).toBeGreaterThan(60)
    expect(failedIn(runs[25].slice(0, 60 * ONE_SECOND))).toBe(0)
  })

  it('AC-21 그대로 돌리면 1:00 에 배포가 시작해 Ready 가 6 까지 내려가고 2:05 에 끝난다. API 서버만 1:00 부터 2:17 까지 넘친다', () => {
    const results = runs[25]
    expect(apiOf(results[60 * ONE_SECOND]).rollout).toMatchObject({ state: 'running', replicas: 8, startedAt: 60 })
    expect(apiOf(results[END * ONE_SECOND]).rollout).toEqual(expect.objectContaining({ state: 'finished', startedAt: 60, finishedAt: 125 }))
    expect(readyLeast(results)).toBe(6)

    const down = secondsWhere(results, (result) => apiOf(result).status === 'down')
    expect([down[0], down[down.length - 1]]).toEqual([60.05, 136.9])
    expect(down).toHaveLength(Math.round((136.9 - 60.05) * ONE_SECOND) + 1) // 한 번 이어서다
    expect(new Set(results.flatMap(downIds))).toEqual(new Set(['api']))
  })

  // 스펙의 표와 같은 차례: [Ready, API 서버의 사용률(%), 응답 시간(ms), 오류율(%)]
  it.each([
    [59, [8, 81, 80, 0]],
    [61, [6, 108, 155, 0]],
    [90, [6, 108, 2572, 0]],
    [120, [6, 108, 3000, 8]],
    [135, [8, 100, 464, 0]],
    [150, [8, 81, 80, 0]],
  ])('AC-21 그대로 돌린 %d초가 스펙의 표와 같다', (seconds, row) => {
    const result = runs[25][seconds * ONE_SECOND]
    const user = result.sources.get('user')
    expect([apiOf(result).count, usageOf(result, 'api'), Math.round((user?.responseTime ?? 0) * 1000), Math.round((user?.errorRate ?? 0) * 100)]).toEqual(row)
  })

  it('AC-21 실패한 요청은 약 1,400건이고, 밀린 것이 쏟아져도 DB 는 50% 까지다. 자리를 기다리는 파드는 5초 동안 둘이다', () => {
    expect(Math.floor(failedIn(runs[25]) / 100) * 100).toBe(1400)
    expect(Math.max(...runs[25].map((result) => usageOf(result, 'db')))).toBe(50)
    expect(pendingIn(runs[25])).toBe(2)
    expect(secondsWhere(runs[25], (result) => (apiOf(result).unplaced ?? 0) > 0).length / ONE_SECOND).toBeCloseTo(4.85)
  })

  it('AC-21 maxUnavailable 을 0% 로 바꾸면 Ready 가 8 아래로 내려가지 않아 넘치지도 실패하지도 않고, 배포는 3:00 에 끝나 더 걸린다', () => {
    const results = runs[0]
    expect(readyLeast(results)).toBe(8)
    expect(results.flatMap(downIds)).toEqual([])
    expect(failedIn(results)).toBe(0)
    expect(pendingIn(results)).toBe(0)
    expect(Math.max(...results.map((result) => usageOf(result, 'api')))).toBe(81)
    const { rollout } = apiOf(results[END * ONE_SECOND])
    expect(rollout?.state === 'finished' && Math.round((rollout.finishedAt - rollout.startedAt) * 100) / 100).toBe(120.15)
  })
})
