// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { elementsSelection } from '../canvas/selection'
import { FIRST_REGION_ID } from '../sim/architecture'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import { CLUSTER_PICK, pickOf, remainingPick, selectionOfPick } from './insidePick'

const TWO = twoRegions()

describe('SPEC-018 리전마다 그리기 — 클러스터 안에서 고른 것', () => {
  it('AC-18 고른 Deployment 는 들어간 리전의 것일 때만 이어진다', () => {
    const virginia = elementsSelection(['virginia-api'])
    expect(pickOf(TWO, virginia, SECOND_REGION_ID)).toEqual({ type: 'deployment', id: 'virginia-api' })
    expect(pickOf(TWO, virginia, FIRST_REGION_ID)).toBe(CLUSTER_PICK)
    expect(remainingPick(TWO, { type: 'deployment', id: 'seoul-api' }, SECOND_REGION_ID)).toBe(CLUSTER_PICK)
  })

  it('AC-18 클러스터를 고른 카드는 들어간 리전의 것이다', () => {
    expect(selectionOfPick(CLUSTER_PICK, SECOND_REGION_ID)).toEqual({ type: 'cluster', region: SECOND_REGION_ID })
  })
})
