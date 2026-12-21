// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from './architecture'
import { parseArchitecture, serializeArchitecture, type ParseFailureCode } from './format'
import { BASELINE_ARCHITECTURE } from './baseline'
import { BLANK_ARCHITECTURE, EXAMPLES } from './examples'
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

const NAME = '캐시와 큐를 둔 API'

// 저장된 JSON 을 고쳐서 잘못된 입력을 만든다
function withChange(change: (saved: { version: unknown; name: unknown; elements: Record<string, unknown>[]; connections: Record<string, unknown>[] }) => void): string {
  const saved = JSON.parse(serializeArchitecture(ARCHITECTURE, NAME))
  change(saved)
  return JSON.stringify(saved)
}

describe('SPEC-001 흐름 계산 — 저장 형식', () => {
  it('AC-7 아키텍처를 JSON 으로 내보냈다가 다시 읽으면 같은 값이다', () => {
    const result = parseArchitecture(serializeArchitecture(ARCHITECTURE, NAME))
    expect(result).toEqual({ ok: true, name: NAME, architecture: ARCHITECTURE })
  })

  it('AC-7 내보낸 JSON 의 판 번호가 1 이다', () => {
    const saved = JSON.parse(serializeArchitecture(ARCHITECTURE, NAME))
    expect(saved.version).toBe(1)
    // 이름(name)은 SPEC-004 에서 더했다. 판 번호는 그대로 1
    expect(Object.keys(saved)).toEqual(['version', 'name', 'elements', 'connections'])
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

describe('SPEC-004 저장과 예시 — 저장 형식의 이름과 실패의 종류', () => {
  it('AC-31 내보낸 JSON 에 아키텍처 이름이 있고, 다시 읽으면 같은 이름이다', () => {
    const text = serializeArchitecture(ARCHITECTURE, NAME)
    expect(JSON.parse(text).name).toBe(NAME)
    const result = parseArchitecture(text)
    expect(result.ok && result.name).toBe(NAME)
  })

  it('AC-35 name 이 없는 판 1 파일은 이름 없음(null)으로 읽는다', () => {
    const result = parseArchitecture(withChange((saved) => Reflect.deleteProperty(saved, 'name')))
    expect(result).toEqual({ ok: true, name: null, architecture: ARCHITECTURE })
  })

  it('AC-35 name 이 비었거나 빈칸뿐이면 이름 없음(null)으로 읽는다', () => {
    const empty = parseArchitecture(withChange((saved) => (saved.name = '')))
    const blank = parseArchitecture(withChange((saved) => (saved.name = '   ')))
    expect(empty.ok && empty.name).toBeNull()
    expect(blank.ok && blank.name).toBeNull()
  })

  it('AC-34 name 이 글자가 아니면 모양이 다른 파일이다', () => {
    const result = parseArchitecture(withChange((saved) => (saved.name = 3)))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.code).toBe('wrongShape')
      expect(result.errors).toContain('name: 글자가 아니다')
    }
  })

  it('AC-34 JSON 이 아니면 실패의 종류는 notJson 이다', () => {
    expect(failureCodeOf('{ 고장')).toBe('notJson')
    expect(failureCodeOf('')).toBe('notJson')
  })

  it('AC-34 JSON 이지만 모양이 다르면 실패의 종류는 wrongShape 이다', () => {
    expect(failureCodeOf('[]')).toBe('wrongShape')
    expect(failureCodeOf('"글자"')).toBe('wrongShape')
    // 판 번호가 없거나 수가 아니면 bottleneck 파일로 보지 않는다
    expect(failureCodeOf(withChange((saved) => Reflect.deleteProperty(saved, 'version')))).toBe('wrongShape')
    expect(failureCodeOf(withChange((saved) => (saved.version = '1')))).toBe('wrongShape')
    expect(failureCodeOf(withChange((saved) => (saved.elements[0].kind = 'router')))).toBe('wrongShape')
    expect(failureCodeOf(withChange((saved) => Reflect.deleteProperty(saved, 'connections')))).toBe('wrongShape')
  })

  it('AC-34 판 번호가 더 크면 실패의 종류는 newerVersion 이다', () => {
    expect(failureCodeOf(withChange((saved) => (saved.version = 2)))).toBe('newerVersion')
    expect(failureCodeOf(withChange((saved) => (saved.version = 1.5)))).toBe('newerVersion')
  })

  it('AC-34 판 번호가 수이지만 더 크지 않고 1 도 아니면 실패의 종류는 otherVersion 이다', () => {
    expect(failureCodeOf(withChange((saved) => (saved.version = 0)))).toBe('otherVersion')
    expect(failureCodeOf(withChange((saved) => (saved.version = -1)))).toBe('otherVersion')
  })
})

describe('SPEC-004 저장과 예시 — 저장 형식의 필드 순서', () => {
  const architectures: ReadonlyArray<readonly [string, Architecture]> = [
    ...EXAMPLES.map((example) => [example.name, example.architecture] as const),
    ['기준 예시', BASELINE_ARCHITECTURE],
    ['빈 캔버스', BLANK_ARCHITECTURE],
    ['종류 일곱 개', ARCHITECTURE],
  ]

  it.each(architectures)('%s 를 쓴 글자와, 그것을 읽어 다시 쓴 글자가 같다(지금 열린 줄의 비교가 한 번에 된다)', (_, architecture) => {
    const text = serializeArchitecture(architecture, NAME)
    const read = parseArchitecture(text)
    if (!read.ok) throw new Error('읽지 못했다')
    expect(serializeArchitecture(read.architecture, NAME)).toBe(text)
  })

  it('필드를 다른 순서로 쓴 파일(예전에 내보낸 파일·사람이 고친 파일)도 같은 값으로 읽고, 다시 쓰면 같은 글자다', () => {
    const text = serializeArchitecture(ARCHITECTURE, NAME)
    const reversed = JSON.stringify(JSON.parse(text, (_, value: unknown) => reversedKeys(value)))
    expect(reversed).not.toBe(text)
    const read = parseArchitecture(reversed)
    expect(read).toEqual({ ok: true, name: NAME, architecture: ARCHITECTURE })
    if (read.ok) expect(serializeArchitecture(read.architecture, NAME)).toBe(text)
  })
})

// 객체면 필드 순서를 뒤집은 새 객체(맨 위의 판 번호·이름도 뒤로 간다)
function reversedKeys(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).reverse())
}

function failureCodeOf(text: string): ParseFailureCode | 'ok' {
  const result = parseArchitecture(text)
  return result.ok ? 'ok' : result.code
}
