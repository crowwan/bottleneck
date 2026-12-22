// @vitest-environment node
// 예시 셋을 돌려 처음 트래픽 값을 고정한다 (SPEC-004 AC-17~19, 재는 방법은 baseline-run.test.ts 와 같다: 60초 돌리기·firstDown)
// 계산을 고쳐 여기가 깨지면 예시의 처음 트래픽을 다시 재서 스펙 "예시 셋" 표 아래의 숫자와 함께 고친다
import { beforeAll, describe, expect, it } from 'vitest'
import type { Architecture } from './architecture'
import { exampleById, type ExampleId } from './examples'
import { readResult, type SimResult } from './step'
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
