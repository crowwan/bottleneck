// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture, type AutoscaleSettings, type ComputeSettings, type NodeSettings } from './architecture'
import { parseArchitecture, serializeArchitecture, type ParseFailureCode } from './format'
import { BASELINE_ARCHITECTURE } from './baseline'
import { BLANK_ARCHITECTURE, exampleById, EXAMPLES } from './examples'
import { createElement, PRODUCTS } from './products'
import { validateArchitecture } from './validate'
import { V1_API_DB_TEXT } from '../test/savedV1'
import { exampleInV2, OLD_EXAMPLES } from '../test/examplesInV2'
import { V2_EXAMPLE_TEXTS } from '../test/savedV2'
import { V3_EXAMPLE_TEXTS } from '../test/savedV3'

// 종류 일곱 개가 다 들어간 아키텍처. 기본값에서 바꾼 연결도 하나 둔다
const ARCHITECTURE: Architecture = {
  duration: 300,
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

  it('AC-7 내보낸 JSON 의 판 번호가 4 다', () => {
    const saved = JSON.parse(serializeArchitecture(ARCHITECTURE, NAME))
    expect(saved.version).toBe(4)
    // 이름(name)은 SPEC-004 에서, 시험 길이(duration)와 판 2 는 SPEC-005 에서, 판 3(노드 설정)은 SPEC-006 에서, 판 4(확장 방식)는 SPEC-008 에서 더했다
    expect(Object.keys(saved)).toEqual(['version', 'name', 'duration', 'elements', 'connections'])
  })

  it('AC-7 판 번호가 1·2·3·4 가 아니면 읽지 않는다', () => {
    const result = parseArchitecture(withChange((saved) => (saved.version = 5)))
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

  it('AC-35 name 이 없는 파일은 이름 없음(null)으로 읽는다', () => {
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
    expect(failureCodeOf(withChange((saved) => (saved.version = 5)))).toBe('newerVersion')
    expect(failureCodeOf(withChange((saved) => (saved.version = 4.5)))).toBe('newerVersion')
  })

  it('AC-34 판 번호가 수이지만 더 크지 않고 1·2·3·4 도 아니면 실패의 종류는 otherVersion 이다', () => {
    expect(failureCodeOf(withChange((saved) => (saved.version = 0)))).toBe('otherVersion')
    expect(failureCodeOf(withChange((saved) => (saved.version = -1)))).toBe('otherVersion')
    expect(failureCodeOf(withChange((saved) => (saved.version = 1.5)))).toBe('otherVersion')
    expect(failureCodeOf(withChange((saved) => (saved.version = 3.5)))).toBe('otherVersion')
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

describe('SPEC-005 부하 테스트 모양 — 저장 형식의 모양과 시험 길이', () => {
  const SPIKE: Architecture = {
    ...ARCHITECTURE,
    duration: 600,
    elements: ARCHITECTURE.elements.map((element) =>
      element.kind === 'source' ? { ...element, settings: { ...element.settings, shape: 'spike' } } : element,
    ),
  }

  it('AC-38 쓴 글자에 모양·길이가 들어 있으며, 다시 읽으면 같은 값이다', () => {
    const text = serializeArchitecture(SPIKE, NAME)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(4)
    expect(saved.duration).toBe(600)
    expect(saved.elements[0].settings).toEqual({ requestsPerSecond: 500, shape: 'spike' })
    expect(parseArchitecture(text)).toEqual({ ok: true, name: NAME, architecture: SPIKE })
  })

  it('SPEC-008 AC-31 모양 "몰아서"(burst)와 큐 기준의 0개까지가 든 "쉬다가 깨어나는 워커"도 판 4 로 쓰고 다시 읽으면 같은 값이다', () => {
    const { name, architecture } = exampleById('idleWorker')
    const text = serializeArchitecture(architecture, name)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(4)
    expect(saved.elements[0].settings).toEqual({ requestsPerSecond: 300, shape: 'burst' })
    expect(parseArchitecture(text)).toEqual({ ok: true, name, architecture })
  })

  it('AC-39 v0.1.0 이 쓴 판 1 의 글자를 읽으면 모양은 일정, 길이는 5분이고 나머지는 그대로다', () => {
    const read = parseArchitecture(V1_API_DB_TEXT)
    if (!read.ok) throw new Error('읽지 못했다')
    expect(read.name).toBe('API 서버 + DB')
    expect(read.architecture.duration).toBe(300)
    expect(read.architecture.elements[0].settings).toEqual({ requestsPerSecond: 200, shape: 'flat' })
    expect(read.architecture).toEqual(exampleById('apiDb').architecture)
  })

  it('AC-39 판 1 에 모양·길이가 들어 있어도 보지 않는다(판 1 에는 없던 필드다)', () => {
    const saved = JSON.parse(V1_API_DB_TEXT)
    saved.duration = 7
    saved.elements[0].settings.shape = 'spike'
    const read = parseArchitecture(JSON.stringify(saved))
    expect(read.ok && read.architecture).toEqual(exampleById('apiDb').architecture)
  })

  it('판 1 의 모양이 다르면(목록이 아닌 요소, 설정이 없는 발생원) 던지지 않고 wrongShape 이다', () => {
    expect(failureCodeOf(JSON.stringify({ version: 1, elements: 3, connections: [] }))).toBe('wrongShape')
    expect(failureCodeOf(JSON.stringify({ version: 1, elements: [null, { id: 'a', kind: 'source', product: 'user' }], connections: [] }))).toBe('wrongShape')
  })

  it('판 2 부터는 모양이나 길이가 없으면 wrongShape 이다(판 1 처럼 채우지 않는다)', () => {
    expect(failureCodeOf(withChange((saved) => Reflect.deleteProperty(saved, 'duration')))).toBe('wrongShape')
    expect(failureCodeOf(withChange((saved) => (saved.elements[0].settings = { requestsPerSecond: 500 })))).toBe('wrongShape')
  })

  it('AC-6 넷 밖의 모양은 저장 형식이 아닌 것이 아니라 값의 문제로 알린다', () => {
    const read = parseArchitecture(withChange((saved) => (saved.elements[0].settings = { requestsPerSecond: 500, shape: 'wave' })))
    expect(read).toMatchObject({
      ok: false,
      code: 'invalid',
      problems: [{ code: 'unknownShape', target: 'element', id: 'user', field: 'shape' }],
    })
  })
})

describe('SPEC-006 클러스터 펼쳐 보기 — 저장 형식의 노드 설정', () => {
  const DEFAULT_NODES = PRODUCTS.eks.settings.nodes

  const nodesOf = (text: string, id: string): NodeSettings | null => computeOf(text, id).nodes

  it('AC-35 쓴 글자는 노드 설정이 들어 있으며(Lambda 는 null), 다시 읽으면 같은 값이다', () => {
    const nodes: NodeSettings = { ...DEFAULT_NODES, podsPerNode: 8, min: 2, max: 20, startupTime: 45 }
    const edited: Architecture = {
      ...ARCHITECTURE,
      elements: ARCHITECTURE.elements.map((element) =>
        element.kind === 'compute' && element.product === 'eks' ? { ...element, settings: { ...element.settings, nodes } } : element,
      ),
    }
    const text = serializeArchitecture(edited, NAME)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(4)
    expect(saved.elements[2].settings.nodes).toEqual(nodes)
    expect(saved.elements[6].settings.nodes).toBeNull()
    expect(parseArchitecture(text)).toEqual({ ok: true, name: NAME, architecture: edited })
  })

  it('AC-36 v0.1.0 이 쓴 판 1 의 글자를 읽으면 EKS 컴퓨트에 노드 기본값이 들어 있다', () => {
    expect(nodesOf(V1_API_DB_TEXT, 'api')).toEqual(DEFAULT_NODES)
  })

  it.each(OLD_EXAMPLES)('AC-36 SPEC-005 가 쓴 판 2 의 "$name" 을 읽으면 노드 기본값이 든 그 예시와 같다', ({ id, name }) => {
    expect(JSON.parse(V2_EXAMPLE_TEXTS[id]).version).toBe(2)
    expect(parseArchitecture(V2_EXAMPLE_TEXTS[id])).toEqual({ ok: true, name, architecture: exampleInV2(id).architecture })
  })

  it('AC-36 판 1·2 에 노드 설정이 들어 있어도 보지 않는다(판 3 전에는 없던 필드다)', () => {
    const nodes = { podsPerNode: 9, min: 9, max: 9, startupTime: 9 }
    expect(nodesOf(withSettings(V1_API_DB_TEXT, 'api', { nodes }), 'api')).toEqual(DEFAULT_NODES)
    expect(nodesOf(withSettings(V2_EXAMPLE_TEXTS.asyncQueue, 'api', { nodes }), 'api')).toEqual(DEFAULT_NODES)
    expect(nodesOf(withSettings(V2_EXAMPLE_TEXTS.asyncQueue, 'worker', { nodes }), 'worker')).toBeNull()
  })

  const AUTOSCALE = { enabled: false, min: 2, max: 30, targetUtilization: 0.7, interval: 15, startupTime: 30 }

  // [무엇이, 바꾼 설정값, 파드(큰 쪽), 노드 최대]
  it.each([
    ['개수 60', { count: 60 }, 60, 15],
    ['파드 최대 60(자동 확장 끔)', { autoscale: { ...AUTOSCALE, max: 60 } }, 60, 15],
    ['파드 최대 60(자동 확장 켬)', { autoscale: { ...AUTOSCALE, enabled: true, max: 60 } }, 60, 15],
    ['개수 40(딱 들어감)', { count: 40 }, 40, 10],
    ['개수 41(하나 넘침)', { count: 41 }, 41, 11],
    ['개수 400(범위 끝)', { count: 400 }, 400, 100],
  ])('AC-37 앞 판의 EKS 가 %s 이면 노드 최대가 다 들어갈 만큼이다', (_, change, pods, max) => {
    for (const text of [V1_API_DB_TEXT, V2_EXAMPLE_TEXTS.apiDb]) {
      const nodes = nodesOf(withSettings(text, 'api', change), 'api')
      expect(nodes).toEqual({ ...DEFAULT_NODES, max })
      expect(max * 4).toBeGreaterThanOrEqual(pods)
    }
  })

  it('AC-37 앞 판의 파드가 400개를 넘으면 노드 최대는 범위의 끝 100 에서 멈춘다(검사를 통과한다)', () => {
    const text = withSettings(V2_EXAMPLE_TEXTS.apiDb, 'api', { count: 500 })
    expect(nodesOf(text, 'api')).toEqual({ ...DEFAULT_NODES, max: 100 })
    const read = parseArchitecture(text)
    expect(read.ok && validateArchitecture(read.architecture)).toEqual([])
  })

  it('판 3 부터는 파드가 많아도 노드 최대를 올리지 않고 쓴 값 그대로 읽는다', () => {
    expect(nodesOf(withSettings(serializeArchitecture(ARCHITECTURE, NAME), 'api', { count: 60 }), 'api')).toEqual(DEFAULT_NODES)
  })

  it('판 3 부터는 EKS 에 노드 설정이 없거나 null 이면, Lambda 에 null 이 아닌 값이 있거나 빠졌으면 wrongShape 이다', () => {
    const text = serializeArchitecture(ARCHITECTURE, NAME)
    expect(failureCodeOf(withSettings(text, 'api', { nodes: undefined }))).toBe('wrongShape')
    expect(failureCodeOf(withSettings(text, 'api', { nodes: null }))).toBe('wrongShape')
    expect(failureCodeOf(withSettings(text, 'worker', { nodes: DEFAULT_NODES }))).toBe('wrongShape')
    expect(failureCodeOf(withSettings(text, 'worker', { nodes: undefined }))).toBe('wrongShape')
  })

  it('판 3 부터는 노드 설정 안에 빠진 필드가 있으면 어디가 빠졌는지 실패로 돌려준다', () => {
    const nodes = { ...DEFAULT_NODES, startupTime: undefined }
    const read = parseArchitecture(withSettings(serializeArchitecture(ARCHITECTURE, NAME), 'api', { nodes }))
    expect(read).toMatchObject({ ok: false, code: 'wrongShape', errors: ['elements[2].settings.nodes.startupTime: 수가 아니다'] })
  })

  it('판 1·2 의 모양이 다르면(설정이 없는 컴퓨트, 모르는 제품) 던지지 않고 wrongShape 이다', () => {
    for (const element of [{ id: 'a', kind: 'compute', product: 'eks' }, { id: 'a', kind: 'compute', product: 'nginx', settings: {} }]) {
      expect(failureCodeOf(JSON.stringify({ version: 2, duration: 300, elements: [element], connections: [] }))).toBe('wrongShape')
    }
  })
})

describe('SPEC-008 확장 방식 설정 — 저장 형식 판 4', () => {
  // 방식 둘과 새 값 모두 기본값과 다르게 고친 자동 확장·노드
  const AUTOSCALE: AutoscaleSettings = {
    enabled: true,
    method: 'queue',
    min: 0,
    max: 12,
    targetUtilization: 0.6,
    perPod: 20,
    interval: 10,
    wakeInterval: 45,
    step: 'one',
    scaleDownWait: 120,
    startupTime: 5,
  }
  const NODES: NodeSettings = { method: 'clusterAutoscaler', podsPerNode: 8, min: 2, max: 20, callInterval: 12, startupTime: 150, emptyWait: 90 }

  // 판 4 에서 새로 생긴 값의 기본값
  const NEW_AUTOSCALE = { method: 'utilization', perPod: 5, wakeInterval: 30, step: 'double', scaleDownWait: 300 }
  const NEW_NODES = { method: 'karpenter', callInterval: 1, emptyWait: 0 }

  const V4_TEXT = serializeArchitecture(ARCHITECTURE, NAME)

  it('AC-28 쓴 글자는 판 4 이고 방식과 새 값이 들어 있으며, 다시 읽으면 같은 값이다', () => {
    const edited: Architecture = {
      ...ARCHITECTURE,
      elements: ARCHITECTURE.elements.map((element) =>
        element.kind === 'compute' && element.product === 'eks'
          ? { ...element, settings: { ...element.settings, autoscale: AUTOSCALE, nodes: NODES } }
          : element,
      ),
    }
    const text = serializeArchitecture(edited, NAME)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(4)
    expect(saved.elements[2].settings).toMatchObject({ autoscale: AUTOSCALE, nodes: NODES })
    expect(parseArchitecture(text)).toEqual({ ok: true, name: NAME, architecture: edited })
  })

  it.each(OLD_EXAMPLES)('AC-29 SPEC-006 이 쓴 판 3 의 "$name" 을 읽으면 사용률 기준·Karpenter 의 기본값이 든 그 예시와 같다', ({ id, name, architecture }) => {
    expect(JSON.parse(V3_EXAMPLE_TEXTS[id]).version).toBe(3)
    expect(parseArchitecture(V3_EXAMPLE_TEXTS[id])).toEqual({ ok: true, name, architecture })
    expect(computeOf(V3_EXAMPLE_TEXTS[id], 'api')).toMatchObject({ autoscale: NEW_AUTOSCALE, nodes: NEW_NODES })
  })

  it('AC-29 판 1·2 로 쓴 글자에도 사용률 기준·Karpenter 와 그 기본값이 든다', () => {
    for (const text of [V1_API_DB_TEXT, V2_EXAMPLE_TEXTS.apiDb]) {
      expect(computeOf(text, 'api')).toMatchObject({ autoscale: NEW_AUTOSCALE, nodes: NEW_NODES })
    }
  })

  it('AC-29 판 1·2·3 에서 고친 자동 확장의 값은 그대로다', () => {
    const autoscale = { enabled: true, min: 3, max: 24, targetUtilization: 0.55, interval: 20, startupTime: 12.5 }
    for (const text of [V1_API_DB_TEXT, V2_EXAMPLE_TEXTS.apiDb, V3_EXAMPLE_TEXTS.apiDb]) {
      expect(computeOf(withSettings(text, 'api', { autoscale }), 'api').autoscale).toEqual({ ...autoscale, ...NEW_AUTOSCALE })
    }
  })

  it('AC-29 판 3 의 Lambda 는 자동 확장도 노드도 없는(null) 그대로다', () => {
    expect(computeOf(V3_EXAMPLE_TEXTS.asyncQueue, 'worker')).toMatchObject({ autoscale: null, nodes: null })
  })

  it('판 3 에 방식과 새 값이 들어 있어도 보지 않는다(판 4 전에는 없던 필드다)', () => {
    const oldAutoscale = { ...AUTOSCALE, min: 2 }
    const { autoscale, nodes } = computeOf(withSettings(V3_EXAMPLE_TEXTS.apiDb, 'api', { autoscale: oldAutoscale, nodes: NODES }), 'api')
    expect(autoscale).toEqual({ ...oldAutoscale, ...NEW_AUTOSCALE })
    expect(nodes).toEqual({ ...NODES, ...NEW_NODES })
  })

  // 앞 판은 파드 최소 0 을 받았다. 그대로 옮기면 새 검사(podMinZero)에 걸려 저장된 것이 열리지 않는다
  it.each([
    [30, 30],
    [0, 1],
  ])('앞 판의 파드 최소 0(파드 최대 %d)은 1 로 올려 열리고 파드 최대는 %d 이다', (max, expectedMax) => {
    for (const source of [V1_API_DB_TEXT, V2_EXAMPLE_TEXTS.apiDb, V3_EXAMPLE_TEXTS.apiDb]) {
      const text = withSettings(source, 'api', {
        autoscale: { enabled: true, min: 0, max, targetUtilization: 0.7, interval: 15, startupTime: 30 },
      })
      expect(computeOf(text, 'api').autoscale).toMatchObject({ min: 1, max: expectedMax })
      const read = parseArchitecture(text)
      expect(read.ok && validateArchitecture(read.architecture)).toEqual([])
    }
  })

  it.each([
    ['autoscale', 'method', 'cron'],
    ['autoscale', 'step', 'triple'],
    ['nodes', 'method', 'utilization'],
    ['autoscale', 'method', undefined],
    ['autoscale', 'perPod', undefined],
    ['autoscale', 'wakeInterval', undefined],
    ['autoscale', 'step', undefined],
    ['autoscale', 'scaleDownWait', undefined],
    ['nodes', 'method', undefined],
    ['nodes', 'callInterval', undefined],
    ['nodes', 'emptyWait', undefined],
  ])('판 4 의 %s.%s 가 %s 이면 채우지 않고 그 자리와 함께 wrongShape 이다', (part, key, value) => {
    const settings: Record<string, object> = { autoscale: AUTOSCALE, nodes: NODES }
    const text = withSettings(V4_TEXT, 'api', { [part]: { ...settings[part], [key]: value } })
    const read = parseArchitecture(text)
    expect(read).toMatchObject({ ok: false, code: 'wrongShape' })
    expect(!read.ok && read.errors).toEqual([expect.stringContaining(`elements[2].settings.${part}.${key}: `)])
  })

  it('판 5 는 더 새 판이다', () => {
    expect(failureCodeOf(withChange((saved) => (saved.version = 5)))).toBe('newerVersion')
  })
})

// 저장된 글자에서 요소 하나의 설정값을 바꾼다
function withSettings(text: string, id: string, change: Record<string, unknown>): string {
  const saved: { elements: { id: string; settings: Record<string, unknown> }[] } = JSON.parse(text)
  const elements = saved.elements.map((element) => (element.id === id ? { ...element, settings: { ...element.settings, ...change } } : element))
  return JSON.stringify({ ...saved, elements })
}

function computeOf(text: string, id: string): ComputeSettings {
  const read = parseArchitecture(text)
  if (!read.ok) throw new Error(read.errors.join('\n'))
  const element = read.architecture.elements.find((candidate) => candidate.id === id)
  if (element?.kind !== 'compute') throw new Error(`${id} 는 컴퓨트가 아니다`)
  return element.settings
}

// 객체면 필드 순서를 뒤집은 새 객체(맨 위의 판 번호·이름도 뒤로 간다)
function reversedKeys(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).reverse())
}

function failureCodeOf(text: string): ParseFailureCode | 'invalid' | 'ok' {
  const result = parseArchitecture(text)
  return result.ok ? 'ok' : result.code
}
