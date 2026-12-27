// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { BASELINE_ARCHITECTURE } from './baseline'
import { createElement } from './products'

// 요소 블록 116×96 과 그 아래 이름표가 들어갈 자리
const BLOCK_WIDTH = 116
const BLOCK_WITH_LABEL_HEIGHT = 96 + 40

function elementById(id: string) {
  const element = BASELINE_ARCHITECTURE.elements.find((candidate) => candidate.id === id)
  if (element === undefined) throw new Error(`기준 예시에 ${id} 가 없다`)
  return element
}

describe('SPEC-001 흐름 계산 — 기준 예시', () => {
  it('스펙 그림의 요소 여덟 개가 그 이름과 제품으로 있다', () => {
    expect(BASELINE_ARCHITECTURE.elements.map(({ id, name, product }) => ({ id, name, product }))).toEqual([
      { id: 'user', name: '사용자', product: 'user' },
      { id: 'alb', name: 'ALB', product: 'alb' },
      { id: 'api', name: 'API 서버', product: 'eks' },
      { id: 'cache', name: '캐시', product: 'elasticache' },
      { id: 'db', name: 'DB', product: 'rdsSmall' },
      { id: 'queue', name: '큐', product: 'sqs' },
      { id: 'worker', name: '작업 처리', product: 'lambda' },
      { id: 'ai', name: '외부 AI API', product: 'externalAi' },
    ])
  })

  it('스펙 그림의 연결 일곱 개가 있고, 넣기 비율 2%·외부 AI API 타임아웃 30초 말고는 기본값이다', () => {
    expect(BASELINE_ARCHITECTURE.connections).toEqual([
      { id: 'c1', from: 'user', to: 'alb', share: 1, timeout: 3, retries: 0, weight: 100, primary: false },
      { id: 'c2', from: 'alb', to: 'api', share: 1, timeout: 3, retries: 0, weight: 100, primary: false },
      { id: 'c3', from: 'api', to: 'cache', share: 1, timeout: 3, retries: 0, weight: 100, primary: false },
      { id: 'c4', from: 'cache', to: 'db', share: 1, timeout: 3, retries: 0, weight: 100, primary: false },
      { id: 'c5', from: 'api', to: 'queue', share: 0.02, timeout: 3, retries: 0, weight: 100, primary: false },
      { id: 'c6', from: 'queue', to: 'worker', share: 1, timeout: 3, retries: 0, weight: 100, primary: false },
      { id: 'c7', from: 'worker', to: 'ai', share: 1, timeout: 30, retries: 0, weight: 100, primary: false },
    ])
  })

  it('API 서버는 파드 16, 작업 처리는 동시 실행 30·자기 일 0 이고 나머지 설정값은 제품 기본값이다', () => {
    for (const element of BASELINE_ARCHITECTURE.elements) {
      const defaults = createElement(element.product, element)
      if (element.id === 'api' && defaults.kind === 'compute') {
        expect(element.settings).toEqual({ ...defaults.settings, count: 16 })
      } else if (element.id === 'worker' && defaults.kind === 'compute') {
        expect(element.settings).toEqual({ ...defaults.settings, count: 30, workTime: 0 })
      } else {
        expect(element.settings).toEqual(defaults.settings)
      }
    }
  })

  it('왼쪽에서 오른쪽으로 한 줄, 작업 처리와 외부 AI API 는 그 아래 줄, 큐는 VPC 아래라 맨 아래에 놓인다(SPEC-016)', () => {
    const mainRow = ['user', 'alb', 'api', 'cache', 'db'].map(elementById)
    const workRow = ['worker', 'ai'].map(elementById)
    for (const row of [mainRow, workRow]) {
      expect(new Set(row.map((element) => element.y)).size).toBe(1)
      const xs = row.map((element) => element.x)
      expect(xs).toEqual([...xs].sort((a, b) => a - b))
    }
    expect(elementById('worker').y).toBeGreaterThan(elementById('api').y)
    expect(elementById('queue').y).toBeGreaterThan(elementById('worker').y)
  })

  it('요소 블록과 이름표가 서로 겹치지 않는다', () => {
    const elements = BASELINE_ARCHITECTURE.elements
    for (const [index, a] of elements.entries()) {
      for (const b of elements.slice(index + 1)) {
        const apartSideways = Math.abs(a.x - b.x) >= BLOCK_WIDTH + 40
        const apartVertically = Math.abs(a.y - b.y) >= BLOCK_WITH_LABEL_HEIGHT + 20
        expect(apartSideways || apartVertically, `${a.id} 와 ${b.id}`).toBe(true)
      }
    }
  })
})
