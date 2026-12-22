// @vitest-environment node
// 계산 결과 → 요소 블록의 화면 값(게이지·큰 숫자·보조 숫자·상태·배지). 화면 없이 계산을 실제로 돌려 확인한다
import { describe, expect, it } from 'vitest'
import type { Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { readResult } from '../sim/step'
import {
  compute,
  connect,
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
        elements: [source('user', 100), compute('api', LARGE), queue('queue')],
        connections: [connect('user', 'api'), connect('api', 'queue')],
      }

      expect(blockOf(blocksAfter(architecture, 1), 'queue')).toMatchObject({ usage: 1, primary: '쌓임 100', secondary: '막힘' })
    })

    it('AC-5 처리 한도가 없는 요소는 사용률 자리에 "—", 게이지는 빈 채(사용률 없음)', () => {
      // 자기 일 0, 나가는 호출 없음 → 한 건에 걸리는 시간 0 → 처리 한도 없음(SPEC-001 예외와 경계 상황)
      const architecture: Architecture = {
        duration: 300,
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
