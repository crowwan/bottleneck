import { describe, expect, it } from 'vitest'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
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
