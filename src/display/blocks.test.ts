// @vitest-environment node
// 계산 결과 → 요소 블록의 화면 값(게이지·큰 숫자·보조 숫자·상태·배지). 화면 없이 계산을 실제로 돌려 확인한다
import { describe, expect, it } from 'vitest'
import type { Architecture, AutoscaleSettings, ComputeSettings } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { PRODUCTS } from '../sim/products'
import { createState, readResult, step, type SimResult } from '../sim/step'
import { ROOMY_CLUSTER, clusterWith,
  compute,
  connect,
  db,
  elementOf,
  HUNDRED,
  LARGE,
  loadBalancer,
  ONE_SECOND,
  queue,
  run,
  source,
} from '../sim/testing'
import type { ElementBlockProps } from '../element/ElementBlock'
import { baselineAt } from '../test/architectures'
import { blocksOf } from './blocks'

// 아키텍처를 seconds 초 돌린 뒤의 블록 값
function blocksAfter(architecture: Architecture, seconds: number): ReadonlyMap<string, ElementBlockProps> {
  return blocksOf(architecture, readResult(run(architecture, seconds * ONE_SECOND)))
}

function blockOf(blocks: ReadonlyMap<string, ElementBlockProps>, id: string): ElementBlockProps {
  const block = blocks.get(id)
  if (!block) throw new Error(`블록 ${id} 가 없다`)
  return block
}

// 게이지가 찬 정도(사용률). 발생원은 게이지가 없어 undefined
function usageOf(block: ElementBlockProps): number | null | undefined {
  return block.kind === 'source' ? undefined : block.usage
}

// 게이지의 칸 수. 막대면 undefined
function cellsOf(block: ElementBlockProps): number | undefined {
  return block.kind === 'source' ? undefined : block.cells
}

// 상태와 배지만 [id, 블록 상태, 배지]로
function badges(blocks: ReadonlyMap<string, ElementBlockProps>): Array<[string, string, string | undefined]> {
  return [...blocks].map(([id, block]) =>
    block.kind === 'source' ? [id, 'ok', undefined] : [id, block.state, block.badge],
  )
}

describe('SPEC-002 흐름 보기 — 계산 결과를 요소 블록 값으로', () => {
  describe('요소 블록에 보이는 값', () => {
    const blocks = blocksAfter(baselineAt(500), 10)

    it('AC-5 블록마다 요소의 종류와 이름이 들어간다', () => {
      expect([...blocks].map(([id, block]) => [id, block.kind, block.name])).toEqual(
        BASELINE_ARCHITECTURE.elements.map((element) => [element.id, element.kind, element.name]),
      )
    })

    it('AC-5 발생원은 게이지 없이 큰 숫자 = 초당 보내는 양', () => {
      expect(blockOf(blocks, 'user')).toEqual({ kind: 'source', name: '사용자', primary: '초당 500' })
    })

    it('SPEC-005 발생원의 "초당 N" 은 꼭대기(설정값)가 아니라 그 시각에 보내는 양이다', () => {
      const spike: Architecture = {
        duration: 300,
        cluster: ROOMY_CLUSTER,
        elements: [source('user', 800, 'spike'), compute('api', LARGE)],
        connections: [connect('user', 'api')],
      }
      expect(blockOf(blocksAfter(spike, 59), 'user')).toMatchObject({ primary: '초당 200' })
      expect(blockOf(blocksAfter(spike, 60), 'user')).toMatchObject({ primary: '초당 800' })
    })

    it('AC-5 로드 밸런서: 막대, 큰 숫자 = 사용률, 보조 = 초당 나가는 양', () => {
      expect(blockOf(blocks, 'alb')).toMatchObject({ primary: '10%', secondary: '초당 500' })
      expect(usageOf(blockOf(blocks, 'alb'))).toBeCloseTo(0.1)
      expect(cellsOf(blockOf(blocks, 'alb'))).toBeUndefined()
    })

    it('AC-5 컴퓨트: 큰 숫자 = 사용률, 대기열이 없으면 보조 = 응답 시간(글자 없이 시간만)', () => {
      expect(blockOf(blocks, 'api')).toMatchObject({ primary: '27%', secondary: '68ms' })
      expect(blockOf(blocks, 'worker')).toMatchObject({ primary: '67%', secondary: '2.0초' })
    })

    it('AC-5 큐: 막대 = 대기 시간 ÷ 기다려도 되는 시간, 큰 숫자 = "쌓임 N", 보조 = 대기 시간(쌓인 것이 없으면 "대기 없음")', () => {
      expect(blockOf(blocks, 'queue')).toMatchObject({ usage: 0, primary: '쌓임 0', secondary: '대기 없음' })
    })

    it('AC-5 캐시: 막대, 큰 숫자 = 사용률, 보조 = 적중률', () => {
      expect(blockOf(blocks, 'cache')).toMatchObject({ primary: '3%', secondary: '적중 70%' })
    })

    it('AC-5 DB: 막대, 큰 숫자 = 사용률, 대기열이 없으면 보조 = 초당 들어오는 양', () => {
      const db = blockOf(blocks, 'db')

      expect(db).toMatchObject({ primary: '38%', secondary: '초당 150' })
      expect(usageOf(db)).toBeCloseTo(0.375)
    })

    it('AC-5 외부 API: 막대, 큰 숫자 = 사용률, 보조 = 분당 들어오는 양', () => {
      expect(blockOf(blocks, 'ai')).toMatchObject({ primary: '33%', secondary: '분당 600' })
    })

    it('AC-5 대기열이 있으면 컴퓨트·DB 의 보조 숫자는 "쌓임 N", 사용률은 100% 를 넘어도 그대로 보인다', () => {
      const loaded = blocksAfter(baselineAt(1500), 60)

      expect(blockOf(loaded, 'api')).toMatchObject({ primary: '113%', secondary: '쌓임 4,000' })
      expect(blockOf(loaded, 'db')).toMatchObject({ primary: '100%', secondary: '쌓임 37' })
    })

    it('AC-5 큐의 막대는 대기 시간 ÷ 기다려도 되는 시간이고 보조는 대기 시간(글자 없이 시간만)이다', () => {
      const loaded = blocksAfter(baselineAt(1000), 60)

      // 쌓인 것 300, 꺼내 가는 양 초당 15 → 대기 20초, 기다려도 되는 시간 60초
      expect(blockOf(loaded, 'queue')).toMatchObject({ primary: '쌓임 300', secondary: '20초' })
      expect(usageOf(blockOf(loaded, 'queue'))).toBeCloseTo(20 / 60)
    })

    it('AC-5 큐에 쌓였는데 꺼내 가는 요소가 없으면 대기 시간은 끝이 없어 "막힘", 막대는 꽉 찬다', () => {
      const architecture: Architecture = {
        duration: 300,
        cluster: ROOMY_CLUSTER,
        elements: [source('user', 100), compute('api', LARGE), queue('queue')],
        connections: [connect('user', 'api'), connect('api', 'queue')],
      }

      expect(blockOf(blocksAfter(architecture, 1), 'queue')).toMatchObject({ usage: 1, primary: '쌓임 100', secondary: '막힘' })
    })

    it('AC-5 처리 한도가 없는 요소는 사용률 자리에 "—", 게이지는 빈 채(사용률 없음)', () => {
      // 자기 일 0, 나가는 호출 없음 → 한 건에 걸리는 시간 0 → 처리 한도 없음(SPEC-001 예외와 경계 상황)
      const architecture: Architecture = {
        duration: 300,
        cluster: ROOMY_CLUSTER,
        elements: [source('user', 100), compute('api', { count: 4, workTime: 0 })],
        connections: [connect('user', 'api')],
      }

      expect(blockOf(blocksAfter(architecture, 1), 'api')).toMatchObject({ usage: null, primary: '—', cells: 4 })
    })
  })

  describe('컴퓨트의 게이지', () => {
    function computeBlock(count: number): ElementBlockProps {
      const architecture: Architecture = {
        duration: 300,
        cluster: ROOMY_CLUSTER,
        elements: [source('user', 10), compute('api', { ...HUNDRED, count })],
        connections: [connect('user', 'api')],
      }
      return blockOf(blocksAfter(architecture, 1), 'api')
    }

    it('AC-6 개수가 24 이하면 개수만큼의 칸으로 그린다', () => {
      expect(computeBlock(1)).toMatchObject({ cells: 1 })
      expect(computeBlock(24)).toMatchObject({ cells: 24 })
    })

    it('AC-6 개수가 24 를 넘으면 막대로 그린다', () => {
      expect(cellsOf(computeBlock(25))).toBeUndefined()
      expect(cellsOf(blockOf(blocksAfter(baselineAt(500), 1), 'worker'))).toBeUndefined()
    })

    it('AC-6 개수가 0 이면 칸이 없어 빈 막대로 그린다', () => {
      expect(cellsOf(computeBlock(0))).toBeUndefined()
    })
  })

  describe('상태와 배지', () => {
    it('AC-7 괜찮으면 평소 블록에 배지가 없다', () => {
      expect(badges(blocksAfter(baselineAt(500), 60)).filter(([, state]) => state !== 'ok')).toEqual([])
    })

    it('AC-7 아슬아슬은 "아슬아슬"', () => {
      // DB: 초당 300 ÷ 400 = 75%
      expect(blockOf(blocksAfter(baselineAt(1000), 60), 'db')).toMatchObject({ state: 'warn', badge: '아슬아슬' })
    })

    it('AC-7 큐에서 꺼내기만 하는 요소가 아슬아슬이고 큐에 쌓인 것이 남아 있으면(가득 참) "밀림"', () => {
      expect(blockOf(blocksAfter(baselineAt(1000), 60), 'worker')).toMatchObject({ state: 'warn', badge: '밀림' })
    })

    it('AC-7 큐에서 꺼내기만 하는 요소라도 큐가 비어 있으면(가득 차지 않음) "아슬아슬"', () => {
      // 꺼내는 요소의 한도 초당 100, 들어오는 양 초당 80 → 80%, 큐는 모두 꺼내져 비어 있다
      const architecture: Architecture = {
        duration: 300,
        cluster: ROOMY_CLUSTER,
        elements: [source('user', 80), compute('api', LARGE), queue('queue'), compute('worker', HUNDRED)],
        connections: [connect('user', 'api'), connect('api', 'queue'), connect('queue', 'worker')],
      }

      expect(blockOf(blocksAfter(architecture, 5), 'worker')).toMatchObject({ state: 'warn', badge: '아슬아슬' })
    })

    it('AC-7 아슬아슬인 큐는 쌓인 것이 늘고 있으면 "쌓이는 중"', () => {
      expect(blockOf(blocksAfter(baselineAt(1000), 60), 'queue')).toMatchObject({ state: 'warn', badge: '쌓이는 중' })
    })

    it('AC-7 아슬아슬인 큐는 쌓인 것이 늘지 않으면(빠지는 중) "밀려 있음"', () => {
      const piled = run(baselineAt(1000), 60 * ONE_SECOND)
      const draining = baselineAt(500)
      const blocks = blocksOf(draining, readResult(run(draining, ONE_SECOND, piled)))

      expect(blockOf(blocks, 'queue')).toMatchObject({ state: 'warn', badge: '밀려 있음' })
      expect(blockOf(blocks, 'worker')).toMatchObject({ state: 'warn', badge: '밀림' })
    })

    it('AC-7 무너짐이고 먼저 무너진 곳이면 굵은 빨강(down) "먼저 무너짐", 다른 원인은 "무너짐"', () => {
      // 두 로드 밸런서가 같은 걸음에 거절로 무너진다. 같은 걸음이면 연결 방향 순서에서 뒤의 것이 먼저 무너진 곳
      const architecture: Architecture = {
        duration: 300,
        cluster: ROOMY_CLUSTER,
        elements: [source('a', 100), source('b', 100), loadBalancer('lbA', 10), loadBalancer('lbB', 10)],
        connections: [connect('a', 'lbA'), connect('b', 'lbB')],
      }
      const blocks = blocksAfter(architecture, 1)

      expect(blockOf(blocks, 'lbB')).toMatchObject({ state: 'down', badge: '먼저 무너짐' })
      expect(blockOf(blocks, 'lbA')).toMatchObject({ state: 'down', badge: '무너짐' })
    })

    it('AC-7 따라 무너짐은 빨강 점선(follow) "따라 무너짐"', () => {
      expect(blockOf(blocksAfter(baselineAt(1500), 60), 'api')).toMatchObject({ state: 'follow', badge: '따라 무너짐' })
    })
  })

  describe('기준 예시', () => {
    it('AC-8 초당 1,500 으로 60초: DB 에 "먼저 무너짐", API 서버에 "따라 무너짐"', () => {
      expect(badges(blocksAfter(baselineAt(1500), 60))).toEqual([
        ['user', 'ok', undefined],
        ['alb', 'ok', undefined],
        ['api', 'follow', '따라 무너짐'],
        ['cache', 'ok', undefined],
        ['db', 'down', '먼저 무너짐'],
        ['queue', 'warn', '쌓이는 중'],
        ['worker', 'warn', '밀림'],
        ['ai', 'ok', undefined],
      ])
    })

    it('AC-9 초당 1,000 으로 60초: 큐에 "쌓이는 중", 작업 처리에 "밀림", 무너진 곳 없음', () => {
      expect(badges(blocksAfter(baselineAt(1000), 60))).toEqual([
        ['user', 'ok', undefined],
        ['alb', 'ok', undefined],
        ['api', 'ok', undefined],
        ['cache', 'ok', undefined],
        ['db', 'warn', '아슬아슬'],
        ['queue', 'warn', '쌓이는 중'],
        ['worker', 'warn', '밀림'],
        ['ai', 'ok', undefined],
      ])
    })

    it('AC-7 초당 1,000 으로 200초(큐 대기 시간이 60초를 넘은 뒤): 작업 처리 "먼저 무너짐", 큐 "따라 무너짐"', () => {
      const blocks = blocksAfter(baselineAt(1000), 200)

      expect(blockOf(blocks, 'worker')).toMatchObject({ state: 'down', badge: '먼저 무너짐' })
      expect(blockOf(blocks, 'queue')).toMatchObject({ state: 'follow', badge: '따라 무너짐' })
    })
  })
})

describe('SPEC-006 클러스터 펼쳐 보기 — "늘리는 중" 배지', () => {
  // 1초마다 확인해 하나씩 만들고 파드가 2초 만에 뜬다. 노드 하나에 파드 넷
  const AUTOSCALE: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 1, max: 10, targetUtilization: 0.7, interval: 1, step: 'one', startupTime: 2 }
    // 파드 하나가 초당 100 을 처리하는 EKS
  function growing(id: string, autoscale: Partial<AutoscaleSettings> = {}, settings: Partial<ComputeSettings> = {}) {
    return compute(id, { ...HUNDRED, ...settings, autoscale: { ...AUTOSCALE, ...autoscale } })
  }

  // 초당 1,000 을 곧장 받는 컴퓨트 하나
  function overloaded(api: Architecture['elements'][number]): Architecture {
    return { duration: 300, cluster: ROOMY_CLUSTER, elements: [source('user', 1000), api], connections: [connect('user', 'api')] }
  }

  function resultAfter(architecture: Architecture, seconds: number): SimResult {
    return readResult(run(architecture, seconds * ONE_SECOND))
  }

  it('AC-13 무너짐이고 원인인 EKS 에 늘어날 것이 남아 있으면 굵은 빨강(down) 그대로 "늘리는 중"이고, 먼저 무너진 곳은 그 요소다', () => {
    const architecture = overloaded(growing('api'))
    const result = resultAfter(architecture, 2)

    expect(blockOf(blocksOf(architecture, result), 'api')).toMatchObject({ state: 'down', badge: '늘리는 중' })
    expect(result.firstDown).toBe('api')
  })

  it('AC-13·AC-14 확인 주기가 파드가 뜨는 시간보다 길어 뜨는 중인 파드가 없는 때에도 "늘리는 중"이 깜빡이지 않고, 파드 최대가 다 뜨면 "먼저 무너짐"이 된다', () => {
    // 5초마다 확인하고 1초 만에 뜬다: 뜨는 중인 것은 5~6·10~11·15~16초뿐이고, 16초에 파드 최대 4 가 모두 돈다
    const architecture = overloaded(growing('api', { interval: 5, startupTime: 1, max: 4 }))
    const seen: Array<{ badge: string | undefined; starting: number | null }> = []
    let state = createState(architecture)
    for (let i = 0; i < 20 * ONE_SECOND; i += 1) {
      state = step(architecture, state)
      const result = readResult(state)
      const block = blockOf(blocksOf(architecture, result), 'api')
      seen.push({ badge: block.kind === 'source' ? undefined : block.badge, starting: elementOf(result, 'api').starting })
    }
    const full = 16 * ONE_SECOND - 1

    expect(seen.slice(0, full).filter(({ badge }) => badge !== '늘리는 중')).toEqual([])
    expect(seen.slice(0, full).some(({ starting }) => starting === 0)).toBe(true)
    expect(seen.slice(full).filter(({ badge }) => badge !== '먼저 무너짐')).toEqual([])
  })

  it('AC-14 노드 최대에 걸려 자리 없는 파드만 남으면 "먼저 무너짐"이다', () => {
    const architecture = { ...overloaded(growing('api')), cluster: clusterWith({ instanceType: 'c7g.large', max: 1 }) }
    const result = resultAfter(architecture, 6)

    expect(elementOf(result, 'api').unplaced).toBeGreaterThan(0)
    expect(blockOf(blocksOf(architecture, result), 'api')).toMatchObject({ state: 'down', badge: '먼저 무너짐' })
  })

  it('AC-14 먼저 무너진 곳이 아닌 원인은 늘어날 것이 있으면 "늘리는 중", 없으면 "무너짐"이다', () => {
    // 같은 걸음에 무너지면 연결 방향 순서에서 뒤의 것(last)이 먼저 무너진 곳이다
    const architecture: Architecture = {
      duration: 300,
      cluster: ROOMY_CLUSTER,
      elements: [source('a', 1000), source('b', 1000), source('c', 1000), growing('full', { max: 1 }), growing('api'), growing('last', { max: 1 })],
      connections: [connect('a', 'full'), connect('b', 'api'), connect('c', 'last')],
    }

    expect(badges(blocksAfter(architecture, 2)).slice(3)).toEqual([
      ['full', 'down', '무너짐'],
      ['api', 'down', '늘리는 중'],
      ['last', 'down', '먼저 무너짐'],
    ])
  })

  it('AC-15 따라 무너짐인 컴퓨트는 뜨는 중인 파드가 있어도 "따라 무너짐"이다', () => {
    const architecture: Architecture = {
      duration: 300,
      cluster: ROOMY_CLUSTER,
      elements: [source('user', 1000), growing('api'), db('db', { concurrency: 1 })],
      connections: [connect('user', 'api'), connect('api', 'db')],
    }
    const result = resultAfter(architecture, 2)

    expect(elementOf(result, 'api')).toMatchObject({ starting: 2, canGrow: true })
    expect(blockOf(blocksOf(architecture, result), 'api')).toMatchObject({ state: 'follow', badge: '따라 무너짐' })
  })

  it('AC-15 자동 확장을 끈 컴퓨트와 Lambda 에는 "늘리는 중"이 붙지 않는다', () => {
    const off = overloaded(growing('api', { enabled: false }))
    const lambda = overloaded(compute('api', HUNDRED, 'lambda'))

    expect(blockOf(blocksAfter(off, 2), 'api')).toMatchObject({ state: 'down', badge: '먼저 무너짐' })
    expect(blockOf(blocksAfter(lambda, 2), 'api')).toMatchObject({ state: 'down', badge: '먼저 무너짐' })
  })

  it('큐 뒤에서 가득 찬 EKS 는 늘어날 것이 있어도 "밀림" 그대로다', () => {
    const architecture: Architecture = {
      duration: 300,
      cluster: ROOMY_CLUSTER,
      elements: [source('user', 1000), compute('api', LARGE), queue('queue'), growing('worker')],
      connections: [connect('user', 'api'), connect('api', 'queue'), connect('queue', 'worker')],
    }
    const result = resultAfter(architecture, 2)

    expect(elementOf(result, 'worker').canGrow).toBe(true)
    expect(blockOf(blocksOf(architecture, result), 'worker')).toMatchObject({ state: 'warn', badge: '밀림' })
  })
})

describe('SPEC-008 확장 방식 설정 — "쉬는 중" 배지', () => {
  const RESTING = { state: 'ok', badge: '쉬는 중', usage: 0, primary: '0%' }

  // 큐 기준·파드 최소 0 인 컴퓨트. 깨우는 주기 5초, 파드가 뜨는 시간 5초
  function sleeping(id: string, autoscale: Partial<AutoscaleSettings> = {}) {
    return compute(id, {
      ...HUNDRED,
      count: 0,
      autoscale: { ...PRODUCTS.eks.settings.autoscale, enabled: true, method: 'queue', min: 0, max: 8, wakeInterval: 5, startupTime: 5, ...autoscale },
    })
  }

  // 1:00 에 초당 200 이 몰려온다
  const behindQueue: Architecture = {
    duration: 300,
    cluster: ROOMY_CLUSTER,
    elements: [source('user', 200, 'burst'), compute('api', LARGE), queue('queue'), sleeping('worker')],
    connections: [connect('user', 'api'), connect('api', 'queue'), connect('queue', 'worker')],
  }

  it('AC-8 파드가 0개이고 들어오는 것·대기열이 없으면 괜찮음에 "쉬는 중"이다. 걷기 전(시각 0)에도 같다', () => {
    expect(blockOf(blocksAfter(behindQueue, 0), 'worker')).toMatchObject(RESTING)
    expect(blockOf(blocksAfter(behindQueue, 59), 'worker')).toMatchObject(RESTING)
    // 파드가 있는 API 서버와 노드가 없는 요소에는 붙지 않는다
    expect(badges(blocksAfter(behindQueue, 59)).filter(([, , badge]) => badge !== undefined)).toEqual([['worker', 'ok', '쉬는 중']])
  })

  it('AC-8 큐에 쌓이기 시작한 걸음부터 파드가 돌 때까지 무너짐에 "늘리는 중"이고, 큐는 따라 무너짐이다', () => {
    for (const seconds of [60, 64, 66]) {
      const blocks = blocksAfter(behindQueue, seconds)
      expect(blockOf(blocks, 'worker'), `${seconds}초`).toMatchObject({ state: 'down', badge: '늘리는 중' })
      expect(blockOf(blocks, 'queue'), `${seconds}초`).toMatchObject({ state: 'follow', badge: '따라 무너짐' })
    }
  })

  it('AC-8 호출을 받는 컴퓨트도 0개면 들어오는 것이 없을 때 "쉬는 중", 있으면 "늘리는 중"이다', () => {
    const called: Architecture = {
      duration: 300,
      cluster: ROOMY_CLUSTER,
      elements: [source('user', 50, 'burst'), sleeping('api')],
      connections: [connect('user', 'api')],
    }
    expect(blockOf(blocksAfter(called, 59), 'api')).toMatchObject(RESTING)
    expect(blockOf(blocksAfter(called, 60), 'api')).toMatchObject({ state: 'down', badge: '늘리는 중' })
  })

  it('도는 파드가 없어도 뜨는 중이거나 자리를 기다리는 파드가 있으면 "쉬는 중"이 아니다', () => {
    const starting: Architecture = { duration: 300, cluster: ROOMY_CLUSTER, elements: [sleeping('worker')], connections: [] }
    const raised: Architecture = { duration: 300, cluster: ROOMY_CLUSTER, elements: [sleeping('worker', { min: 1 })], connections: [] }
    const state = run(starting, ONE_SECOND)
    const result = readResult(step(raised, state)) // 파드 최소를 올려 하나가 뜨는 중

    expect(elementOf(result, 'worker')).toMatchObject({ count: 0, starting: 1, status: 'ok' })
    expect(blockOf(blocksOf(raised, result), 'worker')).not.toHaveProperty('badge')

    const worker = elementOf(result, 'worker')
    const waiting: SimResult = { ...result, elements: new Map([['worker', { ...worker, starting: 0, unplaced: 1 }]]) }
    expect(blockOf(blocksOf(raised, waiting), 'worker')).not.toHaveProperty('badge')
  })

  it('Lambda 는 개수가 0 이어도 "쉬는 중"이 붙지 않는다', () => {
    const lambda: Architecture = { duration: 300, cluster: ROOMY_CLUSTER, elements: [compute('api', { count: 0 }, 'lambda')], connections: [] }
    expect(blockOf(blocksAfter(lambda, 1), 'api')).not.toHaveProperty('badge')
  })
})
