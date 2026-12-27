// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { FIRST_REGION_ID } from '../sim/architecture'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import { pickedRegionOf } from './pickedRegion'

describe('SPEC-018 놓기와 옮기기 — 눌러 놓을 리전', () => {
  const regionOf = (...ids: string[]) => pickedRegionOf(twoRegions(), { type: 'elements', ids })

  it('AC-12 고른 요소의 리전이다. 여럿이면 처음 고른 틀 안의 요소를, 클러스터나 리전을 골랐으면 그 리전이다', () => {
    expect(regionOf('virginia-db')).toBe(SECOND_REGION_ID)
    expect(regionOf('us', 'virginia-db', 'seoul-db')).toBe(SECOND_REGION_ID)
    expect(pickedRegionOf(twoRegions(), { type: 'cluster', region: FIRST_REGION_ID })).toBe(FIRST_REGION_ID)
    expect(pickedRegionOf(twoRegions(), { type: 'region', id: SECOND_REGION_ID })).toBe(SECOND_REGION_ID)
  })

  it('AC-12 고른 것이 없거나 틀 밖의 것 · 연결이면 정하지 않는다', () => {
    expect(regionOf('us')).toBeNull()
    expect(pickedRegionOf(twoRegions(), null)).toBeNull()
    expect(pickedRegionOf(twoRegions(), { type: 'connection', id: 'c-cross' })).toBeNull()
  })
})
