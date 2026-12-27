import { describe, expect, it } from 'vitest'
import { FIRST_REGION_ID } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { applyCommand } from '../edit/commands'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import { addElements, elementsSelection, existingSelection, hasManyElements, isSameSelection, onlyElementId, toggleElement, type Selection } from './selection'

const API: Selection = { type: 'elements', ids: ['api'] }
const API_DB: Selection = { type: 'elements', ids: ['api', 'db'] }
const LINE: Selection = { type: 'connection', id: 'c2' }

describe('SPEC-009 여럿 고르기 — 고른 것', () => {
  it('AC-8 더하고 빼기: 없던 요소는 더하고, 고른 요소는 빼고, 마지막 하나를 빼면 고른 것이 없다', () => {
    expect(toggleElement(null, 'api')).toEqual(API)
    expect(toggleElement(API, 'db')).toEqual(API_DB)
    expect(toggleElement(API_DB, 'db')).toEqual(API)
    expect(toggleElement(API, 'api')).toBeNull()
  })

  it('AC-8 연결을 고른 채 더하면 연결을 풀고 그 요소 하나를 고른다', () => {
    expect(toggleElement(LINE, 'api')).toEqual(API)
  })

  it('AC-9 네모에 걸친 요소를 더한다. 이미 고른 것은 두 번 들어가지 않고, 걸친 것이 없으면 고른 것이 그대로다', () => {
    expect(addElements(API, ['api', 'db'])).toEqual(API_DB)
    expect(addElements(LINE, ['api'])).toEqual(API)
    expect(addElements(API_DB, [])).toBe(API_DB)
    expect(addElements(LINE, [])).toBe(LINE)
    expect(addElements(null, [])).toBeNull()
  })

  it('AC-13 하나만 골랐는가: 요소 하나일 때만 그 id 다', () => {
    expect([API, API_DB, LINE, null].map(onlyElementId)).toEqual(['api', null, null, null])
    expect([API, API_DB, LINE, null].map(hasManyElements)).toEqual([false, true, false, false])
  })

  it('아키텍처에서 사라진 것은 빠지고 남은 것만 고른 채다. 모두 있으면 같은 객체다', () => {
    const withoutDb = { ...BASELINE_ARCHITECTURE, elements: BASELINE_ARCHITECTURE.elements.filter(({ id }) => id !== 'db') }
    expect(existingSelection(withoutDb, API_DB)).toEqual(API)
    expect(existingSelection(withoutDb, elementsSelection(['db']))).toBeNull()
    expect(existingSelection({ ...BASELINE_ARCHITECTURE, connections: [] }, LINE)).toBeNull()
    expect(existingSelection(BASELINE_ARCHITECTURE, API_DB)).toBe(API_DB)
    expect(existingSelection(BASELINE_ARCHITECTURE, LINE)).toBe(LINE)
  })

  it('같은 것을 골랐는가: 종류와 id 가 모두 같을 때만', () => {
    expect(isSameSelection(API_DB, { type: 'elements', ids: ['api', 'db'] })).toBe(true)
    expect(isSameSelection(LINE, { type: 'connection', id: 'c2' })).toBe(true)
    expect(isSameSelection(null, null)).toBe(true)
    for (const other of [API, LINE, null]) expect(isSameSelection(API_DB, other)).toBe(false)
  })
})

describe('SPEC-010 캔버스의 틀 — 클러스터를 고른 것', () => {
  const CLUSTER: Selection = { type: 'cluster', region: FIRST_REGION_ID }

  it('AC-17 클러스터를 고른 동안 고른 요소는 없다', () => {
    expect(onlyElementId(CLUSTER)).toBeNull()
    expect(hasManyElements(CLUSTER)).toBe(false)
  })

  it('AC-17 클러스터와 요소를 같이 고르지 않는다: 요소를 더하면 클러스터가 풀리고, 빈 네모는 그대로 둔다', () => {
    expect(toggleElement(CLUSTER, 'api')).toEqual(API)
    expect(addElements(CLUSTER, ['api', 'db'])).toEqual(API_DB)
    expect(addElements(CLUSTER, [])).toBe(CLUSTER)
  })

  it('클러스터끼리는 같은 것이고 요소·연결과는 다르다', () => {
    expect(isSameSelection(CLUSTER, { type: 'cluster', region: FIRST_REGION_ID })).toBe(true)
    expect(isSameSelection(CLUSTER, API)).toBe(false)
    expect(isSameSelection(LINE, CLUSTER)).toBe(false)
  })

  it('Deployment 가 하나라도 있으면 고른 채이고, 모두 없어지면 풀린다', () => {
    expect(existingSelection(BASELINE_ARCHITECTURE, CLUSTER)).toBe(CLUSTER)
    const withoutApi = { ...BASELINE_ARCHITECTURE, elements: BASELINE_ARCHITECTURE.elements.filter(({ id }) => id !== 'api') }
    expect(existingSelection(withoutApi, CLUSTER)).toBeNull()
  })
})

describe('SPEC-018 리전마다 그리기 — 클러스터를 고른 것', () => {
  const VIRGINIA: Selection = { type: 'cluster', region: SECOND_REGION_ID }

  it('AC-18 다른 리전의 클러스터는 다른 것이다', () => {
    expect(isSameSelection(VIRGINIA, { type: 'cluster', region: FIRST_REGION_ID })).toBe(false)
  })

  it('AC-18 고른 클러스터의 리전에 Deployment 가 없어지면 다른 리전에 남아 있어도 풀린다', () => {
    const two = twoRegions()
    expect(existingSelection(two, VIRGINIA)).toBe(VIRGINIA)
    expect(existingSelection({ ...two, elements: two.elements.filter(({ id }) => id !== 'virginia-api') }, VIRGINIA)).toBeNull()
  })
})

describe('SPEC-018 리전을 고르고 고치기 — 고른 것', () => {
  const VIRGINIA: Selection = { type: 'region', id: SECOND_REGION_ID }

  it('같은 리전인지는 id 로 견주고, 그 리전의 클러스터와는 다른 것이다', () => {
    expect(isSameSelection(VIRGINIA, { type: 'region', id: SECOND_REGION_ID })).toBe(true)
    expect(isSameSelection(VIRGINIA, { type: 'region', id: FIRST_REGION_ID })).toBe(false)
    expect(isSameSelection(VIRGINIA, { type: 'cluster', region: SECOND_REGION_ID })).toBe(false)
  })

  it('AC-11 리전에 요소가 하나도 없으면(문서의 마지막 리전이어도 틀이 없다) 풀린다', () => {
    const two = twoRegions()
    expect(existingSelection(two, VIRGINIA)).toBe(VIRGINIA)
    expect(existingSelection({ ...two, elements: two.elements.filter(({ id }) => !id.startsWith('virginia')) }, VIRGINIA)).toBeNull()
  })

  it('AC-11 리전의 요소를 모두 다른 리전으로 옮겨 리전이 사라지면 풀린다', () => {
    const ids = ['virginia-alb', 'virginia-api', 'virginia-db']
    const moved = applyCommand(twoRegions(), { type: 'moveElements', ids, dx: 0, dy: -180, regions: new Map(ids.map((id) => [id, FIRST_REGION_ID])) }, 100)
    if (!moved.ok) throw new Error(moved.reason)
    expect(moved.architecture.regions).toHaveLength(1)
    expect(existingSelection(moved.architecture, VIRGINIA)).toBeNull()
    expect(existingSelection(moved.architecture, { type: 'region', id: FIRST_REGION_ID })).not.toBeNull()
  })
})
