// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, firstRegionOf, type Architecture, type AutoscaleSettings, type ComputeSettings, type NodeSettings, type RolloutSettings } from './architecture'
import { FORMAT_VERSION, parseArchitecture, serializeArchitecture, type ParseFailureCode } from './format'
import { BASELINE_ARCHITECTURE } from './baseline'
import { BLANK_ARCHITECTURE, exampleById, EXAMPLES, type Example } from './examples'
import { createElement, DEFAULT_CLUSTER, DEFAULT_REQUESTS, isDeployment, seoulOnly } from './products'
import { emptyRoomOf, fitOf, roomAfter } from './room'
import { validateArchitecture } from './validate'
import { V1_API_DB_TEXT } from '../test/savedV1'
import { exampleBeforeFrames } from '../test/examplesBeforeFrames'
import { exampleInV2, OLD_EXAMPLES } from '../test/examplesInV2'
import { V5_EXAMPLES } from '../test/examplesInV5'
import { V2_EXAMPLE_TEXTS } from '../test/savedV2'
import { V6_EXAMPLE_TEXTS } from '../test/savedV6'
import { V3_EXAMPLE_TEXTS } from '../test/savedV3'
import { V4_EXAMPLE_TEXTS } from '../test/savedV4'
import { V5_EXAMPLE_TEXTS, v5TextWith } from '../test/savedV5'
import { exampleBeforeLifecycle } from '../test/examplesBeforeLifecycle'
import { V7_CURRENT_RUN, V7_STORED_CURRENT, V7_STORED_KEPT } from '../test/savedV7'
import { V8_CURRENT_RUN, V8_STORED_CURRENT, V8_STORED_KEPT } from '../test/savedV8'
import { recordRun, recordSources } from '../test/recordRun'
import { memoryStorage } from '../test/storage'
import { documentFromExample } from '../workspace/document'
import { CURRENT_KEY, KEPT_KEY, loadWorkspace, saveWorkspace } from '../workspace/storage'
import { DEFAULT_HEALTH_CHECK } from './failover'
import { readResult } from './step'
import { connect, dns, ONE_SECOND, run } from './testing'

// 종류 일곱 개가 다 들어간 아키텍처. 기본값에서 바꾼 연결도 하나 둔다
const ARCHITECTURE: Architecture = {
  duration: 300,
  regions: seoulOnly(),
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

  it('AC-7 내보낸 JSON 의 판 번호가 11 이다', () => {
    const saved = JSON.parse(serializeArchitecture(ARCHITECTURE, NAME))
    expect(saved.version).toBe(11)
    // 이름(name)은 SPEC-004 에서, 시험 길이(duration)와 판 2 는 SPEC-005 에서, 판 3(노드 설정)은 SPEC-006 에서, 판 4(확장 방식)는 SPEC-008 에서, 판 5(클러스터)는 SPEC-010 에서, 판 6(요청량·인스턴스 종류)은 SPEC-012 에서, 판 7(리전)은 SPEC-018 에서, 판 8(Route 53 과 연결의 가중치·주)은 SPEC-019 에서, 판 9(리전의 장애와 상태 확인)는 SPEC-020 에서, 판 10(파드의 한살이)은 SPEC-022 에서, 판 11(배포)은 SPEC-024 에서 더했다
    expect(Object.keys(saved)).toEqual(['version', 'name', 'duration', 'regions', 'elements', 'connections'])
  })

  it('AC-7 판 번호가 1~11 이 아니면 읽지 않는다', () => {
    const result = parseArchitecture(withChange((saved) => (saved.version = 12)))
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
    expect(failureCodeOf(withChange((saved) => (saved.version = 12)))).toBe('newerVersion')
    expect(failureCodeOf(withChange((saved) => (saved.version = 11.5)))).toBe('newerVersion')
  })

  it('AC-34 판 번호가 수이지만 더 크지 않고 1~11 도 아니면 실패의 종류는 otherVersion 이다', () => {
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
    regions: seoulOnly(),
    elements: ARCHITECTURE.elements.map((element) =>
      element.kind === 'source' ? { ...element, settings: { ...element.settings, shape: 'spike' } } : element,
    ),
  }

  it('AC-38 쓴 글자에 모양·길이가 들어 있으며, 다시 읽으면 같은 값이다', () => {
    const text = serializeArchitecture(SPIKE, NAME)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(11)
    expect(saved.duration).toBe(600)
    expect(saved.elements[0].settings).toEqual({ requestsPerSecond: 500, shape: 'spike', location: 'korea' })
    expect(parseArchitecture(text)).toEqual({ ok: true, name: NAME, architecture: SPIKE })
  })

  it('SPEC-008 AC-31 모양 "몰아서"(burst)와 큐 기준의 0개까지가 든 "쉬다가 깨어나는 워커"도 지금 판으로 쓰고 다시 읽으면 같은 값이다', () => {
    const { name, architecture } = exampleById('idleWorker')
    const text = serializeArchitecture(architecture, name)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(11)
    expect(saved.elements[0].settings).toEqual({ requestsPerSecond: 300, shape: 'burst', location: 'korea' })
    expect(parseArchitecture(text)).toEqual({ ok: true, name, architecture })
  })

  it('AC-39 v0.1.0 이 쓴 판 1 의 글자를 읽으면 모양은 일정, 길이는 5분이고 나머지는 그대로다', () => {
    const read = parseArchitecture(V1_API_DB_TEXT)
    if (!read.ok) throw new Error('읽지 못했다')
    expect(read.name).toBe('API 서버 + DB')
    expect(read.architecture.duration).toBe(300)
    expect(read.architecture.elements[0].settings).toEqual({ requestsPerSecond: 200, shape: 'flat', location: 'korea' })
    expect(read.architecture).toEqual(exampleBeforeFrames('apiDb').architecture)
  })

  it('AC-39 판 1 에 모양·길이가 들어 있어도 보지 않는다(판 1 에는 없던 필드다)', () => {
    const saved = JSON.parse(V1_API_DB_TEXT)
    saved.duration = 7
    saved.elements[0].settings.shape = 'spike'
    const read = parseArchitecture(JSON.stringify(saved))
    expect(read.ok && read.architecture).toEqual(exampleBeforeFrames('apiDb').architecture)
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
    const read = parseArchitecture(withChange((saved) => (saved.elements[0].settings = { requestsPerSecond: 500, shape: 'wave', location: 'korea' })))
    expect(read).toMatchObject({
      ok: false,
      code: 'invalid',
      problems: [{ code: 'unknownShape', target: 'element', id: 'user', field: 'shape' }],
    })
  })
})

describe('SPEC-006 클러스터 펼쳐 보기 — 저장 형식의 노드 설정', () => {
  const DEFAULT_NODES = DEFAULT_CLUSTER.nodes

  const nodesOf = (text: string): NodeSettings => firstRegionOf(architectureIn(text)).cluster.nodes

  it('AC-35·SPEC-010 AC-37 쓴 글자는 지금 판이고 리전마다 클러스터의 노드 설정이 들어 있으며(컴퓨트에는 없다), 다시 읽으면 같은 값이다', () => {
    const nodes: NodeSettings = { ...DEFAULT_NODES, instanceType: 'r7g.large', min: 2, max: 20, startupTime: 45 }
    const edited: Architecture = { ...ARCHITECTURE, regions: seoulOnly({ nodes }) }
    const text = serializeArchitecture(edited, NAME)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(11)
    expect(saved.regions).toEqual(seoulOnly({ nodes }))
    for (const index of [2, 6]) expect(saved.elements[index].settings).not.toHaveProperty('nodes')
    expect(parseArchitecture(text)).toEqual({ ok: true, name: NAME, architecture: edited })
  })

  it('AC-36 v0.1.0 이 쓴 판 1 의 글자를 읽으면 클러스터에 노드 기본값이 들어 있다', () => {
    expect(nodesOf(V1_API_DB_TEXT)).toEqual(DEFAULT_NODES)
  })

  it.each(OLD_EXAMPLES)('AC-36 SPEC-005 가 쓴 판 2 의 "$name" 을 읽으면 노드 기본값이 든 그 예시와 같다', ({ id, name }) => {
    expect(JSON.parse(V2_EXAMPLE_TEXTS[id]).version).toBe(2)
    expect(parseArchitecture(V2_EXAMPLE_TEXTS[id])).toEqual({ ok: true, name, architecture: exampleInV2(id).architecture })
  })

  it('AC-36 판 1·2 에 노드 설정이 들어 있어도 보지 않는다(판 3 전에는 없던 필드다)', () => {
    const nodes = { podsPerNode: 9, min: 9, max: 9, startupTime: 9 }
    expect(nodesOf(withSettings(V1_API_DB_TEXT, 'api', { nodes }))).toEqual(DEFAULT_NODES)
    expect(nodesOf(withSettings(V2_EXAMPLE_TEXTS.asyncQueue, 'api', { nodes }))).toEqual(DEFAULT_NODES)
    expect(nodesOf(withSettings(V2_EXAMPLE_TEXTS.asyncQueue, 'worker', { nodes }))).toEqual(DEFAULT_NODES)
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
      const nodes = nodesOf(withSettings(text, 'api', change))
      expect(nodes).toEqual({ ...DEFAULT_NODES, max })
      expect(max * 4).toBeGreaterThanOrEqual(pods)
    }
  })

  it('AC-37 앞 판의 파드가 400개를 넘으면 노드 최대는 범위의 끝 100 에서 멈춘다(검사를 통과한다)', () => {
    const text = withSettings(V2_EXAMPLE_TEXTS.apiDb, 'api', { count: 500 })
    expect(nodesOf(text)).toEqual({ ...DEFAULT_NODES, max: 100 })
    const read = parseArchitecture(text)
    expect(read.ok && validateArchitecture(read.architecture)).toEqual([])
  })

  // 판 3·4 는 노드 설정이 컴퓨트에 있던 판이다. 읽을 때 클러스터 하나로 합쳐진다(SPEC-010)
  it('판 3 부터는 파드가 많아도 노드 최대를 올리지 않고 쓴 값 그대로 읽는다', () => {
    for (const text of [V3_EXAMPLE_TEXTS.apiDb, V4_EXAMPLE_TEXTS.apiDb]) expect(nodesOf(withSettings(text, 'api', { count: 60 }))).toEqual(DEFAULT_NODES)
  })

  it('판 3·4 의 EKS 에 노드 설정이 없거나 null 이면 wrongShape 이다', () => {
    for (const text of [V3_EXAMPLE_TEXTS.apiDb, V4_EXAMPLE_TEXTS.apiDb]) {
      expect(failureCodeOf(withSettings(text, 'api', { nodes: undefined }))).toBe('wrongShape')
      expect(failureCodeOf(withSettings(text, 'api', { nodes: null }))).toBe('wrongShape')
    }
  })

  it('판 3·4 의 노드 설정 안에 빠진 필드가 있으면 어디가 빠졌는지 실패로 돌려준다', () => {
    const nodes = { ...DEFAULT_NODES, podsPerNode: 4, startupTime: undefined }
    for (const text of [V3_EXAMPLE_TEXTS.apiDb, V4_EXAMPLE_TEXTS.apiDb]) {
      expect(parseArchitecture(withSettings(text, 'api', { nodes }))).toMatchObject({ ok: false, code: 'wrongShape', errors: ['regions[0].cluster.nodes.startupTime: 수가 아니다'] })
    }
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
    readyTime: 4,
    terminationTime: 3,
  }
  const NODES: NodeSettings = { method: 'clusterAutoscaler', instanceType: 'm7g.large', min: 2, max: 20, callInterval: 12, startupTime: 150, emptyWait: 90 }
  // 판 5 까지의 모양: 인스턴스 종류 대신 노드당 파드 수
  const OLD_NODES = { method: 'clusterAutoscaler', podsPerNode: 8, min: 2, max: 20, callInterval: 12, startupTime: 150, emptyWait: 90 }

  // 판 4 에서 새로 생긴 값의 기본값
  const NEW_AUTOSCALE = { method: 'utilization', perPod: 5, wakeInterval: 30, step: 'double', scaleDownWait: 300 }
  const NEW_NODES = { method: 'karpenter', callInterval: 1, emptyWait: 0 }
  const NO_WAITS = { readyTime: 0, terminationTime: 0 } // 판 10 에서 새로 생긴 값(SPEC-022)

  it('AC-28 쓴 글자에 방식과 새 값이 들어 있으며, 다시 읽으면 같은 값이다', () => {
    const edited: Architecture = {
      ...ARCHITECTURE,
      regions: seoulOnly({ nodes: NODES }),
      elements: ARCHITECTURE.elements.map((element) => (isDeployment(element) ? { ...element, settings: { ...element.settings, autoscale: AUTOSCALE } } : element)),
    }
    const text = serializeArchitecture(edited, NAME)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(11)
    expect(saved.elements[2].settings).toMatchObject({ autoscale: AUTOSCALE })
    expect(saved.regions).toEqual(seoulOnly({ nodes: NODES }))
    expect(parseArchitecture(text)).toEqual({ ok: true, name: NAME, architecture: edited })
  })

  it.each(OLD_EXAMPLES)('AC-29 SPEC-006 이 쓴 판 3 의 "$name" 을 읽으면 사용률 기준·Karpenter 의 기본값이 든 그 예시와 같다', ({ id, name, architecture }) => {
    expect(JSON.parse(V3_EXAMPLE_TEXTS[id]).version).toBe(3)
    expect(parseArchitecture(V3_EXAMPLE_TEXTS[id])).toEqual({ ok: true, name, architecture })
    expect(computeOf(V3_EXAMPLE_TEXTS[id], 'api')).toMatchObject({ autoscale: NEW_AUTOSCALE })
    expect(firstRegionOf(architectureIn(V3_EXAMPLE_TEXTS[id])).cluster.nodes).toMatchObject(NEW_NODES)
  })

  it('AC-29 판 1·2 로 쓴 글자에도 사용률 기준·Karpenter 와 그 기본값이 든다', () => {
    for (const text of [V1_API_DB_TEXT, V2_EXAMPLE_TEXTS.apiDb]) {
      expect(computeOf(text, 'api')).toMatchObject({ autoscale: NEW_AUTOSCALE })
      expect(firstRegionOf(architectureIn(text)).cluster.nodes).toMatchObject(NEW_NODES)
    }
  })

  it('AC-29 판 1·2·3 에서 고친 자동 확장의 값은 그대로다', () => {
    const autoscale = { enabled: true, min: 3, max: 24, targetUtilization: 0.55, interval: 20, startupTime: 12.5 }
    for (const text of [V1_API_DB_TEXT, V2_EXAMPLE_TEXTS.apiDb, V3_EXAMPLE_TEXTS.apiDb]) {
      expect(computeOf(withSettings(text, 'api', { autoscale }), 'api').autoscale).toEqual({ ...autoscale, ...NEW_AUTOSCALE, ...NO_WAITS })
    }
  })

  it('AC-29 판 3 의 Lambda 는 자동 확장이 없는(null) 그대로다', () => {
    expect(computeOf(V3_EXAMPLE_TEXTS.asyncQueue, 'worker')).toEqual({ count: 30, concurrency: 1, workTime: 0, requests: { cpu: 450, memory: 1024 }, autoscale: null, rollout: null })
  })

  it('판 3 에 방식과 새 값이 들어 있어도 보지 않는다(판 4 전에는 없던 필드다)', () => {
    const oldAutoscale = { ...AUTOSCALE, min: 2 }
    const text = withSettings(V3_EXAMPLE_TEXTS.apiDb, 'api', { autoscale: oldAutoscale, nodes: OLD_NODES })
    expect(computeOf(text, 'api').autoscale).toEqual({ ...oldAutoscale, ...NEW_AUTOSCALE, ...NO_WAITS })
    expect(firstRegionOf(architectureIn(text)).cluster.nodes).toEqual({ ...NODES, ...NEW_NODES })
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
    const settings: Record<string, object> = { autoscale: AUTOSCALE, nodes: OLD_NODES }
    const text = withSettings(V4_EXAMPLE_TEXTS.asyncQueue, 'api', { [part]: { ...settings[part], [key]: value } })
    const read = parseArchitecture(text)
    expect(read).toMatchObject({ ok: false, code: 'wrongShape' })
    // 노드 설정은 클러스터로 합쳐진 뒤에 읽는다(SPEC-010)
    const place = part === 'nodes' ? 'regions[0].cluster.nodes' : 'elements[2].settings.autoscale'
    expect(!read.ok && read.errors).toEqual([expect.stringContaining(`${place}.${key}: `)])
  })
})

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — 저장 형식 판 5', () => {
  const NODES: NodeSettings = { method: 'clusterAutoscaler', instanceType: 'm7g.large', min: 2, max: 12, callInterval: 20, startupTime: 90, emptyWait: 300 }
  const OTHER: NodeSettings = { ...DEFAULT_CLUSTER.nodes, instanceType: 'm7g.xlarge', min: 3, max: 7 }
  // 그때의 모양으로. 노드 하나에 여섯이면 m7g.large, 서른이면 m7g.xlarge 로 열린다(SPEC-012)
  const oldOf = ({ instanceType, ...rest }: NodeSettings) => ({ ...rest, podsPerNode: instanceType === 'm7g.large' ? 6 : 30 })
  // 판 4 의 "쉬다가 깨어나는 워커"(EKS 둘: api, worker)에서 노드 설정을 바꾼 글자
  const twoIn = (api: unknown, worker: unknown) => withSettings(withSettings(V4_EXAMPLE_TEXTS.idleWorker, 'api', { nodes: api }), 'worker', { nodes: worker })
  const nodesOf = (text: string) => firstRegionOf(architectureIn(text)).cluster.nodes

  it('AC-37 판 4 의 EKS 컴퓨트가 둘이면 노드 최대는 더하고 나머지는 요소 목록에서 첫 EKS 컴퓨트의 값이다', () => {
    expect(nodesOf(twoIn(oldOf(NODES), oldOf(OTHER)))).toEqual({ ...NODES, max: 19 })
    expect(nodesOf(twoIn(oldOf(OTHER), oldOf(NODES)))).toEqual({ ...OTHER, max: 19 })
  })

  it('AC-37 더한 노드 최대는 범위의 끝 100 에서 멈춘다', () => {
    expect(nodesOf(twoIn(oldOf({ ...NODES, max: 60 }), oldOf({ ...OTHER, max: 60 })))).toEqual({ ...NODES, max: 100 })
  })

  it('AC-37 EKS 컴퓨트가 하나면 그 값 그대로이고, 없으면 기본값이다', () => {
    expect(nodesOf(withSettings(V4_EXAMPLE_TEXTS.asyncQueue, 'api', { nodes: oldOf(NODES) }))).toEqual(NODES)
    expect(nodesOf(JSON.stringify({ version: 4, name: '', duration: 300, elements: [], connections: [] }))).toEqual(DEFAULT_CLUSTER.nodes)
  })

  // v0.2.0 에 있던 예시. 여섯째 "노드를 나눠 쓰는 API 와 워커"는 판 5 부터 있다(#233)
  const V4_EXAMPLES = (['apiDb', 'cachedApi', 'asyncQueue', 'autoscaleApi', 'idleWorker'] as const).map((id) => ({ ...exampleBeforeFrames(id), id }))

  // 그때의 "쉬다가 깨어나는 워커"는 한 줄이었다. 지금은 큐가 클러스터의 틀 밖에 있게 두 줄이다(#233)
  function elementsInV4({ id, architecture }: Example) {
    return id === 'idleWorker' ? architecture.elements.map((element, index) => ({ ...element, x: index * 200, y: 0 })) : architecture.elements
  }

  // 넷은 지금의 그 예시와 같다. 다섯째는 합치는 규칙이 노드 최소 1 을 그대로 두어, 노드 최소가 3 인 지금의 예시와 그것과 자리만 다르다
  it.each(V4_EXAMPLES)('AC-38 v0.2.0 이 쓴 판 4 의 "$name" 이 열리고, 컴퓨트에는 노드 설정이 없다', (example) => {
    const { id, name, architecture } = example
    expect(JSON.parse(V4_EXAMPLE_TEXTS[id]).version).toBe(4)
    const { nodes } = firstRegionOf(architecture).cluster
    expect(parseArchitecture(V4_EXAMPLE_TEXTS[id])).toEqual({ ok: true, name, architecture: { ...architecture, elements: elementsInV4(example), regions: seoulOnly({ nodes: { ...nodes, min: 1 } }) } })
  })

  it.each([
    ['판 1', V1_API_DB_TEXT],
    ['판 2', V2_EXAMPLE_TEXTS.autoscaleApi],
    ['판 3', V3_EXAMPLE_TEXTS.autoscaleApi],
    ['판 4', V4_EXAMPLE_TEXTS.idleWorker],
    ['판 5', V5_EXAMPLE_TEXTS.sharedNodes],
  ])('AC-38 %s 로 쓴 글자를 열어 다시 쓰면 지금 판이고, 다시 읽으면 같은 값이다', (_, old) => {
    const architecture = architectureIn(old)
    expect(validateArchitecture(architecture)).toEqual([])
    const text = serializeArchitecture(architecture, NAME)
    expect(JSON.parse(text).version).toBe(11)
    expect(architectureIn(text)).toEqual(architecture)
  })

  it('판 4 에 클러스터가 들어 있어도 보지 않는다(판 5 전에는 없던 필드다)', () => {
    const saved: object = JSON.parse(twoIn(oldOf(NODES), oldOf(OTHER)))
    expect(nodesOf(JSON.stringify({ ...saved, cluster: { nodes: oldOf(OTHER) } }))).toEqual({ ...NODES, max: 19 })
  })

  it('판 4 의 둘째 EKS 컴퓨트에 노드 설정이 없거나 노드 최대가 수가 아니어도 채우지 않고 wrongShape 이다', () => {
    for (const broken of [undefined, null, { ...oldOf(OTHER), max: '7' }, { ...oldOf(OTHER), max: undefined }]) expect(failureCodeOf(twoIn(oldOf(NODES), broken))).toBe('wrongShape')
  })

  it('지금 판에 클러스터가 없거나 안의 필드가 빠졌으면 어디가 빠졌는지와 함께 wrongShape 이다', () => {
    const [SEOUL] = seoulOnly()
    const saved: object = JSON.parse(serializeArchitecture(ARCHITECTURE, NAME))
    expect(failureCodeOf(JSON.stringify({ ...saved, regions: [{ ...SEOUL, cluster: undefined }] }))).toBe('wrongShape')
    expect(parseArchitecture(JSON.stringify({ ...saved, regions: [{ ...SEOUL, cluster: { nodes: { ...NODES, max: undefined } } }] }))).toMatchObject({
      code: 'wrongShape',
      errors: ['regions[0].cluster.nodes.max: 수가 아니다'],
    })
  })
})

describe('SPEC-012 노드의 크기 — 저장 형식 판 6', () => {
  const ALL = Array.from({ length: 32 }, (_, index) => index + 1)
  const deploymentsIn = ({ elements }: Architecture) => elements.filter(isDeployment)

  it('AC-25 쓴 글자는 지금 판이고 컴퓨트마다 요청량, 클러스터에 인스턴스 종류가 있으며(노드당 파드 수는 없다), 다시 읽으면 같은 값이다', () => {
    const requests = { cpu: 250, memory: 3072 }
    const edited: Architecture = {
      ...ARCHITECTURE,
      regions: seoulOnly({ nodes: { ...DEFAULT_CLUSTER.nodes, instanceType: 'r7g.large' } }),
      elements: ARCHITECTURE.elements.map((element) => (isDeployment(element) ? { ...element, settings: { ...element.settings, requests } } : element)),
    }
    const text = serializeArchitecture(edited, NAME)
    const saved = JSON.parse(text)
    expect(saved.version).toBe(11)
    expect(saved.regions[0].cluster.nodes).toMatchObject({ instanceType: 'r7g.large' })
    expect(saved.regions[0].cluster.nodes).not.toHaveProperty('podsPerNode')
    expect(saved.elements[2].settings.requests).toEqual(requests)
    expect(parseArchitecture(text)).toEqual({ ok: true, name: NAME, architecture: edited })
  })

  it.each(ALL)('AC-25 노드당 파드 수가 %i 이던 판 5 의 문서를 열면 어느 Deployment 든 노드 하나에 그만큼 놓이고, 검사를 통과한다', (podsPerNode) => {
    const architecture = architectureIn(v5TextWith(podsPerNode))
    expect(validateArchitecture(architecture)).toEqual([])
    const { instanceType } = firstRegionOf(architecture).cluster.nodes
    expect(instanceType).toBe(podsPerNode <= 29 ? 'm7g.large' : 'm7g.xlarge')
    const deployments = deploymentsIn(architecture)
    expect(deployments).toHaveLength(2)
    for (const { settings } of deployments) expect(fitOf(emptyRoomOf(instanceType), settings.requests).count).toBe(podsPerNode)
    // 섞여도 같다: 앞의 것이 하나 놓인 노드에 뒤의 것이 나머지만큼 들어간다
    const [first, second] = deployments.map(({ settings }) => settings.requests)
    expect(fitOf(roomAfter(emptyRoomOf(instanceType), first, 1), second).count).toBe(podsPerNode - 1)
  })

  it('AC-25 노드당 파드 수가 기본값 4 면 지금의 기본 요청량으로, 그 밖에는 줄 수 있는 CPU 를 나눈 값(내림)과 256Mi 로 열린다', () => {
    const requestsAt = (podsPerNode: number) => deploymentsIn(architectureIn(v5TextWith(podsPerNode))).map(({ settings }) => settings.requests)
    expect(requestsAt(4)).toEqual([DEFAULT_REQUESTS, DEFAULT_REQUESTS])
    expect(requestsAt(8)).toEqual([{ cpu: 241, memory: 256 }, { cpu: 241, memory: 256 }])
    expect(requestsAt(32)).toEqual([{ cpu: 122, memory: 256 }, { cpu: 122, memory: 256 }])
  })

  it.each(V5_EXAMPLES.map(({ id, name, architecture }) => [name, id, architecture] as const))('AC-26 판 5 가 쓴 "%s"는 지금의 그 예시와 (구성도 틀 전의 자리로) 같은 문서로 열린다', (name, id, architecture) => {
    expect(JSON.parse(V5_EXAMPLE_TEXTS[id]).version).toBe(5)
    expect(parseArchitecture(V5_EXAMPLE_TEXTS[id])).toEqual({ ok: true, name, architecture })
  })

  it.each([undefined, null, '4', 0, 33, 2.5])('판 5 의 노드당 파드 수가 %s 이면(빠졌거나 그때의 범위 밖) 채우지 않고 wrongShape 이다. 인스턴스 종류가 들어 있어도 보지 않는다', (podsPerNode) => {
    const saved: { cluster: { nodes: object } } = JSON.parse(V5_EXAMPLE_TEXTS.apiDb)
    const nodes = { ...saved.cluster.nodes, podsPerNode, instanceType: 'm7g.large' }
    const read = parseArchitecture(JSON.stringify({ ...saved, cluster: { nodes } }))
    expect(read).toMatchObject({ ok: false, code: 'wrongShape' })
    expect(!read.ok && read.errors).toContainEqual(expect.stringContaining('regions[0].cluster.nodes.instanceType: '))
  })

  it.each([
    ['regions[0].cluster.nodes.instanceType', '"m7g.large"', '"m7g.small"'],
    ['elements[2].settings.requests.cpu', '"cpu": 450', '"cpu": "450"'],
    ['elements[2].settings.requests.memory', '"memory": 1024', '"memories": 1024'],
  ])('지금 판의 %s 가 빠졌거나 모르는 값이면 그 자리와 함께 wrongShape 이다', (place, from, to) => {
    const read = parseArchitecture(serializeArchitecture(ARCHITECTURE, NAME).replace(from, to))
    expect(read).toMatchObject({ ok: false, code: 'wrongShape', errors: [expect.stringContaining(`${place}: `)] })
  })
})

// 저장된 글자에서 요소 하나의 설정값을 바꾼다
function withSettings(text: string, id: string, change: Record<string, unknown>): string {
  const saved: { elements: { id: string; settings: Record<string, unknown> }[] } = JSON.parse(text)
  const elements = saved.elements.map((element) => (element.id === id ? { ...element, settings: { ...element.settings, ...change } } : element))
  return JSON.stringify({ ...saved, elements })
}

function architectureIn(text: string): Architecture {
  const read = parseArchitecture(text)
  if (!read.ok) throw new Error(read.errors.join('\n'))
  return read.architecture
}

function computeOf(text: string, id: string): ComputeSettings {
  const element = architectureIn(text).elements.find((candidate) => candidate.id === id)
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

describe('SPEC-018 리전 여럿 — 저장 형식 판 7', () => {
  // 서울과 버지니아. 사용자는 유럽 중부에 있고 DB 와 캐시만 버지니아에 있다
  const TWO: Architecture = {
    ...ARCHITECTURE,
    regions: [...seoulOnly(), { id: 'r9', code: 'us-east-1', cluster: { nodes: { ...DEFAULT_CLUSTER.nodes, instanceType: 'r7g.large', min: 2, max: 7 } } }],
    elements: ARCHITECTURE.elements.map((element) => {
      if (element.kind === 'source') return { ...element, settings: { ...element.settings, location: 'centralEurope' } }
      return element.kind === 'db' || element.kind === 'cache' ? { ...element, region: 'r9' } : element
    }),
  }
  const TWO_TEXT = serializeArchitecture(TWO, NAME)

  it('AC-6 내보낸 파일을 다시 불러오면 리전 · 요소의 리전 · 사용자의 위치 · 리전마다의 클러스터 설정이 그대로다', () => {
    expect(validateArchitecture(TWO)).toEqual([])
    expect(parseArchitecture(serializeArchitecture(TWO, NAME))).toEqual({ ok: true, name: NAME, architecture: TWO })
  })

  it.each([
    ['리전의 목록이 없으면', '"regions"', '"areas"', 'regions: 목록이 아니다'],
    ['모르는 리전의 코드면', '"us-east-1"', '"us-west-2"', 'regions[1].code: '],
    ['틀 안에 드는 요소에 리전이 없으면', '"region": "r0"', '"area": "r0"', '.region: 글자가 아니다'],
    ['모르는 위치면', '"centralEurope"', '"moon"', 'elements[0].settings.location: '],
  ])('%s 그 자리와 함께 wrongShape 이다', (_, from, to, place) => {
    const read = parseArchitecture(TWO_TEXT.replace(from, to))
    expect(read).toMatchObject({ ok: false, code: 'wrongShape' })
    expect(!read.ok && read.errors).toContainEqual(expect.stringContaining(place))
  })

  it('AC-6 앞 판에 리전이나 위치가 들어 있어도 보지 않는다(판 7 전에는 없던 필드다)', () => {
    const old = V6_EXAMPLE_TEXTS.apiDb.replace('"shape": "flat"', '"shape": "flat", "location": "japan"').replace('"elements"', '"regions": [], "elements"')
    expect(architectureIn(old)).toEqual(exampleBeforeLifecycle('apiDb').architecture)
  })
})

describe('SPEC-019 리전에 나누기 — 저장 형식 판 8', () => {
  const SPLIT: Architecture = {
    duration: 300,
    regions: [...seoulOnly(), { id: 'r1', code: 'us-east-1', cluster: DEFAULT_CLUSTER }],
    elements: [
      createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 }),
      { ...dns('dns', { policy: 'failover' }), name: 'Route 53' },
      createElement('alb', { id: 'a', name: 'ALB', x: 400, y: 0 }),
      createElement('alb', { id: 'b', name: 'ALB 2', x: 400, y: 400 }, 'r1'),
    ],
    connections: [connect('user', 'dns'), connect('dns', 'a', { weight: 0 }), connect('dns', 'b', { weight: 255, primary: true })],
  }
  const TEXT = serializeArchitecture(SPLIT, NAME)

  it('AC-9 내보낸 파일을 다시 불러오면 정책과 가중치 · 주가 그대로다', () => {
    expect(validateArchitecture(SPLIT)).toEqual([])
    expect(parseArchitecture(TEXT)).toEqual({ ok: true, name: NAME, architecture: SPLIT })
  })

  it.each([
    ['모르는 정책이면', '"failover"', '"nearest"', 'elements[1].settings.policy: '],
    ['가중치가 없으면', '"weight": 0', '"wait": 0', 'connections[1].weight: 수가 아니다'],
    ['주가 참 · 거짓이 아니면', '"primary": true', '"primary": 1', 'connections[2].primary: 참·거짓이 아니다'],
  ])('%s 그 자리와 함께 wrongShape 이다', (_, from, to, place) => {
    const read = parseArchitecture(TEXT.replace(from, to))
    expect(read).toMatchObject({ ok: false, code: 'wrongShape' })
    expect(!read.ok && read.errors).toContainEqual(expect.stringContaining(place))
  })

  it('판 7 로 브라우저에 저장된 지금 문서와 방금 것이 알림 없이 열리고 연결마다 기본값이 채워지며, 돌린 결과가 앞 판과 같다', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: V7_STORED_CURRENT, [KEPT_KEY]: V7_STORED_KEPT })
    const { workspace, unreadable } = loadWorkspace(storage)
    expect(unreadable).toBe(false)
    expect(workspace.current).toMatchObject({ name: '두 리전', modified: true })
    const { architecture } = workspace.current
    expect(architecture.regions.map(({ code }) => code)).toEqual(['ap-northeast-2', 'us-east-1'])
    expect(architecture.connections[0]).toEqual({ id: 'c1', from: 'user', to: 'alb', share: 1, timeout: 2, retries: 1, weight: 100, primary: false })
    expect({ run: recordRun(architecture, 60), sources: recordSources(architecture, 60) }).toEqual(V7_CURRENT_RUN)
    expect(workspace.kept).toEqual(documentFromExample(exampleBeforeLifecycle('asyncQueue')))

    // 다시 저장하고 읽어도 같다
    saveWorkspace(storage, workspace)
    expect(loadWorkspace(storage)).toEqual({ workspace, unreadable: false })
  })
})

describe('SPEC-020 리전 장애 — 저장 형식 판 9', () => {
  const [SEOUL] = seoulOnly()
  const STRUCK: Architecture = {
    duration: 300,
    regions: [{ ...SEOUL, outage: { start: 60, length: null } }, { id: 'r1', code: 'us-east-1', cluster: DEFAULT_CLUSTER, outage: { start: 0, length: 10 } }, { id: 'r2', code: 'ap-northeast-1', cluster: DEFAULT_CLUSTER }],
    elements: [{ ...dns('dns', { healthCheck: { enabled: false, interval: 10, threshold: 5 } }), name: 'Route 53' }],
    connections: [],
  }
  const TEXT = serializeArchitecture(STRUCK, NAME)

  it('AC-1 내보낸 파일을 다시 불러오면 장애의 시작과 길이("끝까지"도), 상태 확인의 값이 그대로다', () => {
    expect(validateArchitecture(STRUCK)).toEqual([])
    expect(parseArchitecture(TEXT)).toEqual({ ok: true, name: NAME, architecture: STRUCK })
  })

  it('장애를 걸지 않은 리전에는 장애의 자리가 없다', () => {
    const { regions } = JSON.parse(TEXT)
    expect(regions.map((region: object) => 'outage' in region)).toEqual([true, true, false])
  })

  it.each([
    ['장애의 시작이 수가 아니면', '"start": 60', '"start": "60"', 'regions[0].outage.start: 수가 아니다'],
    ['장애의 길이가 수도 "끝까지"도 아니면', '"length": 10', '"length": "end"', 'regions[1].outage.length: 수가 아니다'],
    ['상태 확인이 없으면', '"healthCheck"', '"check"', 'elements[0].settings.healthCheck: 객체가 아니다'],
    ['모르는 간격이면', '"interval": 10', '"interval": 20', 'elements[0].settings.healthCheck.interval: 30·10 가운데 하나가 아니다'],
  ])('%s 그 자리와 함께 wrongShape 이다', (_, from, to, place) => {
    expect(TEXT).toContain(from)
    const read = parseArchitecture(TEXT.replace(from, to))
    expect(read).toMatchObject({ ok: false, code: 'wrongShape' })
    expect(!read.ok && read.errors).toContain(place)
  })

  it('판 8 에 장애나 상태 확인이 들어 있어도 보지 않는다(판 9 전에는 없던 필드다)', () => {
    const read = parseArchitecture(TEXT.replace(`"version": ${FORMAT_VERSION}`, '"version": 8'))
    expect(read).toMatchObject({ ok: true })
    if (!read.ok) return
    expect(read.architecture.regions.some((region) => 'outage' in region)).toBe(false)
    expect(read.architecture.elements[0].settings).toEqual({ policy: 'latency', healthCheck: DEFAULT_HEALTH_CHECK })
  })

  it('판 8 로 브라우저에 저장된 지금 문서와 방금 것이 알림 없이 열리고 상태 확인의 기본값이 채워지며, 돌린 결과가 앞 판과 같다', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: V8_STORED_CURRENT, [KEPT_KEY]: V8_STORED_KEPT })
    const { workspace, unreadable } = loadWorkspace(storage)
    expect(unreadable).toBe(false)
    expect(workspace.current).toMatchObject({ name: '나눈 두 리전', modified: true })
    const { architecture } = workspace.current
    expect(architecture.elements.find(({ id }) => id === 'dns')?.settings).toEqual({ policy: 'weighted', healthCheck: DEFAULT_HEALTH_CHECK })
    expect({ run: recordRun(architecture, 60), sources: recordSources(architecture, 60), routes: readResult(run(architecture, 60 * ONE_SECOND)).routes }).toEqual(V8_CURRENT_RUN)
    expect(workspace.kept).toEqual(documentFromExample(exampleBeforeLifecycle('asyncQueue')))

    // 다시 저장하고 읽어도 같다
    saveWorkspace(storage, workspace)
    expect(loadWorkspace(storage)).toEqual({ workspace, unreadable: false })
  })
})

describe('SPEC-022 파드의 한살이 — 저장 형식 판 10', () => {
  const LIVED: Architecture = {
    ...ARCHITECTURE,
    elements: ARCHITECTURE.elements.map((element) =>
      element.kind === 'compute' && element.settings.autoscale !== null
        ? { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, startupTime: 12.5, readyTime: 7, terminationTime: 30 } } }
        : element,
    ),
  }
  const TEXT = serializeArchitecture(LIVED, NAME)

  it('AC-1 내보낸 파일을 다시 불러오면 뜨는 시간 · 준비까지 · 끝나는 시간이 그대로다', () => {
    expect(validateArchitecture(LIVED)).toEqual([])
    expect(parseArchitecture(TEXT)).toEqual({ ok: true, name: NAME, architecture: LIVED })
    expect(computeOf(TEXT, 'api').autoscale).toMatchObject({ startupTime: 12.5, readyTime: 7, terminationTime: 30 })
  })

  it.each(['readyTime', 'terminationTime'])('판 10 에 %s 가 없으면 채우지 않고 그 자리와 함께 wrongShape 이다', (key) => {
    const read = parseArchitecture(TEXT.replace(`"${key}"`, '"other"'))
    expect(read).toMatchObject({ ok: false, code: 'wrongShape' })
    expect(!read.ok && read.errors).toContain(`elements[2].settings.autoscale.${key}: 수가 아니다`)
  })

  it('AC-7 판 9 의 문서는 뜨는 시간 그대로, 준비까지 0초 · 끝나는 시간 0초로 열린다. 두 값이 들어 있어도 보지 않는다(판 10 전에는 없던 필드다)', () => {
    const old = TEXT.replace(`"version": ${FORMAT_VERSION}`, '"version": 9')
    expect(computeOf(old, 'api').autoscale).toMatchObject({ startupTime: 12.5, readyTime: 0, terminationTime: 0 })
  })
})

describe('SPEC-024 롤링 배포 — 저장 형식 판 11', () => {
  const withRollout = (rollout: Partial<RolloutSettings>, duration: Architecture['duration'] = 300): Architecture => ({
    ...ARCHITECTURE,
    duration,
    elements: ARCHITECTURE.elements.map((element) =>
      element.kind === 'compute' && element.settings.rollout !== null ? { ...element, settings: { ...element.settings, rollout: { ...element.settings.rollout, ...rollout } } } : element,
    ),
  })
  const ROLLED = withRollout({ enabled: true, start: 300, maxSurge: 100, maxUnavailable: 0 })
  const TEXT = serializeArchitecture(ROLLED, NAME)

  it('AC-1 내보낸 파일을 다시 불러오면 배포의 값이 그대로다. Lambda 는 배포가 없다(null)', () => {
    expect(validateArchitecture(ROLLED)).toEqual([])
    expect(parseArchitecture(TEXT)).toEqual({ ok: true, name: NAME, architecture: ROLLED })
    expect(computeOf(TEXT, 'api').rollout).toEqual({ enabled: true, start: 300, maxSurge: 100, maxUnavailable: 0 })
    expect(computeOf(TEXT, 'worker').rollout).toBeNull()
  })

  it('AC-12 판 10 의 문서는 배포가 꺼진 채 25% · 25% 로 열린다. 값이 들어 있어도 보지 않는다(판 11 전에는 없던 필드다)', () => {
    const old = TEXT.replace(`"version": ${FORMAT_VERSION}`, '"version": 10')
    expect(computeOf(old, 'api').rollout).toEqual({ enabled: false, start: 60, maxSurge: 25, maxUnavailable: 25 })
    expect(computeOf(old, 'worker').rollout).toBeNull()
  })

  // 저절로 생기지 않는 파일이다(손으로 고친 것). 자동 확장(autoscale)과 같게 제품과 견주지 않고 적힌 대로 읽는다
  it.each(['autoscale', 'rollout'] as const)('EKS 의 %s 가 null 이면 채우거나 거절하지 않고 그것이 없는 채로 열려 돈다', (key) => {
    const [api] = ARCHITECTURE.elements.filter(({ id }) => id === 'api')
    if (api.kind !== 'compute') throw new Error('api 는 컴퓨트다')
    const without: Architecture = { ...ARCHITECTURE, elements: ARCHITECTURE.elements.map((element) => (element === api ? { ...api, settings: { ...api.settings, [key]: null } } : element)) }
    expect(parseArchitecture(serializeArchitecture(without, NAME))).toEqual({ ok: true, name: NAME, architecture: without })
    expect(validateArchitecture(without)).toEqual([])
    expect(readResult(run(without, ONE_SECOND)).elements.get('api')?.rollout).toBeNull()
  })

  it('판 11 에 maxSurge 가 없으면 채우지 않고 그 자리와 함께 wrongShape 이다', () => {
    const read = parseArchitecture(TEXT.replace('"maxSurge"', '"other"'))
    expect(read).toMatchObject({ ok: false, code: 'wrongShape' })
    expect(!read.ok && read.errors).toContain('elements[2].settings.rollout.maxSurge: 수가 아니다')
  })

  it.each<[string, Partial<RolloutSettings>, string, string]>([
    ['시작이 시험 길이를 넘으면', { start: 301 }, 'outOfRange', 'rollout.start'],
    ['시작이 정수 초가 아니면', { start: 1.5 }, 'outOfRange', 'rollout.start'],
    ['maxSurge 가 100% 를 넘으면', { maxSurge: 101 }, 'outOfRange', 'rollout.maxSurge'],
    ['maxUnavailable 이 정수가 아니면', { maxUnavailable: 12.5 }, 'outOfRange', 'rollout.maxUnavailable'],
    ['AC-4 둘 다 0% 면', { maxSurge: 0, maxUnavailable: 0 }, 'rolloutStuck', 'rollout.maxSurge'],
  ])('%s 요소의 문제로 알린다', (_, rollout, code, field) => {
    expect(validateArchitecture(withRollout(rollout))).toEqual([{ code, target: 'element', id: 'api', field }])
  })

  it('시작의 끝은 그 문서의 시험 길이다', () => {
    expect(validateArchitecture(withRollout({ start: 600 }, 600))).toEqual([])
  })
})
