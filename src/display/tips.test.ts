// @vitest-environment node
// 계산 결과 → 올리면 뜨는 정보의 내용(이름, 종류·제품·설정 한 줄, 값 목록). 화면 없이 계산을 실제로 돌려 확인한다
import { describe, expect, it } from 'vitest'
import type { Architecture } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { PRODUCTS, seoulOnly } from '../sim/products'
import { readResult, type ElementResult } from '../sim/step'
import { compute, connect, externalApi, LARGE, loadBalancer, ONE_SECOND, queue, run, source } from '../sim/testing'
import { baselineAt } from '../test/architectures'
import { blocksOf } from './blocks'
import { nowRowsOf, tipOf, withBlockState, type TipRow, type TipText } from './tips'

// 아키텍처를 seconds 초 돌린 뒤 요소 id 의 내용
function tipAfter(architecture: Architecture, seconds: number, id: string): TipText {
  const tip = tipOf(architecture, readResult(run(architecture, seconds * ONE_SECOND)), id)
  if (!tip) throw new Error(`${id} 의 내용이 없다`)
  return tip
}

function rowsOf(architecture: Architecture, seconds: number, id: string): Array<readonly [string, string]> {
  return [...tipAfter(architecture, seconds, id).rows]
}

describe('SPEC-002 흐름 보기 — 올리면 뜨는 정보의 내용', () => {
  describe('종류마다 값 목록(초당 500 · 10초)', () => {
    const baseline = baselineAt(500)

    it('SPEC-005 발생원의 "보내는 양"은 꼭대기(설정값)가 아니라 그 시각의 양이다', () => {
      const spike: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [source('user', 800, 'spike'), compute('api', LARGE)],
        connections: [connect('user', 'api')],
      }
      expect(rowsOf(spike, 59, 'user')[0]).toEqual(['보내는 양', '초당 200'])
      expect(rowsOf(spike, 60, 'user')[0]).toEqual(['보내는 양', '초당 800'])
    })

    it('AC-22 트래픽 발생원: 보내는 양, 응답 시간, 오류율, 위치(SPEC-018)', () => {
      expect(tipAfter(baseline, 10, 'user')).toEqual({
        name: '사용자',
        description: '발생원 · 사용자',
        rows: [
          ['보내는 양', '초당 500'],
          ['응답 시간', '68ms'],
          ['오류율', '0%'],
          ['위치', '한국'],
        ],
      })
    })

    it('AC-22 로드 밸런서: 들어오는 양, 처리 한도, 사용률', () => {
      expect(tipAfter(baseline, 10, 'alb')).toEqual({
        name: 'ALB',
        description: '로드 밸런서 · ALB',
        rows: [
          ['들어오는 양', '초당 500'],
          ['처리 한도', '초당 5,000'],
          ['사용률', '10%'],
        ],
      })
    })

    it('AC-22 컴퓨트: 들어오는 양, 처리 한도, 사용률, 쌓임, 응답 시간(블록에서 뺀 "응답 시간" 이름이 여기 있다)', () => {
      expect(tipAfter(baseline, 10, 'api')).toEqual({
        name: 'API 서버',
        description: 'Deployment · EKS · 파드 16',
        rows: [
          ['들어오는 양', '초당 500'],
          ['처리 한도', '초당 1,882'],
          ['사용률', '27%'],
          ['쌓임', '0건'],
          ['응답 시간', '68ms'],
          ['파드', '16'],
          ['노드', '4'],
        ],
      })
      expect(tipAfter(baseline, 10, 'worker')).toMatchObject({ description: '컴퓨트 · Lambda · 동시 30' })
    })

    it('AC-22 큐: 들어오는 양, 꺼내 가는 양, 쌓임, 대기 시간(쌓인 것이 없으면 "없음"), 기다려도 되는 시간', () => {
      expect(tipAfter(baseline, 10, 'queue')).toEqual({
        name: '큐',
        description: '큐 · SQS',
        rows: [
          ['들어오는 양', '초당 10'],
          ['꺼내 가는 양', '초당 10'],
          ['쌓임', '0건'],
          ['대기 시간', '없음'],
          ['기다려도 되는 시간', '1.0분'],
        ],
      })
    })

    it('AC-22 캐시: 들어오는 양, 처리 한도, 사용률, 적중률', () => {
      expect(tipAfter(baseline, 10, 'cache')).toEqual({
        name: '캐시',
        description: '캐시 · ElastiCache',
        rows: [
          ['들어오는 양', '초당 500'],
          ['처리 한도', '초당 20,000'],
          ['사용률', '3%'],
          ['적중률', '70%'],
        ],
      })
    })

    it('AC-22 DB: 들어오는 양, 처리 한도, 사용률, 쌓임, 응답 시간', () => {
      expect(tipAfter(baseline, 10, 'db')).toEqual({
        name: 'DB',
        description: 'DB · RDS 작게 · 동시 8',
        rows: [
          ['들어오는 양', '초당 150'],
          ['처리 한도', '초당 400'],
          ['사용률', '38%'],
          ['쌓임', '0건'],
          ['응답 시간', '20ms'],
        ],
      })
    })

    it('AC-22 외부 API: 들어오는 양, 한도, 사용률(분당)', () => {
      expect(tipAfter(baseline, 10, 'ai')).toEqual({
        name: '외부 AI API',
        description: '외부 API · 외부 AI API',
        rows: [
          ['들어오는 양', '분당 600'],
          ['한도', '분당 1,800'],
          ['사용률', '33%'],
        ],
      })
    })
  })

  describe('있을 때만 붙는 줄', () => {
    it('AC-22 로드 밸런서는 거절이 있을 때만 "거절" 줄이 붙는다', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [source('user', 100), loadBalancer('lb', 10)],
        connections: [connect('user', 'lb')],
      }

      expect(rowsOf(architecture, 1, 'lb')).toContainEqual(['거절', '초당 90'])
      expect(rowsOf(baselineAt(500), 10, 'alb').map(([term]) => term)).not.toContain('거절')
    })

    it('AC-22 외부 API 는 거절이 있을 때만 "거절" 줄이 분당으로 붙는다', () => {
      // 초당 100 이 분당 1,800(초당 30)에 들어온다 → 초당 70 = 분당 4,200 거절
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [source('user', 100), externalApi('ai')],
        connections: [connect('user', 'ai')],
      }

      expect(rowsOf(architecture, 1, 'ai')).toContainEqual(['거절', '분당 4,200'])
      expect(rowsOf(baselineAt(500), 10, 'ai').map(([term]) => term)).not.toContain('거절')
    })

    it('AC-22 컴퓨트는 타임아웃이 있을 때만 "타임아웃" 줄이 붙는다(초당 1,500 · 60초의 API 서버)', () => {
      expect(rowsOf(baselineAt(1500), 60, 'api')).toEqual([
        ['들어오는 양', '초당 1,500'],
        ['처리 한도', '초당 1,333'],
        ['사용률', '113%'],
        ['쌓임', '4,000건'],
        ['응답 시간', '3.1초'],
        ['타임아웃', '초당 167'],
        ['파드', '16'],
        ['노드', '4'],
        ['원인', 'DB'],
      ])
      expect(rowsOf(baselineAt(500), 10, 'api').map(([term]) => term)).not.toContain('타임아웃')
    })
  })

  describe('값의 표기', () => {
    it('AC-22 1만이 넘는 양도 줄이지 않고 쉼표로 적는다(블록은 "2만")', () => {
      expect(rowsOf(baselineAt(20000), 1, 'user')[0]).toEqual(['보내는 양', '초당 20,000'])
    })

    it('AC-22 100 아래의 양은 소수 한 자리까지 적는다(블록은 정수)', () => {
      // 큐: API 서버가 초당 1,333 을 처리해 2% 를 넣는다 → 초당 26.7
      expect(rowsOf(baselineAt(1500), 60, 'queue')).toEqual([
        ['들어오는 양', '초당 26.7'],
        ['꺼내 가는 양', '초당 15'],
        ['쌓임', '702건'],
        ['대기 시간', '47초'],
        ['기다려도 되는 시간', '1.0분'],
      ])
    })

    it('AC-22 사용률은 1,000% 를 넘어도 배로 줄이지 않는다(블록은 "12배")', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [source('user', 1200), loadBalancer('lb', 100)],
        connections: [connect('user', 'lb')],
      }

      expect(rowsOf(architecture, 1, 'lb')).toContainEqual(['사용률', '1,200%'])
    })

    it('AC-22 오류율은 위 줄과 같은 표기(10% 아래에서 소수 한 자리, 그 위는 정수)', () => {
      const small: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [source('user', 1000), loadBalancer('lb', 995)],
        connections: [connect('user', 'lb')],
      }

      expect(rowsOf(small, 1, 'user')).toContainEqual(['오류율', '0.5%'])
      expect(rowsOf(baselineAt(1500), 60, 'user')).toEqual([
        ['보내는 양', '초당 1,500'],
        ['응답 시간', '3.0초'],
        ['오류율', '11%'],
        ['위치', '한국'],
      ])
    })

    it('AC-22 처리 한도가 없는 요소는 처리 한도와 사용률이 "없음"', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [source('user', 100), compute('api', { count: 4, workTime: 0 })],
        connections: [connect('user', 'api')],
      }
      const rows = rowsOf(architecture, 1, 'api')

      expect(rows).toContainEqual(['처리 한도', '없음'])
      expect(rows).toContainEqual(['사용률', '없음'])
    })

    it('AC-22 큐에 쌓였는데 꺼내 가는 요소가 없으면 대기 시간은 "막힘"', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [source('user', 100), compute('api', LARGE), queue('queue')],
        connections: [connect('user', 'api'), connect('api', 'queue')],
      }

      expect(rowsOf(architecture, 1, 'queue')).toContainEqual(['대기 시간', '막힘'])
    })
  })

  describe('따라 무너짐의 원인', () => {
    it('AC-23 따라 무너진 요소는 값 목록 끝에 "원인" 줄과 원인 요소의 이름이 붙는다', () => {
      expect(rowsOf(baselineAt(1500), 60, 'api').at(-1)).toEqual(['원인', 'DB'])
      expect(rowsOf(baselineAt(1000), 200, 'queue').at(-1)).toEqual(['원인', '작업 처리'])
    })

    it('AC-23 원인이거나 무너지지 않은 요소에는 "원인" 줄이 없다', () => {
      expect(rowsOf(baselineAt(1500), 60, 'db').map(([term]) => term)).not.toContain('원인')
      expect(rowsOf(baselineAt(1500), 60, 'cache').map(([term]) => term)).not.toContain('원인')
    })
  })

  it('AC-22 계산이 걸으면 값이 바뀐다(같은 요소, 다른 결과)', () => {
    const architecture = baselineAt(1500)
    const early = tipAfter(architecture, 1, 'queue')
    const later = tipAfter(architecture, 2, 'queue')

    expect(later.rows).not.toEqual(early.rows)
  })

  it('아키텍처에 없는 요소는 내용이 없다(뜨지 않는다)', () => {
    const architecture = baselineAt(500)

    expect(tipOf(architecture, readResult(run(architecture, 1)), 'nowhere')).toBeNull()
  })

  it('AC-23 상태와 배지 글자는 그 요소 블록의 것을 그대로 붙인다(발생원은 늘 괜찮음)', () => {
    const architecture = baselineAt(1500)
    const result = readResult(run(architecture, 60 * ONE_SECOND))
    const blocks = blocksOf(architecture, result)
    const tipWithState = (id: string) => {
      const text = tipOf(architecture, result, id)
      const block = blocks.get(id)
      if (!text || !block) throw new Error(`${id} 가 없다`)
      return withBlockState(text, block)
    }

    expect(tipWithState('api')).toMatchObject({ state: 'follow', badge: '따라 무너짐' })
    expect(tipWithState('db')).toMatchObject({ state: 'down', badge: '먼저 무너짐' })
    expect(tipWithState('user')).toMatchObject({ state: 'ok' })
    expect(tipWithState('user')).not.toHaveProperty('badge')
  })
})

describe('SPEC-006 클러스터 펼쳐 보기 — 올리면 뜨는 정보의 파드·노드', () => {
  // 파드 6 이 노드 2(자리 8)에서 돈다. 1초마다 하나씩 만들어 1·2초의 것은 뜨는 중, 3초의 것은 자리가 없어 노드를 하나 띄운다
  function growingApi(enabled: boolean): Architecture {
    const api = compute('api', {
      count: 6,
      autoscale: { ...PRODUCTS.eks.settings.autoscale, enabled, min: 2, max: 30, targetUtilization: 0.7, interval: 1, step: 'one', startupTime: 30 },
    })
    return { duration: 300, regions: seoulOnly(), elements: [source('user', 5000), api], connections: [connect('user', 'api')] }
  }

  function clusterRows(rows: readonly TipRow[]): TipRow[] {
    return rows.filter(([term]) => ['지금 개수', '파드', '노드'].includes(term)).map(([term, value]) => [term, value.replaceAll('\u00a0', ' ')])
  }

  it('AC-16 모두 돌고 떠 있으면 파드 줄과 노드 줄은 수만이고, 한 줄 설정은 파드의 범위 그대로다', () => {
    const tip = tipAfter(growingApi(true), 0.5, 'api')

    expect(clusterRows(tip.rows)).toEqual([['파드', '6'], ['노드', '2']])
    expect(tip.description).toBe('Deployment · EKS · 파드 2~30 자동 확장')
  })

  it('AC-16 ContainerCreating·Pending 은 있는 것만 붙는다', () => {
    expect(clusterRows(rowsOf(growingApi(true), 2, 'api'))).toEqual([['파드', '6 · ContainerCreating 2'], ['노드', '2']])
    expect(clusterRows(rowsOf(growingApi(true), 3, 'api'))).toEqual([['파드', '6 · ContainerCreating 2 · Pending 1'], ['노드', '2 · 뜨는 중 1']])
  })

  it('SPEC-022 AC-13 파드 줄은 Ready 의 수 · ContainerCreating · 준비 전 · Pending · Terminating 차례이고 0 인 것은 없다', () => {
    const architecture = growingApi(false)
    const result = readResult(run(architecture, 1))
    const podsWith = (counts: Partial<ElementResult>) => {
      const elements = new Map([...result.elements].map(([id, values]) => [id, id === 'api' ? { ...values, ...counts } : values]))
      return clusterRows(tipOf(architecture, { ...result, elements }, 'api')?.rows ?? [])[0]
    }
    expect(podsWith({ count: 6, starting: 1, notReady: 2, unplaced: 3, terminating: 4 })).toEqual(['파드', '6 · ContainerCreating 1 · 준비 전 2 · Pending 3 · Terminating 4'])
    expect(podsWith({ count: 0, terminating: 4 })).toEqual(['파드', '0 · Terminating 4'])
  })

  it('AC-16 자동 확장을 꺼도 파드 줄과 노드 줄이 보인다', () => {
    expect(clusterRows(rowsOf(growingApi(false), 3, 'api'))).toEqual([['파드', '6'], ['노드', '2']])
  })

  it('AC-16 Lambda 에는 파드 줄과 노드 줄이 없다', () => {
    expect(clusterRows(rowsOf(baselineAt(500), 10, 'worker'))).toEqual([])
  })

  it('AC-16 배지는 블록과 같은 "늘리는 중"이다', () => {
    const architecture = growingApi(true)
    const result = readResult(run(architecture, 3 * ONE_SECOND))
    const text = tipOf(architecture, result, 'api')
    const block = blocksOf(architecture, result).get('api')
    if (!text || !block) throw new Error('api 가 없다')

    expect(withBlockState(text, block)).toMatchObject({ state: 'down', badge: '늘리는 중' })
  })
})

describe('SPEC-008 확장 방식 설정 — 쉬는 중인 컴퓨트의 올리면 뜨는 정보', () => {
  it('파드가 0개이면 파드 줄이 "0" 하나이고, 배지는 블록과 같은 "쉬는 중"이다', () => {
    const { architecture } = exampleById('idleWorker')
    const result = readResult(run(architecture, 30 * ONE_SECOND))
    const text = tipOf(architecture, result, 'worker')
    const block = blocksOf(architecture, result).get('worker')
    if (!text || !block) throw new Error('worker 가 없다')

    expect(text.rows).toContainEqual(['파드', '0'])
    expect(text.rows).toContainEqual(['노드', '3']) // 클러스터의 노드: API 서버의 둘과 빈 것 하나(SPEC-010)
    expect(text.description).toBe('Deployment · EKS · 파드 0~8 자동 확장')
    expect(withBlockState(text, block)).toMatchObject({ state: 'ok', badge: '쉬는 중' })
  })
})

describe('SPEC-024 롤링 배포 — 올리면 뜨는 정보', () => {
  it('AC-16 진행 중인 동안에만 "배포 중 — 새 버전 n/N" 한 줄이 더해지고, 카드의 "지금"의 셋은 그대로다', () => {
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(),
      elements: [source('user', 100), compute('api', { count: 8, rollout: { enabled: true, start: 1, maxSurge: 25, maxUnavailable: 25 } })],
      connections: [connect('user', 'api')],
    }
    const rowAt = (seconds: number) => rowsOf(architecture, seconds, 'api').filter(([term]) => term === '배포 중')
    expect(rowAt(0.5)).toEqual([])
    expect(rowAt(1)).toEqual([['배포 중', '새 버전 2/8']])
    expect(rowAt(200)).toEqual([])
    expect(nowRowsOf(rowsOf(architecture, 1, 'api')).map(([term]) => term)).toEqual(nowRowsOf(rowsOf(architecture, 0.5, 'api')).map(([term]) => term))
  })
})
