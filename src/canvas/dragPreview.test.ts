// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { shiftElements } from '../edit/fit'
import { FIRST_REGION_ID } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { routedRegions, SECOND_REGION_ID, twoRegions } from '../test/architectures'
import type { DiagramFrameKind } from '../frames/diagramRects'
import { dragPreviewOf } from './dragPreview'

const home = (kind: DiagramFrameKind, region = FIRST_REGION_ID) => ({ region, kind })

// 끌기 전의 자리에서 그만큼 끌고 있는 것
function dragging(ids: readonly string[], x: number, y: number) {
  const now = { ...BASELINE_ARCHITECTURE, elements: shiftElements(BASELINE_ARCHITECTURE.elements, new Set(ids), { x, y }) }
  return dragPreviewOf(now, { ids, before: BASELINE_ARCHITECTURE })
}

describe('SPEC-016 맞는 자리 — 끄는 동안의 표시', () => {
  it('AC-12 들 틀은 가장 안쪽 틀이고(SQS 는 리전, 틀 밖의 것은 없다), 여럿이면 저마다의 틀이다', () => {
    expect(dragging(['db'], 0, 0).homes).toEqual([home('data')])
    expect(dragging(['queue'], 0, 0).homes).toEqual([home('region')])
    expect(dragging(['user'], 0, 0).homes).toEqual([])
    expect(dragging(['alb', 'cache', 'db'], 0, 0).homes).toEqual([home('public'), home('data')])
    expect(dragPreviewOf(BASELINE_ARCHITECTURE, null)).toEqual({ homes: [], spots: [], layout: BASELINE_ARCHITECTURE })
  })

  it('AC-12 옮겨질 자리가 있을 때만 그 자리를 보인다. 가까이 없으면 돌아갈 자리다', () => {
    expect(dragging(['db'], 40, 0).spots).toEqual([])
    expect(dragging(['db'], -720, 0).spots).toEqual([{ x: 700, y: 160 }])
    expect(dragging(['db'], -2000, 0).spots).toEqual([expect.objectContaining({ id: 'db', x: 940, y: 0 })])
  })

  it('AC-12 놓기 조각에서 끌어온 종류도 같다', () => {
    expect(dragPreviewOf(BASELINE_ARCHITECTURE, { kind: 'db', spot: { x: 740, y: 180 } })).toMatchObject({ homes: [home('data')], spots: [] })
    const over = dragPreviewOf(BASELINE_ARCHITECTURE, { kind: 'db', spot: { x: 220, y: 0 } })
    expect(over.spots).toEqual([expect.objectContaining({ kind: 'db', x: 700, y: 160 })])
  })
})

describe('SPEC-018 리전마다 그리기 — 끄는 동안의 표시', () => {
  it('AC-16 들 틀은 제 리전의 것뿐이다', () => {
    const two = twoRegions()
    expect(dragPreviewOf(two, { ids: ['virginia-db'], before: two }).homes).toEqual([home('data', SECOND_REGION_ID)])
    expect(dragPreviewOf(two, { ids: ['seoul-alb', 'virginia-alb'], before: two }).homes).toEqual([home('public'), home('public', SECOND_REGION_ID)])
  })

  // 버지니아의 것을 그 자리에서 그만큼 끌고 있다
  function crossing(ids: readonly string[], by: { x: number; y: number }, two = twoRegions()) {
    return dragPreviewOf({ ...two, elements: shiftElements(two.elements, new Set(ids), by) }, { ids, before: two })
  }

  it('AC-13 다른 리전의 틀 안으로 끌면 그 리전의 틀이 들 틀이고, 틀도 그 리전의 것으로 그린다. 벗어나면 제 리전으로 돌아온다', () => {
    const over = crossing(['virginia-db'], { x: 0, y: -260 })
    expect(over.homes).toEqual([home('data')])
    expect(over.layout.elements.find(({ id }) => id === 'virginia-db')).toMatchObject({ region: FIRST_REGION_ID })
    const back = crossing(['virginia-db'], { x: 20, y: 0 })
    expect(back.homes).toEqual([home('data', SECOND_REGION_ID)])
  })

  it('AC-13 Route 53 이 이미 이어진 리전으로는 옮겨지지 않는다: 들 틀은 제 리전이고 옮겨질 자리는 끌기 전 자리다', () => {
    const over = crossing(['virginia-alb'], { x: 0, y: -260 }, routedRegions())
    expect(over.homes).toEqual([home('public', SECOND_REGION_ID)])
    expect(over.spots).toEqual([expect.objectContaining({ id: 'virginia-alb', x: 420, y: 360 })])
  })

  it('AC-12 놓기 조각에서 끌어온 종류도 그 자리의 리전이다', () => {
    expect(dragPreviewOf(twoRegions(), { kind: 'db', spot: { x: 740, y: 400 } }).homes).toEqual([home('data', SECOND_REGION_ID)])
    expect(dragPreviewOf(twoRegions(), { kind: 'db', spot: { x: 740, y: 20 } }).homes).toEqual([home('data')])
  })
})
