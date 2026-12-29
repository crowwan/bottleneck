// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  createConnection,
  FIRST_REGION_ID,
  isInRegion,
  KINDS,
  type Architecture,
  type AutoscaleSettings,
  type ComputeSettings,
  type Connection,
  type Kind,
  type NodeSettings,
  type RolloutSettings,
  type RoutingPolicy,
  type SimElement,
} from '../sim/architecture'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import { BASELINE_BEFORE_FRAMES } from '../test/examplesBeforeFrames'
import { DEFAULT_HEALTH_CHECK, DEFAULT_OUTAGE, type Outage } from '../sim/failover'
import { createElement, PRODUCTS, DEFAULT_CLUSTER, seoulOnly } from '../sim/products'
import { EXAMPLES, exampleById } from '../sim/examples'
import { nodesOf, withNodes } from '../sim/testing'
import { validateArchitecture } from '../sim/validate'
import {
  applyCommand,
  canInsert,
  connectableKinds,
  connectBlockers,
  endsOf,
  newElementName,
  type CommandResult,
  type Created,
  type EditCommand,
  type ScaleMethodChange,
} from './commands'
import { canUndo, createEditor, edit, endBatch, redo, undo } from './editor'
import { misfitsOf } from './fit'
import { overlaps } from './footprint'
import { firstUnusedNumber } from './ids'
import { insertMoved, moveTo } from './moves'

const BASE = BASELINE_BEFORE_FRAMES // 가로 200 · 세로 180 간격의 두 줄. 옮기기와 비키기의 숫자를 이 간격으로 잰다
const NEXT = firstUnusedNumber(BASE)

// 성공한 결과만 꺼낸다. 실패면 테스트를 멈춘다
function succeeded(result: CommandResult) {
  if (!result.ok) throw new Error(`명령이 받아들여지지 않음: ${result.reason}`)
  return result
}

// 명령을 차례로 적용한다. 앞 명령의 결과와 다음 id 를 이어 받는다
function applyAll(architecture: Architecture, commands: readonly EditCommand[]) {
  let current: { architecture: Architecture; nextId: number; created: Created } = {
    architecture,
    nextId: NEXT,
    created: { elementId: null, connectionId: null, duplicatedIds: [], regionId: null },
  }
  for (const command of commands) current = succeeded(applyCommand(current.architecture, command, current.nextId))
  return current
}

function elementById(architecture: Architecture, id: string | null): SimElement {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  if (element === undefined) throw new Error(`요소 ${String(id)} 가 없음`)
  return element
}

// (0, 0) 에 블록 하나만 있는 아키텍처
const ONE_AT_ORIGIN: Architecture = { duration: 300, regions: seoulOnly(), elements: [{ ...elementById(BASE, 'api'), x: 0, y: 0 }], connections: [] }

function namesOf(architecture: Architecture): string[] {
  return architecture.elements.map((element) => element.name)
}

describe('SPEC-003 요소 놓기', () => {
  it('AC-4 그 종류의 첫 제품과 그 제품의 기본 설정값으로 요소가 생긴다', () => {
    const firstProducts: Record<Kind, keyof typeof PRODUCTS> = {
      source: 'user',
      loadBalancer: 'alb',
      compute: 'eks',
      queue: 'sqs',
      cache: 'elasticache',
      db: 'rdsSmall',
      externalApi: 'externalAi',
      dns: 'route53',
    }
    for (const kind of KINDS) {
      const result = succeeded(applyCommand({ duration: 300, regions: seoulOnly(), elements: [], connections: [] }, { type: 'addElement', kind, x: 0, y: 0 }, 1))
      const element = elementById(result.architecture, result.created.elementId)
      const product = PRODUCTS[firstProducts[kind]]
      expect(element).toMatchObject({ kind, product: firstProducts[kind], name: product.name, settings: product.settings })
    }
  })

  it('AC-4 자리는 20px 격자에 맞춘다', () => {
    const result = succeeded(applyCommand(ONE_AT_ORIGIN, { type: 'addElement', kind: 'compute', x: 1033, y: 449 }, NEXT))
    expect(elementById(result.architecture, result.created.elementId)).toMatchObject({ x: 1040, y: 440 })
  })

  it('AC-6 같은 이름이 이미 있으면 뒤에 번호가 붙는다(EKS, EKS 2, EKS 3)', () => {
    const add = { type: 'addElement', kind: 'compute', x: 1000, y: 600 } as const
    const result = applyAll(BASE, [add, add, add, { type: 'addElement', kind: 'externalApi', x: 0, y: 600 }])
    expect(namesOf(result.architecture).slice(-4)).toEqual(['EKS', 'EKS 2', 'EKS 3', '외부 AI API 2'])
  })

  it('AC-6 놓을 자리의 블록이 이미 있는 블록과 겹치면(x·y 가 달라도) 오른쪽 아래로 한 칸(20, 20)씩 비켜 겹치지 않는 첫 자리에 놓인다', () => {
    // (0, 0) 의 블록과 (100, 0) 은 겹친다. 가로로 156px 떨어지는 (160, 60) 이 처음으로 겹치지 않는 자리
    const result = succeeded(applyCommand(ONE_AT_ORIGIN, { type: 'addElement', kind: 'compute', x: 100, y: 0 }, NEXT))
    expect(elementById(result.architecture, result.created.elementId)).toMatchObject({ x: 160, y: 60 })
  })

  it('AC-6 겹치지 않으면 비키지 않고 그 자리에 놓인다(가까워도)', () => {
    const result = succeeded(applyCommand(ONE_AT_ORIGIN, { type: 'addElement', kind: 'compute', x: 160, y: 0 }, NEXT))
    expect(elementById(result.architecture, result.created.elementId)).toMatchObject({ x: 160, y: 0 })
  })

  it('AC-6 같은 자리에 두 번 놓으면 두 번째는 첫 번째와 겹치지 않는 자리로 비킨다', () => {
    const add = { type: 'addElement', kind: 'compute', x: 1000, y: 600 } as const
    const result = applyAll(ONE_AT_ORIGIN, [add, add])
    const [first, second] = result.architecture.elements.slice(-2)
    expect(first).toMatchObject({ x: 1000, y: 600 })
    expect(overlaps(first, second)).toBe(false)
    expect(second.x - first.x).toBe(second.y - first.y)
  })

  // 누르면 보이는 곳의 가운데에 놓인다. 기준 예시에서 그 가운데가 어디든(블록 사이·위) 새 블록은 어떤 블록과도 겹치지 않는다
  it.each([
    [400, 90],
    [300, 40],
    [500, 100],
    [600, 180],
  ])('AC-6 기준 예시에서 (%i, %i) 에 놓아도 새 블록은 어떤 블록과도 겹치지 않는다', (x, y) => {
    const result = succeeded(applyCommand(BASE, { type: 'addElement', kind: 'compute', x, y }, NEXT))
    const added = elementById(result.architecture, result.created.elementId)
    expect(BASE.elements.filter((element) => overlaps(element, added)).map((element) => element.id)).toEqual([])
  })

  it('놓은 요소는 새 id 를 받고, 결과에 그 id 가 담긴다(연결은 없음)', () => {
    const result = succeeded(applyCommand(BASE, { type: 'addElement', kind: 'queue', x: 0, y: 600 }, NEXT))
    expect(result.created).toEqual({ elementId: `e${NEXT}`, connectionId: null, duplicatedIds: [], regionId: null })
    expect(result.nextId).toBe(NEXT + 1)
    expect(result.architecture.elements).toHaveLength(BASE.elements.length + 1)
  })
})

describe('SPEC-003 놓일 이름(끄는 동안의 요소)', () => {
  it.each(KINDS)('%s: 끄는 동안 보이는 이름은 놓았을 때 붙는 이름과 같다(번호 포함)', (kind) => {
    const once = succeeded(applyCommand(BASE, { type: 'addElement', kind, x: 1000, y: 600 }, NEXT))

    expect(newElementName(BASE, kind)).toBe(elementById(once.architecture, once.created.elementId).name)
    const twice = succeeded(applyCommand(once.architecture, { type: 'addElement', kind, x: 1000, y: 600 }, once.nextId))
    expect(newElementName(once.architecture, kind)).toBe(elementById(twice.architecture, twice.created.elementId).name)
  })
})

describe('SPEC-003 요소 옮기기', () => {
  it('AC-8 옮긴 자리는 20px 격자에 맞춘다', () => {
    const result = succeeded(applyCommand(BASE, { type: 'moveElements', ids: ['api'], dx: 11, dy: 29 }, NEXT))
    expect(elementById(result.architecture, 'api')).toMatchObject({ x: 420, y: 20 })
  })

  it('AC-8 0 가까이의 음수 자리(-6)는 -0 이 아니라 0 에 맞춘다(제자리 끌기가 값으로 같게)', () => {
    const result = succeeded(applyCommand(BASE, { type: 'moveElements', ids: ['user'], dx: -6, dy: -9 }, NEXT))
    const user = elementById(result.architecture, 'user')
    expect(Object.is(user.x, 0)).toBe(true)
    expect(Object.is(user.y, 0)).toBe(true)
  })

  it('AC-8 옮기기는 다른 블록과 겹쳐도 비키지 않고 고른 자리에 둔다', () => {
    // ALB(200, 0) 와 겹치는 자리
    const result = succeeded(applyCommand(BASE, { type: 'moveElements', ids: ['api'], dx: -160, dy: 20 }, NEXT))
    expect(elementById(result.architecture, 'api')).toMatchObject({ x: 240, y: 20 })
  })

  it('없는 요소는 옮기지 않고 이유를 돌려준다', () => {
    expect(applyCommand(BASE, { type: 'moveElements', ids: ['nope'], dx: 20, dy: 0 }, NEXT)).toEqual({
      ok: false,
      reason: 'unknownElement',
      field: null,
    })
  })
})

describe('SPEC-003 잇기', () => {
  it('AC-10 끈 요소에서 놓은 요소로 가는 연결이 비율 100%·타임아웃 3초·재시도 0번으로 생긴다', () => {
    const added = succeeded(applyCommand(BASE, { type: 'addElement', kind: 'compute', x: 1000, y: 0 }, NEXT))
    const result = succeeded(applyCommand(added.architecture, { type: 'connect', from: 'alb', to: `e${NEXT}` }, added.nextId))
    expect(result.created).toEqual({ elementId: null, connectionId: `c${NEXT + 1}`, duplicatedIds: [], regionId: null })
    expect(result.architecture.connections.at(-1)).toEqual({
      id: `c${NEXT + 1}`,
      from: 'alb',
      to: `e${NEXT}`,
      share: 1,
      timeout: 3,
      retries: 0,
      weight: 100,
      primary: false,
    })
  })

  it('AC-11 짝이 안 되는 종류는 잇지 않고 이유 pairNotAllowed 를 돌려준다', () => {
    expect(applyCommand(BASE, { type: 'connect', from: 'user', to: 'db' }, NEXT)).toEqual({
      ok: false,
      reason: 'pairNotAllowed',
      field: null,
    })
  })

  it('AC-11 이미 이어진 짝은 잇지 않고 이유 duplicateConnection 을 돌려준다', () => {
    expect(applyCommand(BASE, { type: 'connect', from: 'user', to: 'alb' }, NEXT)).toMatchObject({
      ok: false,
      reason: 'duplicateConnection',
    })
  })

  it('AC-11 되돌아오는 길(순환)이 생기는 짝은 잇지 않고 이유 cycle 을 돌려준다', () => {
    // API 서버 → 큐 → 작업 처리 가 있으니 작업 처리 → API 서버 는 되돌아오는 길이다
    expect(applyCommand(BASE, { type: 'connect', from: 'worker', to: 'api' }, NEXT)).toMatchObject({
      ok: false,
      reason: 'cycle',
    })
  })

  it('AC-11 자기 자신에는 잇지 않고 이유 selfConnection 을 돌려준다', () => {
    expect(applyCommand(BASE, { type: 'connect', from: 'api', to: 'api' }, NEXT)).toMatchObject({
      ok: false,
      reason: 'selfConnection',
    })
  })

  it('AC-11·12 끌어 잇는 동안 이을 수 없는 요소와 그 이유: 짝이 안 됨·이미 이어짐·순환·자기 자신', () => {
    // API 서버에서 끈다: 사용자(컴퓨트 → 발생원 짝 없음), ALB(ALB → API 서버가 있어 되돌아옴), 캐시·큐(이미 이어짐), 자기 자신
    expect(Object.fromEntries(connectBlockers(BASE, 'api'))).toEqual({
      user: 'pairNotAllowed',
      alb: 'cycle',
      api: 'selfConnection',
      cache: 'duplicateConnection',
      queue: 'duplicateConnection',
    })
  })

  it('AC-10 이을 수 있는 요소는 이을 수 없는 목록에 없다(DB·작업 처리·외부 AI API 는 API 서버 뒤에 이을 수 있다)', () => {
    const blockers = connectBlockers(BASE, 'api')
    for (const id of ['db', 'worker', 'ai']) expect(blockers.has(id)).toBe(false)
  })

  it('AC-11 뒤에 이을 종류가 없는 DB 에서 끌면 자기 자신 말고 모두 짝이 안 된다', () => {
    const blockers = connectBlockers(BASE, 'db')
    expect(blockers.get('db')).toBe('selfConnection')
    for (const element of BASE.elements.filter((candidate) => candidate.id !== 'db')) {
      expect(blockers.get(element.id)).toBe('pairNotAllowed')
    }
  })

  it('없는 요소로는 잇지 않는다', () => {
    expect(applyCommand(BASE, { type: 'connect', from: 'api', to: 'nope' }, NEXT)).toMatchObject({
      ok: false,
      reason: 'unknownElement',
    })
  })
})

describe('SPEC-003 놓으면서 잇는 ＋', () => {
  it('AC-13 새 요소가 앞 요소의 오른쪽 한 칸(200px)에 놓이고, 앞 요소에서 가는 연결이 같이 생긴다', () => {
    const result = applyAll(ONE_AT_ORIGIN, [
      { type: 'addElement', kind: 'compute', x: 1000, y: 400 },
      { type: 'addConnected', from: `e${NEXT}`, kind: 'compute' },
    ])
    const added = elementById(result.architecture, result.created.elementId)
    expect(added).toMatchObject({ kind: 'compute', product: 'eks', name: 'EKS 2', x: 1200, y: 400 })
    expect(result.created).toEqual({ elementId: `e${NEXT + 1}`, connectionId: `c${NEXT + 2}`, duplicatedIds: [], regionId: null })
    expect(result.architecture.connections.at(-1)).toMatchObject({ from: `e${NEXT}`, to: added.id, share: 1, timeout: 3, retries: 0 })
  })

  it('AC-13 오른쪽 자리에 블록이 있으면 아래로 한 줄(180px)씩 내려 겹치지 않는 자리를 찾는다', () => {
    // (0, 0) 의 오른쪽 (200, 0) 과 그 아래 (200, 180) 이 차 있다. 틀이 어긋나지 않게 모두 Deployment 다
    const result = applyAll(ONE_AT_ORIGIN, [
      { type: 'addElement', kind: 'compute', x: 200, y: 0 },
      { type: 'addElement', kind: 'compute', x: 200, y: 180 },
      { type: 'addConnected', from: 'api', kind: 'compute' },
    ])
    expect(elementById(result.architecture, result.created.elementId)).toMatchObject({ x: 200, y: 360 })
  })

  it('AC-13 오른쪽 한 칸이 x·y 가 같지 않아도 이미 있는 블록과 겹치면 아래로 한 줄(180px)씩 내려 겹치지 않는 첫 자리에 놓인다', () => {
    // (1000, 400) 의 컴퓨트 오른쪽 한 칸은 (1200, 400). (1220, 460) 의 블록과 겹치고, 한 줄 아래 (1200, 580) 도 겹친다 → (1200, 760)
    const result = applyAll(ONE_AT_ORIGIN, [
      { type: 'addElement', kind: 'compute', x: 1000, y: 400 },
      { type: 'addElement', kind: 'compute', x: 1220, y: 460 },
      { type: 'addConnected', from: `e${NEXT}`, kind: 'compute' },
    ])
    expect(elementById(result.architecture, result.created.elementId)).toMatchObject({ x: 1200, y: 760 })
  })

  it('AC-13 이을 수 없는 종류는 놓지도 잇지도 않고 이유를 돌려준다', () => {
    expect(applyCommand(BASE, { type: 'addConnected', from: 'cache', kind: 'compute' }, NEXT)).toMatchObject({
      ok: false,
      reason: 'pairNotAllowed',
    })
    expect(applyCommand(BASE, { type: 'addConnected', from: 'nope', kind: 'compute' }, NEXT)).toMatchObject({
      ok: false,
      reason: 'unknownElement',
    })
  })

  it('AC-13·14 뒤에 이을 수 있는 종류 목록은 짝 표를 따르고, DB·외부 API 는 빈 목록이다', () => {
    expect(connectableKinds(BASE, 'user')).toEqual(['loadBalancer', 'compute', 'dns'])
    expect(connectableKinds(BASE, 'alb')).toEqual(['loadBalancer', 'compute'])
    expect(connectableKinds(BASE, 'api')).toEqual(['loadBalancer', 'compute', 'queue', 'cache', 'db', 'externalApi'])
    expect(connectableKinds(BASE, 'queue')).toEqual(['compute'])
    expect(connectableKinds(BASE, 'cache')).toEqual(['db'])
    expect(connectableKinds(BASE, 'db')).toEqual([])
    expect(connectableKinds(BASE, 'ai')).toEqual([])
    expect(connectableKinds(BASE, 'nope')).toEqual([])
  })
})

describe('SPEC-003 지우기', () => {
  it('AC-23 요소를 지우면 그 요소에 닿은 연결도 같이 지워진다', () => {
    const result = succeeded(applyCommand(BASE, { type: 'removeElements', ids: ['api'] }, NEXT))
    expect(result.architecture.elements.map((element) => element.id)).not.toContain('api')
    expect(result.architecture.connections.map((connection) => connection.id)).toEqual(['c1', 'c4', 'c6', 'c7'])
    expect(validateArchitecture(result.architecture)).toEqual([])
  })

  it('AC-23 연결을 지우면 그 연결만 지워진다', () => {
    const result = succeeded(applyCommand(BASE, { type: 'removeConnection', id: 'c5' }, NEXT))
    expect(result.architecture.elements).toEqual(BASE.elements)
    expect(result.architecture.connections.map((connection) => connection.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c6', 'c7'])
  })

  it('없는 요소·연결은 지우지 않고 이유를 돌려준다', () => {
    expect(applyCommand(BASE, { type: 'removeElements', ids: ['nope'] }, NEXT)).toMatchObject({ ok: false, reason: 'unknownElement' })
    expect(applyCommand(BASE, { type: 'removeConnection', id: 'nope' }, NEXT)).toMatchObject({
      ok: false,
      reason: 'unknownConnection',
    })
  })
})

describe('SPEC-003 설정값 바꾸기', () => {
  const api = elementById(BASE, 'api')
  if (api.kind !== 'compute' || api.settings.autoscale === null) throw new Error('API 서버는 자동 확장이 있는 컴퓨트다')
  const apiSettings = api.settings
  const autoscale = api.settings.autoscale

  it('AC-16 범위 안의 설정값은 그 요소에만 반영된다', () => {
    const result = succeeded(
      applyCommand(BASE, { type: 'setSettings', id: 'api', change: { kind: 'compute', settings: { ...apiSettings, count: 4 } } }, NEXT),
    )
    expect(elementById(result.architecture, 'api')).toMatchObject({ id: 'api', name: 'API 서버', settings: { count: 4 } })
    expect(result.architecture.elements.filter((element) => element.id !== 'api')).toEqual(
      BASE.elements.filter((element) => element.id !== 'api'),
    )
  })

  it('AC-17 범위를 벗어난 값은 받지 않고 그 값의 이름을 돌려준다', () => {
    expect(
      applyCommand(BASE, { type: 'setSettings', id: 'cache', change: { kind: 'cache', settings: { limit: 100, workTime: 0, hitRate: 1.5 } } }, NEXT),
    ).toEqual({ ok: false, reason: 'outOfRange', field: 'hitRate' })
  })

  it('AC-19 자동 확장의 최소가 최대보다 큰 값은 받지 않는다', () => {
    const settings = { ...apiSettings, autoscale: { ...autoscale, enabled: true, min: 10, max: 5 } }
    expect(applyCommand(BASE, { type: 'setSettings', id: 'api', change: { kind: 'compute', settings } }, NEXT)).toEqual({
      ok: false,
      reason: 'minAboveMax',
      field: 'autoscale.min',
    })
  })

  it('발생원의 초당 양을 바꾼다(아래 조작 줄의 트래픽)', () => {
    const result = succeeded(
      applyCommand(BASE, { type: 'setSettings', id: 'user', change: { kind: 'source', settings: { requestsPerSecond: 1505, shape: 'flat', location: 'korea' } } }, NEXT),
    )
    expect(elementById(result.architecture, 'user').settings).toEqual({ requestsPerSecond: 1505, shape: 'flat', location: 'korea' })
  })

  it('요소의 종류와 다른 종류의 설정값은 받지 않는다', () => {
    expect(
      applyCommand(BASE, { type: 'setSettings', id: 'db', change: { kind: 'source', settings: { requestsPerSecond: 1, shape: 'flat', location: 'korea' } } }, NEXT),
    ).toMatchObject({ ok: false, reason: 'kindMismatch' })
    expect(
      applyCommand(BASE, { type: 'setSettings', id: 'nope', change: { kind: 'source', settings: { requestsPerSecond: 1, shape: 'flat', location: 'korea' } } }, NEXT),
    ).toMatchObject({ ok: false, reason: 'unknownElement' })
  })
})

describe('SPEC-005 모양과 시험 길이 바꾸기', () => {
  it('AC-12 시험 길이를 바꾸면 길이만 바뀌고 요소·연결은 그대로다', () => {
    const result = succeeded(applyCommand(BASE, { type: 'setDuration', duration: 600 }, NEXT))
    expect(result.architecture).toEqual({ ...BASE, duration: 600 })
    expect(result.nextId).toBe(NEXT)
  })

  it.each([0, 299, 420, Number.NaN])('고를 수 없는 길이 %d 초는 받지 않는다', (duration) => {
    expect(applyCommand(BASE, { type: 'setDuration', duration }, NEXT)).toEqual({ ok: false, reason: 'unknownDuration', field: 'duration' })
  })

  it('AC-12 발생원의 모양은 설정값 바꾸기로 바뀐다', () => {
    const change = { kind: 'source', settings: { requestsPerSecond: 500, shape: 'spike', location: 'korea' } } as const
    const result = succeeded(applyCommand(BASE, { type: 'setSettings', id: 'user', change }, NEXT))
    expect(elementById(result.architecture, 'user').settings).toEqual({ requestsPerSecond: 500, shape: 'spike', location: 'korea' })
  })

  it('요소를 놓고 지워도 시험 길이는 그대로다', () => {
    const { architecture } = applyAll(BASE, [
      { type: 'setDuration', duration: 600 },
      { type: 'addElement', kind: 'source', x: 0, y: 400 },
      { type: 'removeElements', ids: ['db'] },
    ])
    expect(architecture.duration).toBe(600)
  })
})

describe('SPEC-003 연결 값 바꾸기', () => {
  it('AC-21 비율·타임아웃·재시도가 그 연결에 반영된다', () => {
    const result = succeeded(
      applyCommand(BASE, { type: 'setConnectionValues', id: 'c3', values: { share: 0.5, timeout: 10, retries: 2 } }, NEXT),
    )
    expect(result.architecture.connections.find((connection) => connection.id === 'c3')).toEqual({
      id: 'c3',
      from: 'api',
      to: 'cache',
      share: 0.5,
      timeout: 10,
      retries: 2,
      weight: 100,
      primary: false,
    })
  })

  it('AC-17 범위를 벗어난 연결 값은 받지 않는다', () => {
    expect(
      applyCommand(BASE, { type: 'setConnectionValues', id: 'c3', values: { share: 1, timeout: 61, retries: 0 } }, NEXT),
    ).toEqual({ ok: false, reason: 'outOfRange', field: 'timeout' })
    expect(
      applyCommand(BASE, { type: 'setConnectionValues', id: 'nope', values: { share: 1, timeout: 3, retries: 0 } }, NEXT),
    ).toMatchObject({ ok: false, reason: 'unknownConnection' })
  })
})

describe('SPEC-003 이름 바꾸기', () => {
  it('이름을 바꾼다. 같은 이름을 둘이 써도 막지 않는다', () => {
    const result = succeeded(applyCommand(BASE, { type: 'rename', id: 'worker', name: 'API 서버' }, NEXT))
    expect(elementById(result.architecture, 'worker').name).toBe('API 서버')
  })

  it('비운 이름(공백만 포함)은 받지 않는다', () => {
    expect(applyCommand(BASE, { type: 'rename', id: 'worker', name: '  ' }, NEXT)).toEqual({
      ok: false,
      reason: 'emptyName',
      field: null,
    })
  })
})

describe('SPEC-003 제품 바꾸기', () => {
  it('AC-20 설정값이 새 제품의 기본값이 되고, 직접 고친 이름과 id·자리·연결은 그대로다', () => {
    const result = succeeded(applyCommand(BASE, { type: 'changeProduct', id: 'worker', product: 'eks' }, NEXT))
    const worker = elementById(result.architecture, 'worker')
    expect(worker).toEqual({ ...elementById(BASE, 'worker'), product: 'eks', settings: PRODUCTS.eks.settings })
    expect(result.architecture.connections).toEqual(BASE.connections)
  })

  it('AC-20 이름이 제품 이름이었으면 새 제품 이름으로 바뀐다', () => {
    const result = applyAll(BASE, [
      { type: 'addElement', kind: 'db', x: 1000, y: 0 },
      { type: 'changeProduct', id: `e${NEXT}`, product: 'rdsLarge' },
    ])
    expect(elementById(result.architecture, `e${NEXT}`)).toMatchObject({ name: 'RDS 크게', settings: PRODUCTS.rdsLarge.settings })
  })

  it('AC-20 번호 붙은 제품 이름도 새 제품 이름으로 바뀌고, 번호는 새 이름에서 다시 붙인다', () => {
    const add = { type: 'addElement', kind: 'compute', x: 1000, y: 0 } as const
    const result = applyAll(BASE, [
      add,
      add,
      add, // EKS, EKS 2, EKS 3
      { type: 'changeProduct', id: `e${NEXT + 1}`, product: 'lambda' }, // EKS 2 → Lambda
      { type: 'changeProduct', id: `e${NEXT + 2}`, product: 'lambda' }, // EKS 3 → Lambda 2
    ])
    expect(namesOf(result.architecture).slice(-3)).toEqual(['EKS', 'Lambda', 'Lambda 2'])
  })

  it('같은 종류가 아닌 제품으로는 바꾸지 않는다', () => {
    expect(applyCommand(BASE, { type: 'changeProduct', id: 'api', product: 'rdsSmall' }, NEXT)).toMatchObject({
      ok: false,
      reason: 'kindMismatch',
    })
  })
})

describe('SPEC-010 클러스터의 노드 설정과 명령', () => {
  const DEFAULT_NODES = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 60 }

  const setNodes = (change: Partial<NodeSettings>, architecture = BASE): CommandResult =>
    applyCommand(architecture, { type: 'setNodes', region: FIRST_REGION_ID, nodes: { ...nodesOf(architecture), ...change } }, NEXT)

  it('노드 설정 하나를 바꾸면 클러스터의 그 값만 바뀌고 요소와 연결은 같은 객체다', () => {
    const { architecture, created, nextId } = succeeded(setNodes({ startupTime: 20 }))
    expect(architecture).toEqual(withNodes(BASE, { startupTime: 20 }))
    expect(architecture.elements).toBe(BASE.elements)
    expect(created).toEqual({ elementId: null, connectionId: null, duplicatedIds: [], regionId: null })
    expect(nextId).toBe(NEXT)
  })

  it('EKS 를 놓거나 제품을 바꾸거나 Deployment 를 모두 지워도 클러스터의 고친 값은 그대로다', () => {
    const edited = succeeded(setNodes({ instanceType: 'r7g.large', max: 20 })).architecture
    for (const command of [
      { type: 'addElement', kind: 'compute', x: 1000, y: 0 },
      { type: 'changeProduct', id: 'api', product: 'lambda' },
      { type: 'removeElements', ids: ['api'] },
      { type: 'duplicate', ids: ['api'] },
    ] as const) {
      expect(nodesOf(applyAll(edited, [command]).architecture), command.type).toEqual({ ...DEFAULT_NODES, instanceType: 'r7g.large', max: 20 })
    }
  })

  it('AC-11 범위 밖의 노드 설정과 최대보다 큰 최소는 받지 않고 이유와 값 이름을 돌려준다', () => {
    expect(setNodes({ max: 2.5 })).toEqual({ ok: false, reason: 'outOfRange', field: 'nodes.max' })
    expect(setNodes({ startupTime: -1 })).toEqual({ ok: false, reason: 'outOfRange', field: 'nodes.startupTime' })
    expect(setNodes({ min: 11 })).toEqual({ ok: false, reason: 'nodeMinAboveMax', field: 'nodes.min' })
  })
})

describe('SPEC-012 인스턴스 종류의 명령', () => {
  it('인스턴스 종류를 바꾸면 클러스터의 그 값만 바뀌고 요소는 같은 객체다', () => {
    const { architecture } = succeeded(applyCommand(BASE, { type: 'setInstanceType', region: FIRST_REGION_ID, instanceType: 'r7g.large' }, NEXT))
    expect(architecture).toEqual(withNodes(BASE, { instanceType: 'r7g.large' }))
    expect(architecture.elements).toBe(BASE.elements)
  })
})

describe('SPEC-018 리전마다의 클러스터를 고치는 명령', () => {
  const two = twoRegions()
  const [seoul, virginia] = two.regions

  it.each<[string, EditCommand, Partial<NodeSettings>]>([
    ['노드 설정', { type: 'setNodes', region: SECOND_REGION_ID, nodes: { ...virginia.cluster.nodes, max: 20 } }, { max: 20 }],
    ['인스턴스 종류', { type: 'setInstanceType', region: SECOND_REGION_ID, instanceType: 'r7g.large' }, { instanceType: 'r7g.large' }],
    ['노드 방식', { type: 'setScaleMethod', target: 'nodes', region: SECOND_REGION_ID, method: 'clusterAutoscaler' }, { method: 'clusterAutoscaler', callInterval: 10, startupTime: 180, emptyWait: 600 }],
  ])('AC-18 %s 을(를) 바꾸면 그 리전의 클러스터만 바뀐다', (_, command, change) => {
    const { regions } = succeeded(applyCommand(two, command, NEXT)).architecture
    expect(regions[0]).toBe(seoul)
    expect(regions[1]).toEqual({ ...virginia, cluster: { nodes: { ...virginia.cluster.nodes, ...change } } })
  })

  it('AC-18 없는 리전이면 받지 않는다', () => {
    for (const command of [
      { type: 'setNodes', region: 'ghost', nodes: seoul.cluster.nodes },
      { type: 'setInstanceType', region: 'ghost', instanceType: 'r7g.large' },
      { type: 'setScaleMethod', target: 'nodes', region: 'ghost', method: 'clusterAutoscaler' },
    ] as const) {
      expect(applyCommand(two, command, NEXT), command.type).toEqual({ ok: false, reason: 'unknownRegion', field: null })
    }
  })
})

describe('SPEC-008 확장 방식 바꾸기 명령', () => {
  // 방식이 정하는 값과 정하지 않는 값을 모두 기본값과 다르게 고친 API 서버
  const EDITED_AUTOSCALE: AutoscaleSettings = {
    enabled: true,
    method: 'utilization',
    min: 4,
    max: 24,
    targetUtilization: 0.5,
    perPod: 50,
    interval: 7,
    wakeInterval: 70,
    step: 'one',
    scaleDownWait: 77,
    startupTime: 12,
    readyTime: 6,
    terminationTime: 8,
  }
  const EDITED_NODES: NodeSettings = { method: 'karpenter', instanceType: 'r7g.large', min: 2, max: 20, callInterval: 5, startupTime: 33, emptyWait: 44 }

  function apiWith(autoscale: Partial<AutoscaleSettings> = {}, nodes: Partial<NodeSettings> = {}): Architecture {
    const api = elementById(BASE, 'api')
    if (api.kind !== 'compute') throw new Error('API 서버는 컴퓨트다')
    const settings = { ...api.settings, autoscale: { ...EDITED_AUTOSCALE, ...autoscale } }
    return applyAll(BASE, [
      { type: 'setSettings', id: 'api', change: { kind: 'compute', settings } },
      { type: 'setNodes', region: FIRST_REGION_ID, nodes: { ...EDITED_NODES, ...nodes } },
    ]).architecture
  }

  function changed(architecture: Architecture, change: ScaleMethodChange) {
    return succeeded(applyCommand(architecture, { type: 'setScaleMethod', ...change }, NEXT))
  }

  it('AC-15 큐 기준으로 바꾸면 그 표의 값만 기본값이 되고, 켬·파드 최대·파드의 한살이·표에 없는 기준 사용률·노드는 그대로다', () => {
    const before = apiWith()
    const { architecture, created, nextId } = changed(before, { target: 'pods', id: 'api', method: 'queue' })
    expect(elementById(architecture, 'api').settings).toEqual({
      ...elementById(before, 'api').settings,
      autoscale: {
        enabled: true,
        method: 'queue',
        min: 0,
        max: 24,
        targetUtilization: 0.5,
        perPod: 5,
        interval: 15,
        wakeInterval: 30,
        step: 'double',
        scaleDownWait: 300,
        startupTime: 12,
        readyTime: 6,
        terminationTime: 8,
      },
    })
    expect(nodesOf(architecture)).toEqual(EDITED_NODES)
    expect(created).toEqual({ elementId: null, connectionId: null, duplicatedIds: [], regionId: null })
    expect(nextId).toBe(NEXT)
  })

  it('AC-15 사용률 기준으로 바꾸면 그 표의 값만 기본값이 되고, 표에 없는 맡을 건수·깨우는 주기는 그대로다', () => {
    const { architecture } = changed(apiWith({ method: 'queue', min: 0 }), { target: 'pods', id: 'api', method: 'utilization' })
    expect(elementById(architecture, 'api').settings).toMatchObject({
      autoscale: {
        enabled: true,
        method: 'utilization',
        min: 2,
        max: 24,
        targetUtilization: 0.7,
        perPod: 50,
        interval: 15,
        wakeInterval: 70,
        step: 'double',
        scaleDownWait: 300,
        startupTime: 12,
        readyTime: 6,
        terminationTime: 8,
      },
    })
    expect(nodesOf(architecture)).toEqual(EDITED_NODES)
  })

  it.each([
    ['clusterAutoscaler', 'karpenter', { callInterval: 10, startupTime: 180, emptyWait: 600 }],
    ['karpenter', 'clusterAutoscaler', { callInterval: 1, startupTime: 60, emptyWait: 0 }],
  ] as const)('AC-16 노드 방식을 %s 로 바꾸면 세 값만 기본값이 되고, 인스턴스 종류·노드 최소·최대와 자동 확장은 그대로다', (method, from, values) => {
    const { architecture } = changed(apiWith({}, { method: from }), { target: 'nodes', region: FIRST_REGION_ID, method })
    expect(nodesOf(architecture)).toEqual({ method, instanceType: 'r7g.large', min: 2, max: 20, ...values })
    expect(elementById(architecture, 'api').settings).toMatchObject({ autoscale: EDITED_AUTOSCALE })
  })

  it('이미 그 방식이면 고친 값을 기본값으로 되돌리지 않는다', () => {
    const before = apiWith()
    expect(changed(before, { target: 'pods', id: 'api', method: 'utilization' }).architecture).toEqual(before)
    expect(changed(before, { target: 'nodes', region: FIRST_REGION_ID, method: 'karpenter' }).architecture).toEqual(before)
  })

  it('파드 최대가 기본 파드 최소보다 작으면 파드 최소를 최대에 맞춘다', () => {
    const { architecture } = changed(apiWith({ method: 'queue', min: 0, max: 1 }), { target: 'pods', id: 'api', method: 'utilization' })
    expect(elementById(architecture, 'api').settings).toMatchObject({ autoscale: { method: 'utilization', min: 1, max: 1 } })
  })

  it('파드 최대가 0 이면 사용률 기준으로 바꾸지 않고 이유를 돌려준다(파드 최소가 1 이상일 수 없다)', () => {
    const architecture = apiWith({ method: 'queue', min: 0, max: 0 })
    expect(applyCommand(architecture, { type: 'setScaleMethod', id: 'api', target: 'pods', method: 'utilization' }, NEXT)).toEqual({
      ok: false,
      reason: 'podMinZero',
      field: 'autoscale.min',
    })
  })

  it('파드 방식은 없는 요소, 컴퓨트가 아닌 요소, 자동 확장이 없는 Lambda 에는 받지 않는다. 노드 방식은 요소를 가리키지 않는다', () => {
    const reasonFor = (change: ScaleMethodChange) => {
      const result = applyCommand(BASE, { type: 'setScaleMethod', ...change }, NEXT)
      return result.ok ? 'ok' : result.reason
    }
    expect(reasonFor({ target: 'pods', id: 'ghost', method: 'queue' })).toBe('unknownElement')
    expect(reasonFor({ target: 'pods', id: 'db', method: 'queue' })).toBe('kindMismatch')
    expect(reasonFor({ target: 'pods', id: 'worker', method: 'queue' })).toBe('kindMismatch')
    expect(reasonFor({ target: 'nodes', region: FIRST_REGION_ID, method: 'clusterAutoscaler' })).toBe('ok')
  })

  it('AC-9 사용률 기준의 파드 최소 0 은 설정값 바꾸기에서 받지 않고, 큐 기준에서는 받는다', () => {
    const setMin = (architecture: Architecture): CommandResult => {
      const api = elementById(architecture, 'api')
      if (api.kind !== 'compute' || api.settings.autoscale === null) throw new Error('API 서버는 자동 확장이 있는 컴퓨트다')
      const settings = { ...api.settings, autoscale: { ...api.settings.autoscale, min: 0 } }
      return applyCommand(architecture, { type: 'setSettings', id: 'api', change: { kind: 'compute', settings } }, NEXT)
    }
    expect(setMin(apiWith())).toEqual({ ok: false, reason: 'podMinZero', field: 'autoscale.min' })
    expect(setMin(apiWith({ method: 'queue' })).ok).toBe(true)
  })
})

describe('SPEC-003 명령은 값을 고치지 않는다', () => {
  it('명령은 받은 아키텍처를 고치지 않고 새 값으로 돌려준다', () => {
    const before: unknown = JSON.parse(JSON.stringify(BASE))
    const commands: readonly EditCommand[] = [
      { type: 'addElement', kind: 'compute', x: 200, y: 0 },
      { type: 'moveElements', ids: ['api'], dx: -400, dy: 400 },
      { type: 'addConnected', from: 'api', kind: 'compute' },
      { type: 'removeElements', ids: ['cache'] },
      { type: 'changeProduct', id: 'db', product: 'rdsLarge' },
      { type: 'rename', id: 'db', name: '큰 DB' },
    ]
    const result = applyAll(BASE, commands)
    expect(BASE).toEqual(before)
    expect(result.architecture).not.toEqual(BASE)
    expect(validateArchitecture(result.architecture)).toEqual([])
  })
})

// 요소마다 그 자리
function positionsOf(architecture: Architecture, ids: readonly string[]) {
  return ids.map((id) => {
    const { x, y } = elementById(architecture, id)
    return { x, y }
  })
}

describe('SPEC-009 같이 옮기기', () => {
  it('AC-15 · 16 여럿을 같은 차이만큼 20px 격자로 옮기고, 고르지 않은 요소와 연결은 그대로다', () => {
    const result = succeeded(applyCommand(BASE, { type: 'moveElements', ids: ['api', 'queue', 'db'], dx: 33, dy: -18 }, NEXT))

    expect(positionsOf(result.architecture, ['api', 'queue', 'db'])).toEqual([
      { x: 440, y: -20 },
      { x: 440, y: 160 },
      { x: 840, y: -20 },
    ])
    const others = (architecture: Architecture) => architecture.elements.filter(({ id }) => !['api', 'queue', 'db'].includes(id))
    expect(others(result.architecture)).toEqual(others(BASE))
    expect(result.architecture.connections).toEqual(BASE.connections)
    expect(result.nextId).toBe(NEXT)
  })

  it('AC-15 격자에 맞지 않는 자리(파일에서 온 값)가 섞여도 첫 요소가 격자에 맞고 서로의 자리 차이는 그대로다', () => {
    const offGrid: Architecture = {
      ...BASE,
      elements: BASE.elements.map((element) => {
        if (element.id === 'api') return { ...element, x: 407, y: 3 }
        return element.id === 'queue' ? { ...element, x: 415, y: 188 } : element
      }),
    }
    const result = succeeded(applyCommand(offGrid, { type: 'moveElements', ids: ['api', 'queue'], dx: 20, dy: 0 }, NEXT))

    expect(positionsOf(result.architecture, ['api', 'queue'])).toEqual([
      { x: 420, y: 0 },
      { x: 428, y: 185 },
    ])
  })

  it('없는 요소가 하나라도 섞이거나 목록이 비면 아무것도 옮기지 않고 이유를 돌려준다', () => {
    const rejection = { ok: false, reason: 'unknownElement', field: null }
    expect(applyCommand(BASE, { type: 'moveElements', ids: ['api', 'nope'], dx: 20, dy: 0 }, NEXT)).toEqual(rejection)
    expect(applyCommand(BASE, { type: 'moveElements', ids: [], dx: 20, dy: 0 }, NEXT)).toEqual(rejection)
  })
})

describe('SPEC-009 같이 지우기', () => {
  it('AC-17 고른 요소와 거기 닿은 연결이 모두 지워지고 나머지는 그대로다', () => {
    const { architecture } = succeeded(applyCommand(BASE, { type: 'removeElements', ids: ['api', 'db'] }, NEXT))

    expect(architecture.elements).toEqual(BASE.elements.filter(({ id }) => id !== 'api' && id !== 'db'))
    // c2·c3·c5 는 API 서버, c4 는 DB 에 닿아 있다
    expect(architecture.connections.map(({ id }) => id)).toEqual(['c1', 'c6', 'c7'])
    expect(validateArchitecture(architecture)).toEqual([])
  })

  it('모두 지우면 빈 아키텍처가 된다', () => {
    const { architecture } = succeeded(applyCommand(BASE, { type: 'removeElements', ids: BASE.elements.map(({ id }) => id) }, NEXT))
    expect(architecture).toEqual({ duration: BASE.duration, regions: seoulOnly(), elements: [], connections: [] })
  })

  it('없는 요소가 하나라도 섞이거나 목록이 비면 아무것도 지우지 않고 이유를 돌려준다', () => {
    const rejection = { ok: false, reason: 'unknownElement', field: null }
    expect(applyCommand(BASE, { type: 'removeElements', ids: ['api', 'nope'] }, NEXT)).toEqual(rejection)
    expect(applyCommand(BASE, { type: 'removeElements', ids: [] }, NEXT)).toEqual(rejection)
  })
})

describe('SPEC-009 복제', () => {
  function duplicate(architecture: Architecture, ids: readonly string[]) {
    const result = succeeded(applyCommand(architecture, { type: 'duplicate', ids }, firstUnusedNumber(architecture)))
    const copies = result.created.duplicatedIds.map((id) => elementById(result.architecture, id))
    return { ...result, copies, copiedNames: copies.map(({ name }) => name) }
  }

  function renamed(architecture: Architecture, id: string, name: string): Architecture {
    return succeeded(applyCommand(architecture, { type: 'rename', id, name }, NEXT)).architecture
  }

  // 새로 생긴 연결
  function addedConnections(before: Architecture, after: Architecture): readonly Connection[] {
    return after.connections.filter(({ id }) => !before.connections.some((connection) => connection.id === id))
  }

  it('AC-18 고른 요소와 그 사이의 연결만 설정째 하나 더 생기고, 있던 것은 그대로다', () => {
    // 기본값이 아닌 설정과 연결 값
    const edited = applyAll(BASE, [
      { type: 'setSettings', id: 'cache', change: { kind: 'cache', settings: { limit: 700, workTime: 0.002, hitRate: 0.4 } } },
      { type: 'setConnectionValues', id: 'c3', values: { share: 0.5, timeout: 10, retries: 2 } },
    ]).architecture

    const { architecture, copies, created } = duplicate(edited, ['api', 'cache'])

    expect(created.duplicatedIds).toEqual(['e8', 'e9'])
    for (const [index, sourceId] of ['api', 'cache'].entries()) {
      const { product, kind, settings } = elementById(edited, sourceId)
      expect(copies[index]).toMatchObject({ product, kind, settings })
    }
    expect(addedConnections(edited, architecture)).toEqual([
      { id: 'c10', from: 'e8', to: 'e9', share: 0.5, timeout: 10, retries: 2, weight: 100, primary: false },
    ])
    expect(architecture.elements.slice(0, edited.elements.length)).toEqual(edited.elements)
    expect(architecture.connections.slice(0, edited.connections.length)).toEqual(edited.connections)
  })

  it('AC-18 자동 확장과 노드의 방식, 방식마다의 값(SPEC-008)도 그대로 따라온다', () => {
    // 모두 제품 기본값과 다른 값
    const settings: ComputeSettings = {
      count: 7,
      concurrency: 9,
      workTime: 0.07,
      requests: { cpu: 700, memory: 2000 },
      autoscale: {
        enabled: true,
        method: 'queue',
        min: 3,
        max: 33,
        targetUtilization: 0.55,
        perPod: 17,
        interval: 21,
        wakeInterval: 41,
        step: 'one',
        scaleDownWait: 123,
        startupTime: 13,
        readyTime: 7,
        terminationTime: 9,
      },
      rollout: { enabled: true, start: 90, maxSurge: 50, maxUnavailable: 0 },
    }
    const edited = applyAll(BASE, [{ type: 'setSettings', id: 'api', change: { kind: 'compute', settings } }]).architecture

    const { architecture, copies } = duplicate(edited, ['api'])

    expect(copies[0]?.settings).toEqual(settings)
    expect(validateArchitecture(architecture)).toEqual([])
  })

  it('AC-18 고른 차례가 달라도 돌려주는 id 는 아키텍처에 있는 차례다', () => {
    const { copiedNames } = duplicate(BASE, ['cache', 'api'])
    expect(copiedNames).toEqual(['API 서버 2', '캐시 2'])
  })

  it('AC-19 하나를 복제하면 (40, 40)씩 옮겨 원래 것과 겹치지 않는 첫 자리(160, 160)에 놓인다', () => {
    // 가로 156px 이상 떨어지면 겹치지 않으므로 (40, 40) 네 번이다
    const { copies } = duplicate(ONE_AT_ORIGIN, ['api'])
    expect(copies[0]).toMatchObject({ x: 160, y: 160 })
  })

  it('AC-19 복제한 블록은 이미 있는 어떤 블록과도 겹치지 않고, 모두 같은 (40, 40)의 배수만큼 옮겨진다', () => {
    const ids = ['alb', 'api', 'queue']
    const { copies } = duplicate(BASE, ids)

    expect(copies.flatMap((copy) => BASE.elements.filter((element) => overlaps(element, copy)))).toEqual([])
    const shifts = copies.map((copy, index) => {
      const source = elementById(BASE, ids[index] ?? null)
      return { x: copy.x - source.x, y: copy.y - source.y }
    })
    const [first] = shifts
    expect(shifts).toEqual([first, first, first])
    expect(first?.x).toBe(first?.y)
    expect((first?.x ?? 0) % 40).toBe(0)
    // 한 칸 덜 옮기면 겹친다(필요한 만큼만 옮긴다)
    const oneStepBack = copies.map(({ x, y }) => ({ x: x - 40, y: y - 40 }))
    expect(oneStepBack.some((spot) => BASE.elements.some((element) => overlaps(element, spot)))).toBe(true)
  })

  it('AC-19 이름은 원래 이름에 번호를 붙이고, 복제한 것을 다시 복제하면 번호를 잇는다', () => {
    const once = duplicate(BASE, ['api'])
    expect(once.copiedNames).toEqual(['API 서버 2'])
    const twice = duplicate(once.architecture, once.created.duplicatedIds)
    expect(twice.copiedNames).toEqual(['API 서버 3'])
  })

  it('AC-19 제품 이름에 번호가 붙은 요소는 놓기 줄에서 놓을 때와 같은 이름을 받는다', () => {
    const numbered = renamed(BASE, 'api', 'EKS 2')
    expect(duplicate(numbered, ['api']).copiedNames).toEqual([newElementName(numbered, 'compute')])
  })

  it('AC-19 번호를 뗀 이름이 없으면 사용자가 적은 숫자로 보고 그 뒤에 번호를 붙인다', () => {
    expect(duplicate(renamed(BASE, 'api', '포트 8080'), ['api']).copiedNames).toEqual(['포트 8080 2'])
  })

  it('AC-19 이름이 같은 요소들을 함께 복제해도 복제한 것끼리 이름이 겹치지 않는다', () => {
    const sameNames = renamed(renamed(BASE, 'api', '서버'), 'worker', '서버')
    expect(duplicate(sameNames, ['api', 'worker']).copiedNames).toEqual(['서버 2', '서버 3'])
  })

  it('AC-20 하나만 복제하면 요소 하나만 생기고 연결은 생기지 않는다', () => {
    const { architecture } = duplicate(BASE, ['api'])
    expect(architecture.elements).toHaveLength(BASE.elements.length + 1)
    expect(architecture.connections).toEqual(BASE.connections)
  })

  it('AC-22 발생원을 복제하면 보내는 양과 모양이 같은 발생원이 하나 는다', () => {
    const { copies, architecture } = duplicate(BASE, ['user', 'alb'])
    expect(copies[0]).toMatchObject({ kind: 'source', settings: elementById(BASE, 'user').settings })
    expect(architecture.elements.filter(({ kind }) => kind === 'source')).toHaveLength(2)
  })

  it.each(EXAMPLES.map(({ name, architecture }) => ({ name, architecture })))(
    'AC-22 $name: 모두 복제하면 요소와 연결이 두 배가 되고 검사를 통과한다',
    ({ architecture: example }) => {
      const { architecture } = duplicate(
        example,
        example.elements.map(({ id }) => id),
      )
      expect(architecture.elements).toHaveLength(example.elements.length * 2)
      expect(architecture.connections).toHaveLength(example.connections.length * 2)
      expect(validateArchitecture(architecture)).toEqual([])
    },
  )

  it('없는 요소가 하나라도 섞이거나 목록이 비면 복제하지 않고 이유를 돌려준다', () => {
    const rejection = { ok: false, reason: 'unknownElement', field: null }
    expect(applyCommand(BASE, { type: 'duplicate', ids: ['api', 'nope'] }, NEXT)).toEqual(rejection)
    expect(applyCommand(BASE, { type: 'duplicate', ids: [] }, NEXT)).toEqual(rejection)
  })
})

describe('SPEC-015 끼워 넣기', () => {
  // 사용자 → ALB → API 서버 → DB. c3 이 API 서버 → DB
  const API_DB = exampleById('apiDb').architecture
  const VALUES = { share: 0.4, timeout: 7, retries: 3 }
  const TUNED: Architecture = {
    ...API_DB,
    connections: API_DB.connections.map((connection) => (connection.id === 'c3' ? { ...connection, ...VALUES } : connection)),
  }
  const FIRST = firstUnusedNumber(TUNED)
  const insertNew = (architecture: Architecture, kind: Kind, connection = 'c3') =>
    applyCommand(architecture, { type: 'insertElement', connection, element: { kind } }, FIRST)
  const insertBlock = (architecture: Architecture, id: string, connection = 'c3') =>
    applyCommand(architecture, { type: 'insertElement', connection, element: { id } }, FIRST)
  // 이어진 것이 없는 캐시를 (x, y) 에 둔 아키텍처
  const withLooseCache = (x: number, y: number): Architecture => ({
    ...TUNED,
    elements: [...TUNED.elements, createElement('elasticache', { id: 'loose', name: '캐시', x, y })],
  })

  it('AC-12 API 서버 → DB 에 캐시를 끼우면 API 서버 → 캐시 → DB 가 되고 있던 연결은 없다', () => {
    const { architecture, created, nextId } = succeeded(insertNew(TUNED, 'cache'))

    expect(elementById(architecture, created.elementId)).toMatchObject({ kind: 'cache', name: 'ElastiCache' })
    expect(architecture.connections.map(({ from, to }) => [from, to])).toEqual([
      ['user', 'alb'],
      ['alb', 'api'],
      ['api', created.elementId],
      [created.elementId, 'db'],
    ])
    expect(architecture.connections.some(({ id }) => id === 'c3')).toBe(false)
    expect(validateArchitecture(architecture)).toEqual([])
    expect(nextId).toBe(firstUnusedNumber(architecture))
  })

  it('AC-13 앞쪽 연결이 있던 연결의 비율 · 타임아웃 · 재시도를 갖고, 뒤쪽은 기본값이다', () => {
    const { architecture } = succeeded(insertNew(TUNED, 'cache'))
    const [front, back] = architecture.connections.slice(-2)

    expect(front).toMatchObject(VALUES)
    expect(back).toEqual(createConnection(back.id, back.from, back.to))
  })

  it('AC-14 끼울 수 있는 것은 앞뒤로 다 이을 수 있는 종류뿐이고, 아니면 아무것도 바꾸지 않고 이유를 돌려준다', () => {
    const allowed = (connection: string) => KINDS.filter((kind) => canInsert(BASE, connection, { kind }))
    const between = (from: string, to: string): string => {
      const found = BASE.connections.find((connection) => connection.from === from && connection.to === to)
      if (found === undefined) throw new Error(`연결 ${from} → ${to} 가 없음`)
      return found.id
    }
    expect(allowed(between('user', 'alb'))).toEqual(['loadBalancer', 'compute', 'dns'])
    expect(allowed(between('api', 'cache'))).toEqual(['compute'])
    expect(allowed(between('cache', 'db'))).toEqual([])
    expect(allowed(between('api', 'queue'))).toEqual(['compute'])
    expect(KINDS.filter((kind) => insertNew(TUNED, kind).ok)).toEqual(['compute', 'cache'])
    expect(insertNew(TUNED, 'queue')).toEqual({ ok: false, reason: 'pairNotAllowed', field: null })
    expect(insertNew(TUNED, 'cache', 'nope')).toMatchObject({ ok: false, reason: 'unknownConnection' })
  })

  it('AC-14 · AC-16 있던 블록도 명령이 받아들일 때만 끼울 수 있다', () => {
    expect(canInsert(withLooseCache(0, 1000), 'c3', { id: 'loose' })).toBe(true)
    expect(canInsert(TUNED, 'c1', { id: 'db' })).toBe(false)
  })

  it('AC-16 이어진 것이 없는 블록은 끼워지고, 이미 이어진 블록은 끼워지지 않는다', () => {
    const { architecture, created } = succeeded(insertBlock(withLooseCache(500, 200), 'loose'))
    expect(architecture.elements).toHaveLength(5)
    expect(created.elementId).toBeNull()
    expect(architecture.connections.slice(-2).map(({ from, to }) => [from, to])).toEqual([
      ['api', 'loose'],
      ['loose', 'db'],
    ])

    // 짝은 맞지만(ALB → API 서버 2 → API 서버) 이미 다른 것과 이어져 있다
    const connected = succeeded(applyCommand(TUNED, { type: 'addConnected', from: 'api', kind: 'compute' }, FIRST))
    const second = connected.created.elementId ?? ''
    expect(applyCommand(connected.architecture, { type: 'insertElement', connection: 'c2', element: { id: second } }, connected.nextId)).toMatchObject({
      ok: false,
      reason: 'alreadyConnected',
    })
    expect(insertBlock(TUNED, 'nope')).toMatchObject({ ok: false, reason: 'unknownElement' })
  })

  // 이 자리에 둔 Deployment 둘. 사이에도 Deployment 를 끼워 모두 한 틀 안이라, 틀이 어긋나 옮겨지는 일(SPEC-016)이 끼지 않는다
  const withEnds = (from: { x: number; y: number }, to: { x: number; y: number }): Architecture => ({
    ...TUNED,
    elements: [createElement('eks', { id: 'api', name: '앞', ...from }), createElement('eks', { id: 'next', name: '뒤', ...to })],
    connections: [createConnection('c3', 'api', 'next')],
  })
  const spotIn = (architecture: Architecture) => {
    const result = succeeded(insertNew(architecture, 'compute'))
    const { x, y } = elementById(result.architecture, result.created.elementId)
    expect(result.architecture.elements.slice(0, -1)).toEqual(architecture.elements) // 다른 블록은 밀리지 않는다
    return { x, y }
  }

  it.each([
    ['가로로 이어졌으면 가운데의 바로 아래', { x: 0, y: 0 }, { x: 200, y: 0 }, { x: 100, y: 160 }],
    ['거꾸로 놓인 가로도 같다', { x: 200, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 160 }],
    ['세로로 이어졌으면 가운데의 바로 오른쪽', { x: 0, y: 0 }, { x: 0, y: 180 }, { x: 160, y: 100 }],
    ['대각선은 긴 쪽(가로)으로 본다', { x: 0, y: 0 }, { x: 200, y: 180 }, { x: 100, y: 340 }],
    ['대각선은 긴 쪽(세로)으로 본다', { x: 0, y: 0 }, { x: 160, y: 200 }, { x: 320, y: 100 }],
    ['사이가 넓으면 한가운데', { x: 0, y: 0 }, { x: 400, y: 0 }, { x: 200, y: 0 }],
  ])('AC-18 끼운 요소의 자리: %s', (_, from, to, spot) => {
    expect(spotIn(withEnds(from, to))).toEqual(spot)
  })

  it('AC-18 비킬 자리에 다른 블록이 있으면 그 아래까지 내려간다', () => {
    const ends = withEnds({ x: 0, y: 0 }, { x: 200, y: 0 })
    const below = createElement('eks', { id: 'below', name: '아래', x: 100, y: 180 })
    expect(spotIn({ ...ends, elements: [...ends.elements, below] })).toEqual({ x: 100, y: 340 })
  })

  it('AC-18 끌어온 블록도 놓은 곳이 아니라 같은 자리에 온다. 자기 자신은 비키지 않는다', () => {
    for (const [x, y] of [[500, 0], [460, 40], [500, 160]]) {
      const { architecture } = succeeded(insertBlock(withLooseCache(x, y), 'loose'))
      expect(elementById(architecture, 'loose')).toMatchObject({ x: 700, y: 160 }) // 가운데(620)의 아래는 프라이빗 서브넷과 겹쳐 데이터 서브넷 안으로(SPEC-016)
    }
  })

  it('AC-14 · AC-17 연결의 앞뒤 요소를 찾는다. 없는 연결이면 null', () => {
    const ends = endsOf(TUNED, 'c3')
    expect([ends?.from.id, ends?.to.id]).toEqual(['api', 'db'])
    expect(endsOf(TUNED, 'nope')).toBeNull()
  })

  it('AC-15 되돌리기 한 번에 전으로 돌아간다(연결의 설정까지). 다시 하면 다시 끼워진다', () => {
    const before = createEditor(TUNED)
    const inserted = edit(before, { type: 'insertElement', connection: 'c3', element: { kind: 'cache' } })
    if (!inserted.ok) throw new Error('끼워지지 않음')

    const undone = undo(inserted.editor)
    expect(undone.present).toEqual(TUNED)
    expect(canUndo(undone)).toBe(false)
    expect(redo(undone).present).toEqual(inserted.editor.present)
  })

  it('AC-15 · AC-16 끌어와 끼운 것은 옮긴 것까지 한 단계다', () => {
    const start = createEditor(withLooseCache(0, 1000))
    const dragged = endBatch(insertMoved(moveTo(moveTo(start, ['loose'], 100, 600), ['loose'], 500, 200), 'loose', 'c3'))
    expect(dragged.present.connections.some(({ from, to }) => from === 'api' && to === 'loose')).toBe(true)

    const undone = undo(dragged)
    expect(undone.present).toEqual(start.present)
    expect(canUndo(undone)).toBe(false)
  })
})

describe('SPEC-018 리전 여럿 — 명령과 요소의 리전', () => {
  // API 서버와 DB 는 버지니아(둘째 리전), 나머지는 서울에 있다
  const VIRGINIA = { ...BASE.regions[0], id: 'r8', code: 'us-east-1' } as const
  const TWO: Architecture = {
    ...BASE,
    regions: [...BASE.regions, VIRGINIA],
    elements: BASE.elements.map((element) => (isInRegion(element) && ['api', 'db'].includes(element.id) ? { ...element, region: VIRGINIA.id } : element)),
  }
  const apply = (command: EditCommand, to: Architecture = TWO) => succeeded(applyCommand(to, command, NEXT))
  const regionIdOf = (architecture: Architecture, id: string | null) => {
    const element = architecture.elements.find((candidate) => candidate.id === id)
    return element && isInRegion(element) ? element.region : null
  }

  it('AC-11 리전의 마지막 요소를 지우면 그 리전도 사라지고, 문서의 마지막 리전은 남는다', () => {
    expect(apply({ type: 'removeElements', ids: ['api'] }).architecture.regions).toBe(TWO.regions)
    expect(apply({ type: 'removeElements', ids: ['api', 'db'] }).architecture.regions).toEqual(BASE.regions)
    expect(apply({ type: 'removeElements', ids: BASE.elements.map(({ id }) => id) }, BASE).architecture.regions).toBe(BASE.regions)
  })

  it('설정값 · 제품 · 이름을 바꾸거나 옮기거나 복제해도 요소의 리전은 그대로다', () => {
    const settings = PRODUCTS.rdsSmall.settings
    const commands: readonly EditCommand[] = [
      { type: 'setSettings', id: 'db', change: { kind: 'db', settings } },
      { type: 'changeProduct', id: 'db', product: 'rdsLarge' },
      { type: 'rename', id: 'db', name: '주문' },
      { type: 'moveElements', ids: ['db'], dx: 20, dy: 0 },
    ]
    for (const command of commands) expect(regionIdOf(apply(command).architecture, 'db'), command.type).toBe(VIRGINIA.id)
    const { architecture, created } = apply({ type: 'duplicate', ids: ['db'] })
    expect(regionIdOf(architecture, created.duplicatedIds[0])).toBe(VIRGINIA.id)
  })

  it('새 요소는 문서의 첫 리전에 들고, 그 id 가 무엇이든 검사를 통과한다', () => {
    const only = { ...TWO, regions: [VIRGINIA], elements: TWO.elements.map((element) => (isInRegion(element) ? { ...element, region: VIRGINIA.id } : element)) }
    const added = apply({ type: 'addElement', kind: 'cache', x: 0, y: 900 }, only)
    expect(regionIdOf(added.architecture, added.created.elementId)).toBe(VIRGINIA.id)
    expect(validateArchitecture(added.architecture)).toEqual([])
  })
})

describe('SPEC-019 리전에 나누기 — 명령', () => {
  const place = (id: string, x: number, y: number) => ({ id, name: id, x, y })
  // 서울과 버지니아의 ALB, 그 사이에 이어진 Route 53. 서울에는 컴퓨트도 있다
  const SPLIT: Architecture = {
    duration: 300,
    regions: [...seoulOnly(), { id: 'r1', code: 'us-east-1', cluster: DEFAULT_CLUSTER }],
    elements: [
      createElement('user', place('user', 0, 0)),
      createElement('route53', place('dns', 200, 0)),
      createElement('alb', place('seoul', 500, 0)),
      createElement('eks', place('api', 800, 0)),
      createElement('alb', place('virginia', 500, 900), 'r1'),
    ],
    connections: [createConnection('c1', 'user', 'dns'), createConnection('c2', 'dns', 'seoul'), createConnection('c3', 'dns', 'virginia'), createConnection('c4', 'seoul', 'api')],
  }
  const START = firstUnusedNumber(SPLIT)
  const apply = (command: EditCommand, architecture = SPLIT) => succeeded(applyCommand(architecture, command, START)).architecture
  const routing = ({ connections }: Architecture) => Object.fromEntries(connections.filter(({ from }) => from === 'dns').map(({ to, weight, primary }) => [to, [weight, primary]]))
  const setPolicy = (policy: RoutingPolicy): EditCommand => ({ type: 'setSettings', id: 'dns', change: { kind: 'dns', settings: { policy, healthCheck: DEFAULT_HEALTH_CHECK } } })

  it('AC-2 들어오는 연결은 사용자에게서만, 나가는 연결은 사용자가 이을 수 있는 틀 안의 종류로만 이어진다', () => {
    const blockers = Object.fromEntries(connectBlockers(BASE, 'user'))
    expect(blockers).not.toHaveProperty('api')
    const placed = succeeded(applyCommand(BASE, { type: 'addAtHome', kind: 'dns', x: 0, y: 0 }, NEXT))
    const id = `e${NEXT}`
    expect(connectBlockers(placed.architecture, 'user').has(id)).toBe(false)
    for (const from of ['alb', 'api', 'queue', 'cache', 'db', 'ai']) expect(connectBlockers(placed.architecture, from).get(id), from).toBe('pairNotAllowed')
    expect(connectableKinds(placed.architecture, id)).toEqual(['loadBalancer', 'compute'])
  })

  it('AC-2 이미 이어진 리전의 다른 요소로는 이유 regionTaken 과 함께 이어지지 않는다', () => {
    expect(connectBlockers(SPLIT, 'dns').get('api')).toBe('regionTaken')
    expect(connectBlockers(SPLIT, 'dns').get('seoul')).toBe('duplicateConnection')
    const opened = apply({ type: 'removeConnection', id: 'c2' })
    expect(connectBlockers(opened, 'dns').has('api')).toBe(false)
  })

  it('AC-6 "주로"로 바꾸면 그 연결만 주이고 나머지는 예비다', () => {
    const virginia = apply({ type: 'setPrimary', id: 'c3' })
    expect(routing(virginia)).toEqual({ seoul: [100, false], virginia: [100, true] })
    expect(routing(apply({ type: 'setPrimary', id: 'c2' }, virginia))).toEqual({ seoul: [100, true], virginia: [100, false] })
  })

  it('가중치를 바꾼다. 0~255 의 정수가 아니면 받지 않는다', () => {
    expect(routing(apply({ type: 'setWeight', id: 'c3', weight: 30 }))).toEqual({ seoul: [100, false], virginia: [30, false] })
    expect(applyCommand(SPLIT, { type: 'setWeight', id: 'c3', weight: 256 }, START)).toEqual({ ok: false, reason: 'outOfRange', field: 'weight' })
  })

  it('가중치와 주는 Route 53 에서 나가는 연결에만 있다', () => {
    expect(applyCommand(SPLIT, { type: 'setWeight', id: 'c1', weight: 30 }, START)).toMatchObject({ ok: false, reason: 'kindMismatch' })
    expect(applyCommand(SPLIT, { type: 'setPrimary', id: 'c4' }, START)).toMatchObject({ ok: false, reason: 'kindMismatch' })
    expect(applyCommand(SPLIT, { type: 'setPrimary', id: 'nope' }, START)).toMatchObject({ ok: false, reason: 'unknownConnection' })
  })

  it('AC-8 정책을 바꿔도 가중치와 주 · 예비가 남는다', () => {
    let architecture = apply({ type: 'setPrimary', id: 'c3' }, apply({ type: 'setWeight', id: 'c2', weight: 7 }))
    for (const policy of ['weighted', 'failover', 'latency'] as const) {
      architecture = apply(setPolicy(policy), architecture)
      expect(elementById(architecture, 'dns').settings).toEqual({ policy, healthCheck: DEFAULT_HEALTH_CHECK })
      expect(routing(architecture)).toEqual({ seoul: [7, false], virginia: [100, true] })
    }
  })

  it('이은 것이 없는 Route 53 의 정책도 바뀐다', () => {
    expect(elementById(apply(setPolicy('weighted'), { ...SPLIT, connections: [] }), 'dns').settings).toEqual({ policy: 'weighted', healthCheck: DEFAULT_HEALTH_CHECK })
  })

  it('지웠다 되돌리면 가중치와 주가 그대로이고, 복제하면 복제한 쪽에도 같은 값이 간다', () => {
    const chosen = apply({ type: 'setPrimary', id: 'c3' }, apply({ type: 'setWeight', id: 'c3', weight: 7 }))
    const removed = edit(createEditor(chosen), { type: 'removeElements', ids: ['dns'] })
    if (!removed.ok) throw new Error('지워지지 않음')
    expect(removed.editor.present.connections.map(({ id }) => id)).toEqual(['c4'])
    expect(undo(removed.editor).present).toBe(chosen)

    const copied = succeeded(applyCommand(chosen, { type: 'duplicate', ids: ['dns', 'seoul', 'virginia'] }, START))
    expect(copied.architecture.connections.slice(-2).map(({ weight, primary }) => [weight, primary])).toEqual([[100, false], [7, true]])
    expect(validateArchitecture(copied.architecture)).toEqual([])
  })

  it('사용자와 ALB 사이에 끼우면 타임아웃 · 재시도는 사용자 쪽 연결에 남고 나가는 연결은 기본값이다', () => {
    const [user, alb] = [elementById(BASE, 'user'), elementById(BASE, 'alb')]
    const base = succeeded(applyCommand(BASE, { type: 'setConnectionValues', id: 'c1', values: { share: 1, timeout: 9, retries: 2 } }, NEXT)).architecture
    const inserted = succeeded(applyCommand(base, { type: 'insertElement', connection: 'c1', element: { kind: 'dns' } }, NEXT))
    const id = `e${NEXT}`
    expect(inserted.architecture.connections.slice(-2)).toMatchObject([
      { from: user.id, to: id, timeout: 9, retries: 2 },
      { from: id, to: alb.id, timeout: 3, retries: 0, weight: 100, primary: false },
    ])
    expect(validateArchitecture(inserted.architecture)).toEqual([])
  })

  it('Route 53 과 리전 사이에 끼우면 앞쪽 연결이 가중치와 주를 물려받는다', () => {
    const chosen = apply({ type: 'setPrimary', id: 'c3' }, apply({ type: 'setWeight', id: 'c3', weight: 7 }))
    // 끼우는 것은 첫 리전에 들므로 서울 쪽 연결에서 본다
    const seoul = apply({ type: 'setPrimary', id: 'c2' }, apply({ type: 'setWeight', id: 'c2', weight: 9 }, chosen))
    const inserted = succeeded(applyCommand(seoul, { type: 'insertElement', connection: 'c2', element: { kind: 'loadBalancer' } }, START)).architecture
    expect(routing(inserted)).toEqual({ virginia: [7, false], [`e${START}`]: [9, true] })
    expect(inserted.connections.at(-1)).toMatchObject({ to: 'seoul', weight: 100, primary: false })
  })

  it('AC-1 눌러 놓으면 틀 밖, 사용자들 아래에 놓인다. 사용자가 없으면 리전의 왼쪽이다', () => {
    for (const { architecture } of EXAMPLES) {
      const placed = succeeded(applyCommand(architecture, { type: 'addAtHome', kind: 'dns', x: 0, y: 0 }, NEXT + 100)).architecture
      const [added, users] = [placed.elements.at(-1), architecture.elements.filter(({ kind }) => kind === 'source')]
      // 이미 Route 53 이 있으면(여덟째 · 아홉째) 그 아래다
      const above = architecture.elements.find(({ kind }) => kind === 'dns') ?? users[0]
      expect(added).toMatchObject({ kind: 'dns', x: above.x })
      for (const user of users) expect(added?.y).toBeGreaterThan(user.y)
      expect([...misfitsOf(placed)]).toEqual([])
    }
    const alone = { ...SPLIT, elements: SPLIT.elements.filter(({ id }) => id === 'seoul'), connections: [] }
    expect(apply({ type: 'addAtHome', kind: 'dns', x: 0, y: 0 }, alone).elements.at(-1)?.x).toBeLessThan(500 - 116)
  })
})

describe('SPEC-020 리전 장애 — 명령', () => {
  const SPLIT: Architecture = {
    duration: 600,
    regions: [...seoulOnly(), { id: 'r1', code: 'us-east-1', cluster: DEFAULT_CLUSTER }],
    elements: [createElement('route53', { id: 'dns', name: 'dns', x: 0, y: 0 }), createElement('alb', { id: 'seoul', name: 'seoul', x: 400, y: 0 }), createElement('alb', { id: 'virginia', name: 'virginia', x: 400, y: 900 }, 'r1')],
    connections: [],
  }
  const START = firstUnusedNumber(SPLIT)
  const setOutage = (outage: Outage | null, region = 'r1'): EditCommand => ({ type: 'setOutage', region, outage })
  const edited = (architecture: Architecture, command: EditCommand) => {
    const result = edit(createEditor(architecture), command)
    if (!result.ok) throw new Error(result.reason)
    return result.editor
  }
  const outagesOf = ({ regions }: Architecture) => regions.map(({ outage }) => outage ?? null)

  it('AC-1 리전 하나에 장애를 켜고, 시작과 길이를 바꾸고, 끈다. 다른 리전은 그대로다', () => {
    let architecture = SPLIT
    for (const outage of [DEFAULT_OUTAGE, { start: 0, length: 10 }, { start: 600, length: null }]) {
      architecture = succeeded(applyCommand(architecture, setOutage(outage), START)).architecture
      expect(outagesOf(architecture)).toEqual([null, outage])
    }
    expect(DEFAULT_OUTAGE).toEqual({ start: 60, length: 120 })
    // 끄면 처음과 같은 문서다(장애의 자리가 남지 않는다)
    expect(succeeded(applyCommand(architecture, setOutage(null), START)).architecture).toStrictEqual(SPLIT)
  })

  it.each<[Outage, string]>([
    [{ start: -1, length: 120 }, 'outage.start'],
    [{ start: 601, length: 120 }, 'outage.start'],
    [{ start: 1.5, length: 120 }, 'outage.start'],
    [{ start: 60, length: 9 }, 'outage.length'],
    [{ start: 60, length: 10.5 }, 'outage.length'],
  ])('AC-1 시작은 0 에서 시험 길이까지, 길이는 10초부터의 정수다: %o 는 받지 않는다', (outage, field) => {
    expect(applyCommand(SPLIT, setOutage(outage), START)).toEqual({ ok: false, reason: 'outOfRange', field })
  })

  it('없는 리전이면 받지 않는다', () => {
    expect(applyCommand(SPLIT, setOutage(DEFAULT_OUTAGE, 'nope'), START)).toMatchObject({ ok: false, reason: 'unknownRegion' })
  })

  it('AC-1 되돌리기 한 단계다', () => {
    const editor = edited(SPLIT, setOutage(DEFAULT_OUTAGE))
    expect(outagesOf(editor.present)).toEqual([null, DEFAULT_OUTAGE])
    expect(undo(editor).present).toEqual(SPLIT)
  })

  it('시험 길이를 줄여 장애의 시작이 길이를 넘으면 시작을 새 길이로 맞추고, 되돌리면 둘 다 돌아온다', () => {
    const late = succeeded(applyCommand(succeeded(applyCommand(SPLIT, setOutage({ start: 400, length: 20 }), START)).architecture, setOutage({ start: 60, length: null }, seoulOnly()[0].id), START)).architecture
    const editor = edited(late, { type: 'setDuration', duration: 300 })
    expect(outagesOf(editor.present)).toEqual([{ start: 60, length: null }, { start: 300, length: 20 }])
    expect(undo(editor).present).toEqual(late)
    // 맞출 장애가 없으면 리전은 손대지 않는다
    expect(edited({ ...SPLIT, duration: 300 }, { type: 'setDuration', duration: 600 }).present.regions).toBe(SPLIT.regions)
  })

  it('상태 확인의 값을 바꾼다. 임계값은 1~10 의 정수다', () => {
    const setCheck = (threshold: number): EditCommand => ({ type: 'setSettings', id: 'dns', change: { kind: 'dns', settings: { policy: 'failover', healthCheck: { enabled: false, interval: 10, threshold } } } })
    for (const threshold of [1, 10]) {
      expect(elementById(succeeded(applyCommand(SPLIT, setCheck(threshold), START)).architecture, 'dns').settings).toEqual({ policy: 'failover', healthCheck: { enabled: false, interval: 10, threshold } })
    }
    for (const threshold of [0, 11, 2.5]) expect(applyCommand(SPLIT, setCheck(threshold), START)).toEqual({ ok: false, reason: 'outOfRange', field: 'healthCheck.threshold' })
  })
})

describe('SPEC-024 롤링 배포 — 고치는 명령', () => {
  const START = firstUnusedNumber(BASE)
  const setRollout = (rollout: Partial<RolloutSettings>, architecture = BASE): EditCommand => {
    const element = elementById(architecture, 'api')
    if (element.kind !== 'compute' || element.settings.rollout === null) throw new Error('배포가 없는 요소다')
    return { type: 'setSettings', id: 'api', change: { kind: 'compute', settings: { ...element.settings, rollout: { ...element.settings.rollout, ...rollout } } } }
  }
  const rolloutOf = (architecture: Architecture) => {
    const element = elementById(architecture, 'api')
    return element.kind === 'compute' ? element.settings.rollout : null
  }

  it('AC-1 배포를 켜고 값을 바꾸면 되돌리기 한 단계이고, 되돌리면 앞의 문서다', () => {
    const result = edit(createEditor(BASE), setRollout({ enabled: true, start: 90, maxSurge: 50, maxUnavailable: 0 }))
    if (!result.ok) throw new Error(result.reason)
    expect(rolloutOf(result.editor.present)).toEqual({ enabled: true, start: 90, maxSurge: 50, maxUnavailable: 0 })
    expect(undo(result.editor).present).toEqual(BASE)
  })

  it('AC-4 둘 다 0% 는 받지 않는다', () => {
    expect(applyCommand(BASE, setRollout({ maxSurge: 0, maxUnavailable: 0 }), START)).toEqual({ ok: false, reason: 'rolloutStuck', field: 'rollout.maxSurge' })
    for (const only of [{ maxSurge: 0 }, { maxUnavailable: 0 }]) expect(applyCommand(BASE, setRollout(only), START).ok).toBe(true)
  })

  it('시험 길이를 줄여 배포의 시작이 길이를 넘으면 시작을 새 길이로 맞추고, 되돌리면 둘 다 돌아온다. 맞출 것이 없으면 요소는 그대로다', () => {
    const long = { ...BASE, duration: 600 }
    const late = succeeded(applyCommand(long, setRollout({ start: 400 }, long), START)).architecture
    const result = edit(createEditor(late), { type: 'setDuration', duration: 300 })
    if (!result.ok) throw new Error(result.reason)
    expect(rolloutOf(result.editor.present)?.start).toBe(300)
    expect(undo(result.editor).present).toEqual(late)
    expect(succeeded(applyCommand(long, { type: 'setDuration', duration: 300 }, START)).architecture.elements).toBe(long.elements)
  })
})
