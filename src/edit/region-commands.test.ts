// @vitest-environment node
// 리전을 고치는 명령 셋(SPEC-018 "리전을 복제하기" · "리전을 고르고 고치기", SPEC-019 "리전 복제와 만날 때")
import { describe, expect, it } from 'vitest'
import { regionFramesOf } from '../frames/diagramRects'
import { createConnection, FIRST_REGION_ID, isInRegion, REGION_CODES, regionIdOf, type Architecture, type Connection, type SimElement } from '../sim/architecture'
import { EXAMPLES, exampleById } from '../sim/examples'
import { createElement, seoulOnly } from '../sim/products'
import { MAX_REGIONS } from '../sim/regions'
import { withNodes } from '../sim/testing'
import { topologyOf } from '../sim/topology'
import { validateArchitecture } from '../sim/validate'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import { applyCommand, type CommandResult, type EditCommand } from './commands'
import { canUndo, createEditor, edit, undo } from './editor'
import { GRID } from './fit'
import { firstUnusedNumber } from './ids'
import { tidied, TIDY_REGION_GAP } from './tidy'

// 리전 틀의 안과 밖이 다 있는 예시: 사용자 · ALB · API 서버 · 캐시 · DB · 큐 · 작업 처리 · 외부 AI API
const SEOUL = withNodes(exampleById('asyncQueue').architecture, { max: 7 })
const COPY: EditCommand = { type: 'copyRegion', region: FIRST_REGION_ID, code: 'us-east-1' }

function succeeded(result: CommandResult) {
  if (!result.ok) throw new Error(`명령이 받아들여지지 않음: ${result.reason}`)
  return result
}
const run = (architecture: Architecture, command: EditCommand) => succeeded(applyCommand(architecture, command, firstUnusedNumber(architecture)))
const inside = ({ elements }: Architecture, region: string) => elements.filter((element) => regionIdOf(element) === region)
const outerOf = (architecture: Architecture, region: string) => {
  const rect = regionFramesOf(architecture).find((drawn) => drawn.region === region)?.frames[0].rect
  if (rect === undefined) throw new Error(`${region} 의 틀이 없다`)
  return rect
}
// 끝의 이름으로 적은 연결. 다른 값도 같이 견준다
function namedLinks({ elements }: Architecture, connections: readonly Connection[]) {
  const nameOf = (id: string) => elements.find((element) => element.id === id)?.name
  return connections.map(({ from, to, share, timeout, retries, weight, primary }) => ({ from: nameOf(from), to: nameOf(to), share, timeout, retries, weight, primary }))
}
const touching = ({ connections }: Architecture, elements: readonly SimElement[]) => {
  const ids = new Set(elements.map(({ id }) => id))
  return connections.filter(({ from, to }) => ids.has(from) || ids.has(to))
}

describe('SPEC-018 리전 복제 — 명령', () => {
  const { architecture, created } = run(SEOUL, COPY)
  const regionId = created.regionId ?? ''
  const copies = inside(architecture, regionId)

  it('AC-7 그 리전의 요소가 이름 · 제품 · 설정 그대로 새 리전에 생기고, 클러스터의 설정도 같다', () => {
    expect(architecture.regions).toEqual([SEOUL.regions[0], { id: regionId, code: 'us-east-1', cluster: SEOUL.regions[0].cluster }])
    const shown = (elements: readonly SimElement[]) => elements.map(({ name, product, settings }) => ({ name, product, settings }))
    expect(shown(copies)).toEqual(shown(SEOUL.elements.filter(isInRegion)))
    // 틀 밖의 것과 있던 것은 그대로다
    expect(architecture.elements.slice(0, SEOUL.elements.length)).toEqual(SEOUL.elements)
    expect(architecture.elements).toHaveLength(SEOUL.elements.length + copies.length)
    expect(validateArchitecture(architecture)).toEqual([])
  })

  it('AC-7 요소 사이의 연결과 외부 API 로 가는 연결이 값째 생기고, 사용자에게서 오는 연결은 생기지 않는다', () => {
    const user = SEOUL.elements.find(({ kind }) => kind === 'source')?.id
    const expected = SEOUL.connections.filter(({ from }) => from !== user)
    expect(namedLinks(architecture, touching(architecture, copies))).toEqual(namedLinks(SEOUL, expected))
    expect(namedLinks(architecture, touching(architecture, copies)).map(({ to }) => to)).toContain('외부 AI API')
    expect(architecture.connections.slice(0, SEOUL.connections.length)).toEqual(SEOUL.connections)
  })

  it('AC-7 다른 리전과 오가는 연결은 생기지 않는다', () => {
    const two = twoRegions()
    const copied = run(two, { type: 'copyRegion', region: SECOND_REGION_ID, code: 'eu-central-1' })
    const links = touching(copied.architecture, inside(copied.architecture, copied.created.regionId ?? ''))
    expect(namedLinks(copied.architecture, links).map(({ from, to }) => [from, to])).toEqual([['ALB', 'API 서버'], ['API 서버', 'DB']])
  })

  it('새 리전의 id 는 세는 값에서 받아 한 번 쓴 것을 다시 쓰지 않는다', () => {
    expect(regionId).toMatch(/^r[1-9]\d*$/)
    expect(firstUnusedNumber(architecture)).toBeGreaterThan(Number(regionId.slice(1)))
    const editor = createEditor(SEOUL)
    const once = edit(editor, COPY)
    if (!once.ok) throw new Error(once.reason)
    const again = edit(undo(once.editor), COPY)
    expect(again.ok && again.created.regionId).not.toBe(once.created.regionId)
  })

  it('같은 모양으로 마지막 리전의 틀 아래에 격자에 맞게 놓인다', () => {
    const [first, copied] = [outerOf(architecture, FIRST_REGION_ID), outerOf(architecture, regionId)]
    const originals = inside(SEOUL, FIRST_REGION_ID)
    const shifts = new Set(copies.map(({ x, y }, index) => `${x - originals[index].x}/${y - originals[index].y}`))
    expect(shifts.size).toBe(1)
    expect(copies[0].x).toBe(originals[0].x)
    expect((copies[0].y - originals[0].y) % GRID).toBe(0)
    const gap = copied.y - (first.y + first.height)
    expect(gap).toBeGreaterThanOrEqual(TIDY_REGION_GAP)
    expect(gap).toBeLessThan(TIDY_REGION_GAP + GRID)

    // 셋째는 둘째 아래다
    const third = run(architecture, { ...COPY, code: 'ap-northeast-1' })
    expect(outerOf(third.architecture, third.created.regionId ?? '').y).toBeGreaterThan(copied.y + copied.height)
  })

  it('아래에 틀 밖의 것이나 옮겨 둔 리전이 있으면 그 아래로 비킨다', () => {
    const blocked = { ...SEOUL, elements: [...SEOUL.elements, createElement('user', { id: 'low', name: '아래 사용자', x: inside(SEOUL, FIRST_REGION_ID)[0].x, y: 700 })] }
    const next = run(blocked, COPY)
    expect(outerOf(next.architecture, next.created.regionId ?? '').y).toBeGreaterThan(700)

    // 버지니아(둘째)를 서울 위로 옮긴 문서
    const two = twoRegions()
    const swapped = { ...two, elements: two.elements.map((element) => (regionIdOf(element) === SECOND_REGION_ID ? { ...element, y: element.y - 1000 } : element)) }
    const third = run(swapped, { type: 'copyRegion', region: SECOND_REGION_ID, code: 'eu-central-1' })
    const seoul = outerOf(swapped, FIRST_REGION_ID)
    expect(outerOf(third.architecture, third.created.regionId ?? '').y).toBeGreaterThan(seoul.y + seoul.height)
  })

  it('AC-8 되돌리기 한 번에 돌아간다', () => {
    const result = edit(createEditor(SEOUL), COPY)
    if (!result.ok) throw new Error(result.reason)
    const back = undo(result.editor)
    expect(back.present).toBe(SEOUL)
    expect(canUndo(back)).toBe(false)
  })

  it('AC-8 쓰고 있는 코드, 넷째 리전, 없는 리전, 빈 리전은 이유와 함께 받지 않는다', () => {
    const three = run(twoRegions(), { ...COPY, code: 'eu-central-1' }).architecture
    const reason = (to: Architecture, command: EditCommand) => {
      const result = applyCommand(to, command, 100)
      return result.ok ? null : result.reason
    }
    expect(reason(twoRegions(), COPY)).toBe('duplicateRegion')
    expect(reason(three, { ...COPY, code: 'ap-northeast-1' })).toBe('regionCount')
    expect(reason(SEOUL, { ...COPY, region: 'ghost' })).toBe('unknownRegion')
    expect(reason({ ...SEOUL, elements: [], connections: [] }, COPY)).toBe('unknownElement')
  })
})

describe('SPEC-019 리전 복제와 만날 때', () => {
  const place = (id: string, x: number) => ({ id, name: id, x, y: 0 })
  const routed: Architecture = {
    duration: 300,
    regions: seoulOnly(),
    elements: [createElement('user', place('user', 0)), createElement('route53', place('dns', 200)), createElement('alb', place('alb', 500)), createElement('eks', place('api', 800))],
    connections: [createConnection('c1', 'user', 'dns'), { ...createConnection('c2', 'dns', 'alb'), weight: 60, primary: true }, createConnection('c3', 'alb', 'api')],
  }

  it('AC-13 Route 53 에 이어진 리전을 복제하면 새 리전의 그 요소도 같은 Route 53 에 이어진다. 가중치는 같고 예비다', () => {
    const { architecture, created } = run(routed, COPY)
    const copies = inside(architecture, created.regionId ?? '').map(({ id }) => id)
    const out = architecture.connections.filter(({ from }) => from === 'dns')
    expect(out).toHaveLength(2)
    expect(out[0]).toBe(routed.connections[1])
    expect(out[1]).toMatchObject({ weight: 60, primary: false })
    expect(copies).toContain(out[1].to)
    expect(architecture.elements.find(({ id }) => id === out[1].to)?.name).toBe('alb')
    expect(validateArchitecture(architecture)).toEqual([])
  })
})

describe('SPEC-018 리전 지우기와 코드 바꾸기 — 명령', () => {
  const two = twoRegions()

  it('AC-10 그 리전의 요소와 닿은 연결을 모두 지우고 되돌리기 한 번에 돌아간다', () => {
    const result = edit(createEditor(two), { type: 'removeRegion', region: FIRST_REGION_ID })
    if (!result.ok) throw new Error(result.reason)
    const { regions, elements, connections } = result.editor.present
    expect(regions).toEqual([two.regions[1]])
    expect(elements.map(({ id }) => id)).toEqual(['virginia-alb', 'virginia-api', 'virginia-db', 'korea', 'us'])
    // 리전을 건너던 연결도 지워진다
    expect(connections.map(({ id }) => id)).toEqual(['c-us', 'c-virginia-api', 'c-virginia-db'])
    expect(undo(result.editor).present).toBe(two)
  })

  it('AC-10 리전이 하나이거나 없는 리전이면 받지 않는다', () => {
    expect(applyCommand(SEOUL, { type: 'removeRegion', region: FIRST_REGION_ID }, 100)).toEqual({ ok: false, reason: 'regionCount', field: null })
    expect(applyCommand(two, { type: 'removeRegion', region: 'ghost' }, 100)).toEqual({ ok: false, reason: 'unknownRegion', field: null })
  })

  it('AC-9 코드를 바꾸면 요소와 자리는 그대로이고 리전을 건너는 지연이 바뀐다', () => {
    const { architecture } = run(two, { type: 'setRegionCode', region: SECOND_REGION_ID, code: 'eu-central-1' })
    expect(architecture.elements).toBe(two.elements)
    expect(architecture.connections).toBe(two.connections)
    expect(architecture.regions).toEqual([two.regions[0], { ...two.regions[1], code: 'eu-central-1' }])
    const latency = (to: Architecture, id: string) => topologyOf(to).latencyOf(to.connections.find((connection) => connection.id === id) ?? to.connections[0])
    expect([latency(two, 'c-cross'), latency(architecture, 'c-cross')]).toEqual([0.177, 0.228])
    expect([latency(two, 'c-us'), latency(architecture, 'c-us')]).toEqual([0, 0.091])
  })

  it('AC-9 쓰고 있는 코드와 없는 리전은 받지 않는다. 제 코드 그대로면 아무것도 바뀌지 않는다', () => {
    expect(applyCommand(two, { type: 'setRegionCode', region: SECOND_REGION_ID, code: 'ap-northeast-2' }, 100)).toMatchObject({ ok: false, reason: 'duplicateRegion' })
    expect(applyCommand(two, { type: 'setRegionCode', region: 'ghost', code: 'eu-central-1' }, 100)).toMatchObject({ ok: false, reason: 'unknownRegion' })
    const same = edit(createEditor(two), { type: 'setRegionCode', region: SECOND_REGION_ID, code: 'us-east-1' })
    expect(same.ok && canUndo(same.editor)).toBe(false)
  })
})

describe('SPEC-018 리전 복제와 정리', () => {
  const spots = ({ elements }: Architecture, inRegion: boolean) => elements.filter((element) => isInRegion(element) === inRegion).map(({ id, x, y }) => [id, x, y])

  it.each(EXAMPLES.map(({ name, architecture }) => [name, architecture] as const))('정리된 "%s"를 리전 셋까지 하나씩 복제한 자리가 "정리"의 자리와 같다(틀 밖의 것은 이어진 리전들의 가운데로 간다)', (_, architecture) => {
    let copied = tidied(architecture)
    while (copied.regions.length < MAX_REGIONS) {
      const code = REGION_CODES.find((each) => !copied.regions.some((region) => region.code === each)) ?? 'us-east-1'
      copied = run(copied, { ...COPY, code }).architecture
      expect(spots(tidied(copied), true)).toEqual(spots(copied, true))
    }
  })
})

describe('SPEC-020 리전의 장애와 복제', () => {
  const outage = { start: 60, length: 120 }
  const down = run(twoRegions(), { type: 'setOutage', region: SECOND_REGION_ID, outage }).architecture

  it('장애가 걸린 리전을 복제하면 장애는 복제되지 않고, 걸린 것은 그대로다', () => {
    const { architecture, created } = run(down, { type: 'copyRegion', region: SECOND_REGION_ID, code: 'eu-central-1' })
    expect(architecture.regions.map(({ id, outage: held }) => [id, held])).toEqual([[FIRST_REGION_ID, undefined], [SECOND_REGION_ID, outage], [created.regionId, undefined]])
  })

  it('코드를 바꿔도 장애가 남고, 지웠다 되돌리면 장애째 돌아온다', () => {
    expect(run(down, { type: 'setRegionCode', region: SECOND_REGION_ID, code: 'eu-central-1' }).architecture.regions[1]).toMatchObject({ code: 'eu-central-1', outage })
    const removed = edit(createEditor(down), { type: 'removeRegion', region: SECOND_REGION_ID })
    if (!removed.ok) throw new Error(removed.reason)
    expect(removed.editor.present.regions).toHaveLength(1)
    expect(undo(removed.editor).present.regions[1].outage).toEqual(outage)
  })
})
