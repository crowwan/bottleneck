// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from './architecture'
import { parseArchitecture, serializeArchitecture } from './format'
import { createElement } from './products'

// 종류 일곱 개가 다 들어간 아키텍처. 기본값에서 바꾼 연결도 하나 둔다
const ARCHITECTURE: Architecture = {
  elements: [
    createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 }),
    createElement('alb', { id: 'alb', name: 'ALB', x: 160, y: 0 }),
    createElement('eks', { id: 'api', name: 'API 서버', x: 320, y: 0 }),
    createElement('elasticache', { id: 'cache', name: '캐시', x: 480, y: 0 }),
    createElement('rdsSmall', { id: 'db', name: 'DB', x: 640, y: 0 }),
    createElement('sqs', { id: 'queue', name: '큐', x: 320, y: 160 }),
    createElement('lambda', { id: 'worker', name: '작업 처리', x: 480, y: 160 }),
    createElement('externalAi', { id: 'ai', name: '외부 AI API', x: 640, y: 160 }),
  ],
  connections: [
    createConnection('c1', 'user', 'alb'),
    createConnection('c2', 'alb', 'api'),
    createConnection('c3', 'api', 'cache'),
    { ...createConnection('c4', 'cache', 'db'), share: 0.3 },
    { ...createConnection('c5', 'api', 'queue'), share: 0.02 },
    createConnection('c6', 'queue', 'worker'),
    { ...createConnection('c7', 'worker', 'ai'), timeout: 30, retries: 2 },
  ],
}

// 저장된 JSON 을 고쳐서 잘못된 입력을 만든다
function withChange(change: (saved: { version: unknown; elements: Record<string, unknown>[]; connections: Record<string, unknown>[] }) => void): string {
  const saved = JSON.parse(serializeArchitecture(ARCHITECTURE))
  change(saved)
  return JSON.stringify(saved)
}

describe('SPEC-001 흐름 계산 — 저장 형식', () => {
  it('AC-7 아키텍처를 JSON 으로 내보냈다가 다시 읽으면 같은 값이다', () => {
    const result = parseArchitecture(serializeArchitecture(ARCHITECTURE))
    expect(result).toEqual({ ok: true, architecture: ARCHITECTURE })
  })

  it('AC-7 내보낸 JSON 의 판 번호가 1 이다', () => {
    const saved = JSON.parse(serializeArchitecture(ARCHITECTURE))
    expect(saved.version).toBe(1)
    expect(Object.keys(saved)).toEqual(['version', 'elements', 'connections'])
  })

  it('AC-7 판 번호가 1 이 아니면 읽지 않는다', () => {
    const result = parseArchitecture(withChange((saved) => (saved.version = 2)))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join('\n')).toContain('판 번호')
  })

  it('AC-7 JSON 이 아니면 실패를 돌려준다', () => {
    expect(parseArchitecture('{ 고장').ok).toBe(false)
    expect(parseArchitecture('[]').ok).toBe(false)
  })

  it('AC-7 모르는 종류가 있으면 실패를 돌려준다', () => {
    const result = parseArchitecture(withChange((saved) => (saved.elements[0].kind = 'router')))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join('\n')).toContain('elements[0].kind')
  })

  it('AC-7 모르는 제품이나 종류가 다른 제품이 있으면 실패를 돌려준다', () => {
    expect(parseArchitecture(withChange((saved) => (saved.elements[0].product = 'nginx'))).ok).toBe(false)
    expect(parseArchitecture(withChange((saved) => (saved.elements[0].product = 'eks'))).ok).toBe(false)
  })

  it('AC-7 빠진 필드가 있으면 어디가 빠졌는지 실패로 돌려준다', () => {
    const result = parseArchitecture(
      withChange((saved) => {
        delete saved.connections[6].timeout
        const api = saved.elements[2].settings
        if (typeof api === 'object' && api !== null) Reflect.deleteProperty(api, 'count')
      }),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors).toContain('connections[6].timeout: 수가 아니다')
      expect(result.errors).toContain('elements[2].settings.count: 수가 아니다')
    }
  })

  it('AC-7 자동 확장 안의 빠진 필드도 실패로 돌려준다', () => {
    const result = parseArchitecture(
      withChange((saved) => {
        const settings = saved.elements[2].settings
        if (typeof settings === 'object' && settings !== null) Reflect.set(settings, 'autoscale', { enabled: true })
      }),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors).toContain('elements[2].settings.autoscale.min: 수가 아니다')
  })
})
