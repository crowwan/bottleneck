// @vitest-environment node
// 계산 결과 → 요소 블록의 화면 값(게이지·숫자 하나·상태·배지). 화면 없이 계산을 실제로 돌려 확인한다
import { describe, expect, it } from 'vitest'
import { connectedSourcesOf, type Architecture, type AutoscaleSettings, type ComputeSettings } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { PRODUCTS, seoulOnly } from '../sim/products'
import { createState, readResult, step, withRollout, type SimResult } from '../sim/step'
import { OLD_LIFECYCLE, ROOMY_CLUSTER, clusterWith,
  compute,
  connect,
  db,
  dns,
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
import { tipOf } from './tips'
import { baselineAt, regionOutage } from '../test/architectures'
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
  return 'usage' in block ? block.usage : undefined
}

// 게이지의 칸 수. 막대면 undefined
function cellsOf(block: ElementBlockProps): number | undefined {
  return 'cells' in block ? block.cells : undefined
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
        regions: seoulOnly(ROOMY_CLUSTER),
        elements: [source('user', 800, 'spike'), compute('api', LARGE)],
        connections: [connect('user', 'api')],
      }
      expect(blockOf(blocksAfter(spike, 59), 'user')).toMatchObject({ primary: '초당 200' })
      expect(blockOf(blocksAfter(spike, 60), 'user')).toMatchObject({ primary: '초당 800' })
    })

    it('SPEC-016 AC-22 블록의 숫자는 종류마다 하나다: 발생원은 보내는 양, 나머지는 막대와 같은 값의 백분율', () => {
      expect([...blocks].map(([id, block]) => [id, block.primary])).toEqual([
        ['user', '초당 500'],
        ['alb', '10%'],
        ['api', '27%'],
        ['cache', '3%'],
        ['db', '38%'],
        ['queue', '0%'],
        ['worker', '67%'],
        ['ai', '33%'],
      ])
      for (const [id, block] of blocks) expect(block, id).not.toHaveProperty('secondary')
    })

    it('AC-5 막대는 사용률만큼 차고, 로드 밸런서에는 칸이 없다', () => {
      expect(usageOf(blockOf(blocks, 'alb'))).toBeCloseTo(0.1)
      expect(cellsOf(blockOf(blocks, 'alb'))).toBeUndefined()
      expect(usageOf(blockOf(blocks, 'db'))).toBeCloseTo(0.375)
    })

    it('SPEC-016 AC-22 대기열이 있어도 숫자는 사용률 하나이고, 100% 를 넘으면 넘은 값 그대로다', () => {
      const loaded = blocksAfter(baselineAt(1500), 60)

      expect(blockOf(loaded, 'api').primary).toBe('113%')
      expect(blockOf(loaded, 'db').primary).toBe('100%')
    })

    it('SPEC-016 AC-24 큐의 숫자와 막대는 대기 시간 ÷ 기다려도 되는 시간이다', () => {
      const loaded = blocksAfter(baselineAt(1000), 60)

      // 쌓인 것 300, 꺼내 가는 양 초당 15 → 대기 20초, 기다려도 되는 시간 60초
      expect(blockOf(loaded, 'queue').primary).toBe('33%')
      expect(usageOf(blockOf(loaded, 'queue'))).toBeCloseTo(20 / 60)
      // 대기 시간이 기다려도 되는 시간을 넘으면 100% 를 넘는다
      expect(Number.parseInt(blockOf(blocksAfter(baselineAt(1000), 200), 'queue').primary, 10)).toBeGreaterThan(100)
    })

    it('SPEC-016 AC-24 큐에 쌓였는데 꺼내 가는 요소가 없으면 대기 시간이 끝이 없어 "막힘"이고 막대는 꽉 찬다', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(ROOMY_CLUSTER),
        elements: [source('user', 100), compute('api', LARGE), queue('queue')],
        connections: [connect('user', 'api'), connect('api', 'queue')],
      }

      expect(blockOf(blocksAfter(architecture, 1), 'queue')).toMatchObject({ usage: 1, primary: '막힘' })
    })

    it('AC-5 처리 한도가 없는 요소는 사용률 자리에 "—", 게이지는 빈 채(사용률 없음)', () => {
      // 자기 일 0, 나가는 호출 없음 → 한 건에 걸리는 시간 0 → 처리 한도 없음(SPEC-001 예외와 경계 상황)
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(ROOMY_CLUSTER),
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
        regions: seoulOnly(ROOMY_CLUSTER),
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
        regions: seoulOnly(ROOMY_CLUSTER),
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
        regions: seoulOnly(ROOMY_CLUSTER),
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
  const AUTOSCALE: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 10, targetUtilization: 0.7, interval: 1, step: 'one', startupTime: 2 }
    // 파드 하나가 초당 100 을 처리하는 EKS
  function growing(id: string, autoscale: Partial<AutoscaleSettings> = {}, settings: Partial<ComputeSettings> = {}) {
    return compute(id, { ...HUNDRED, ...settings, autoscale: { ...AUTOSCALE, ...autoscale } })
  }

  // 초당 1,000 을 곧장 받는 컴퓨트 하나
  function overloaded(api: Architecture['elements'][number]): Architecture {
    return { duration: 300, regions: seoulOnly(ROOMY_CLUSTER), elements: [source('user', 1000), api], connections: [connect('user', 'api')] }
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
    const architecture = { ...overloaded(growing('api')), regions: seoulOnly(clusterWith({ instanceType: 'c7g.large', max: 1 })) }
    const result = resultAfter(architecture, 6)

    expect(elementOf(result, 'api').unplaced).toBeGreaterThan(0)
    expect(blockOf(blocksOf(architecture, result), 'api')).toMatchObject({ state: 'down', badge: '먼저 무너짐' })
  })

  it('AC-14 먼저 무너진 곳이 아닌 원인은 늘어날 것이 있으면 "늘리는 중", 없으면 "무너짐"이다', () => {
    // 같은 걸음에 무너지면 연결 방향 순서에서 뒤의 것(last)이 먼저 무너진 곳이다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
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
      regions: seoulOnly(ROOMY_CLUSTER),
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
      regions: seoulOnly(ROOMY_CLUSTER),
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
      autoscale: { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, method: 'queue', min: 0, max: 8, wakeInterval: 5, startupTime: 5, ...autoscale },
    })
  }

  // 1:00 에 초당 200 이 몰려온다
  const behindQueue: Architecture = {
    duration: 300,
    regions: seoulOnly(ROOMY_CLUSTER),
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
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('user', 50, 'burst'), sleeping('api')],
      connections: [connect('user', 'api')],
    }
    expect(blockOf(blocksAfter(called, 59), 'api')).toMatchObject(RESTING)
    expect(blockOf(blocksAfter(called, 60), 'api')).toMatchObject({ state: 'down', badge: '늘리는 중' })
  })

  it('SPEC-022 AC-4 마지막 파드가 Terminating 이 된 걸음부터 "쉬는 중"이고, 준비 전인 파드가 있으면 아니다', () => {
    const alone = (max: number): Architecture => ({ duration: 300, regions: seoulOnly(ROOMY_CLUSTER), elements: [sleeping('worker', { min: max, max, readyTime: 5, terminationTime: 5 })], connections: [] })
    const notReady = run(alone(1), 7 * ONE_SECOND, createState(alone(0))) // 하나를 만들어 뜨는 데 5초, 준비까지 5초
    expect(elementOf(readResult(notReady), 'worker')).toMatchObject({ count: 0, starting: 0, notReady: 1 })
    expect(blockOf(blocksOf(alone(1), readResult(notReady)), 'worker')).not.toHaveProperty('badge')

    const ended = readResult(step(alone(0), notReady))
    expect(elementOf(ended, 'worker')).toMatchObject({ count: 0, notReady: 0, terminating: 1 })
    expect(blockOf(blocksOf(alone(0), ended), 'worker')).toMatchObject(RESTING)
  })

  it('도는 파드가 없어도 뜨는 중이거나 자리를 기다리는 파드가 있으면 "쉬는 중"이 아니다', () => {
    const starting: Architecture = { duration: 300, regions: seoulOnly(ROOMY_CLUSTER), elements: [sleeping('worker')], connections: [] }
    const raised: Architecture = { duration: 300, regions: seoulOnly(ROOMY_CLUSTER), elements: [sleeping('worker', { min: 1 })], connections: [] }
    const state = run(starting, ONE_SECOND)
    const result = readResult(step(raised, state)) // 파드 최소를 올려 하나가 뜨는 중

    expect(elementOf(result, 'worker')).toMatchObject({ count: 0, starting: 1, status: 'ok' })
    expect(blockOf(blocksOf(raised, result), 'worker')).not.toHaveProperty('badge')

    const worker = elementOf(result, 'worker')
    const waiting: SimResult = { ...result, elements: new Map([['worker', { ...worker, starting: 0, unplaced: 1 }]]) }
    expect(blockOf(blocksOf(raised, waiting), 'worker')).not.toHaveProperty('badge')
  })

  it('Lambda 는 개수가 0 이어도 "쉬는 중"이 붙지 않는다', () => {
    const lambda: Architecture = { duration: 300, regions: seoulOnly(ROOMY_CLUSTER), elements: [compute('api', { count: 0 }, 'lambda')], connections: [] }
    expect(blockOf(blocksAfter(lambda, 1), 'api')).not.toHaveProperty('badge')
  })
})

describe('SPEC-019 리전에 나누기 — Route 53 의 블록', () => {
  const split = (...connections: Architecture['connections']): Architecture => ({
    duration: 300,
    regions: seoulOnly(),
    elements: [source('user', 500), dns('dns', { policy: 'weighted' }), loadBalancer('alb', 1000)],
    connections: [connect('user', 'dns'), ...connections],
  })

  it('지나가는 양 하나만 있고 막대가 없다. 뒤가 무너져도 괜찮음이다', () => {
    const architecture = split(connect('dns', 'alb'))
    expect(blockOf(blocksAfter(architecture, 1), 'dns')).toEqual({ kind: 'dns', name: 'dns', state: 'ok', primary: '초당 500' })
    const tight = { ...architecture, elements: [source('user', 500), dns('dns'), loadBalancer('alb', 100)] }
    expect(blockOf(blocksAfter(tight, 1), 'alb')).toMatchObject({ state: 'down' })
    expect(blockOf(blocksAfter(tight, 1), 'dns')).toMatchObject({ state: 'ok' })
  })

  it('AC-3 나가는 연결이 없으면 "연결 없음"이 붙는다', () => {
    expect(blockOf(blocksAfter(split(), 1), 'dns')).toEqual({ kind: 'dns', name: 'dns', state: 'warn', badge: '연결 없음', primary: '초당 0' })
  })

  it('올리면 뜨는 정보에 정책과 지나가는 양이 있다', () => {
    const architecture = split(connect('dns', 'alb'))
    expect(tipOf(architecture, readResult(run(architecture, ONE_SECOND)), 'dns')).toEqual({ name: 'dns', description: '나누는 곳 · Route 53 · 가중치', rows: [['지나가는 양', '초당 500']] })
  })

  it('나가는 연결이 없는 Route 53 에만 이어진 사용자는 요약의 트래픽으로 세지 않는다', () => {
    expect(connectedSourcesOf(split())).toEqual([])
    expect(connectedSourcesOf(split(connect('dns', 'alb'))).map(({ id }) => id)).toEqual(['user'])
    expect(connectedSourcesOf(split(connect('user', 'alb'))).map(({ id }) => id)).toEqual(['user'])
  })
})

describe('SPEC-020 멈춘 리전의 블록', () => {
  it('AC-12 장애 동안 그 리전의 블록은 장애 표시에 값이 없고 막대가 빈다. 다른 리전과 틀 밖의 블록은 그대로다', () => {
    const blocks = blocksAfter(regionOutage(), 70)
    for (const id of ['seoul-alb', 'seoul-api', 'seoul-db']) expect(blockOf(blocks, id)).toMatchObject({ outage: true, state: 'ok', usage: null, primary: '—' })
    for (const id of ['virginia-api', 'dns', 'korea']) expect(blockOf(blocks, id)).not.toHaveProperty('outage')
    expect(blockOf(blocksAfter(regionOutage(), 59), 'seoul-api')).not.toHaveProperty('outage')
  })

  it('AC-12 멈춘 큐도 막대가 빈다: 쌓인 것은 그대로지만 찬 정도를 재지 않는다', () => {
    const [region] = seoulOnly()
    const architecture: Architecture = {
      duration: 300,
      regions: [{ ...region, outage: { start: 10, length: null } }],
      elements: [source('사용자', 100), queue('큐')],
      connections: [connect('사용자', '큐')],
    }
    expect(blockOf(blocksAfter(architecture, 9), '큐')).toMatchObject({ usage: 1, primary: '막힘' })
    expect(blockOf(blocksAfter(architecture, 12), '큐')).toMatchObject({ outage: true, usage: null, primary: '—' })
  })

  it('AC-12 올리면 뜨는 정보는 "리전 장애"로 시작하고 사용률을 적지 않는다', () => {
    const architecture = regionOutage()
    const rows = tipOf(architecture, readResult(run(architecture, 70 * ONE_SECOND)), 'seoul-alb')?.rows
    expect(rows?.[0]).toEqual(['리전 장애', '모두 실패'])
    expect(rows).toContainEqual(['들어오는 양', '초당 300'])
    expect(rows?.map(([term]) => term)).not.toContain('사용률')
  })
})

describe('SPEC-024 롤링 배포 — 배지 "배포 중"', () => {
  // 파드 여덟, 하나가 초당 약 133. 배포는 1초에 시작한다
  const service = (requests: number, count = 8): Architecture => ({
    duration: 300,
    regions: seoulOnly(),
    elements: [source('user', requests), compute('api', { count, rollout: { enabled: true, start: 1, maxSurge: 25, maxUnavailable: 25 } })],
    connections: [connect('user', 'api')],
  })
  const badgeAt = (architecture: Architecture, seconds: number) => badges(blocksAfter(architecture, seconds))[1]

  it('AC-15 괜찮음이면 시작한 걸음부터 끝날 때까지 "배포 중"이다', () => {
    expect(badgeAt(service(100), 0)).toEqual(['api', 'ok', undefined])
    expect(badgeAt(service(100), 1)).toEqual(['api', 'ok', '배포 중'])
    expect(badgeAt(service(100), 40)).toEqual(['api', 'ok', '배포 중'])
    expect(badgeAt(service(100), 200)).toEqual(['api', 'ok', undefined])
  })

  it('AC-15 배포 중이라도 아슬아슬 · 무너짐의 배지가 앞선다', () => {
    const during = (requests: number) => {
      const result = readResult(run(service(requests), 12 * ONE_SECOND))
      expect(elementOf(result, 'api').rollout?.state).toBe('running')
      return badges(blocksOf(service(requests), result))[1]
    }
    expect(during(750)).toEqual(['api', 'warn', '아슬아슬'])
    expect(during(2000)).toEqual(['api', 'down', '먼저 무너짐'])
  })

  it('AC-15 "지금 배포"를 눌러 다음 걸음을 기다리는 동안에도 "배포 중"이고, 파드가 없어 쉬던 것도 그렇다', () => {
    for (const count of [8, 0]) {
      const architecture = service(0, count)
      const result = readResult(withRollout(createState(architecture), 'api'))
      expect(badges(blocksOf(architecture, result))[1]).toEqual(['api', 'ok', '배포 중'])
    }
  })
})
