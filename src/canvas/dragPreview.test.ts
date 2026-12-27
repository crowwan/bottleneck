// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { shiftElements } from '../edit/fit'
import { FIRST_REGION_ID } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import type { DiagramFrameKind } from '../frames/diagramRects'
import { dragPreviewOf, NO_PREVIEW } from './dragPreview'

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
    expect(dragPreviewOf(BASELINE_ARCHITECTURE, null)).toBe(NO_PREVIEW)
  })

  it('AC-12 옮겨질 자리가 있을 때만 그 자리를 보인다. 가까이 없으면 돌아갈 자리다', () => {
    expect(dragging(['db'], 40, 0).spots).toEqual([])
    expect(dragging(['db'], -720, 0).spots).toEqual([{ x: 700, y: 160 }])
    expect(dragging(['db'], -2000, 0).spots).toEqual([expect.objectContaining({ id: 'db', x: 940, y: 0 })])
  })

  it('AC-12 놓기 조각에서 끌어온 종류도 같다', () => {
    expect(dragPreviewOf(BASELINE_ARCHITECTURE, { kind: 'db', spot: { x: 740, y: 180 } })).toEqual({ homes: [home('data')], spots: [] })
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
})
