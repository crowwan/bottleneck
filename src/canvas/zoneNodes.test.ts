// @vitest-environment node
// 클러스터 틀의 영역 띠(SPEC-016): 노드 → 영역마다의 수, 폭에 드는 네모의 수. 앱에서 도는 것은 src/AppClusterFrame.test.tsx
import { describe, expect, it } from 'vitest'
import { FRAME_MIN_W } from '../frames/frameRect'
import { drawnNodesOf, zoneBandLabel, zoneNodesOf, zoneRoomOf } from './zoneNodes'

const nodes = (...ups: boolean[]) => ups.map((up, index) => ({ number: index + 1, up }))

describe('SPEC-016 영역 띠', () => {
  it('AC-6 노드를 번호 차례로 돌아가며 2a · 2b · 2c 에 세고, 뜬 것과 뜨는 중을 가른다. 노드가 없는 영역도 있다', () => {
    expect(zoneNodesOf(nodes(true))).toEqual([
      { zone: 'a', up: 1, starting: 0 },
      { zone: 'b', up: 0, starting: 0 },
      { zone: 'c', up: 0, starting: 0 },
    ])
    expect(zoneNodesOf(nodes(true, true, false, true, false))).toEqual([
      { zone: 'a', up: 2, starting: 0 },
      { zone: 'b', up: 1, starting: 1 },
      { zone: 'c', up: 0, starting: 1 },
    ])
  })

  it('AC-6 읽히는 이름에 영역마다의 노드 수가 있다', () => {
    expect(zoneBandLabel(zoneNodesOf(nodes(true, true, true, false)), 'ap-northeast-2')).toBe('가용 영역마다의 노드: 2a 1 뜨는 중 1, 2b 1, 2c 1')
    expect(zoneBandLabel(zoneNodesOf(nodes(true)), 'ap-northeast-1')).toBe('가용 영역마다의 노드: 1a 1, 1c 0, 1d 0') // SPEC-018
  })

  it('가장 좁은 틀에도 영역마다 넷까지 들고, 넓으면 더 든다. 넘치면 뒤를 "+N" 의 자리로 비운다', () => {
    expect(zoneRoomOf(FRAME_MIN_W)).toBe(4)
    expect(zoneRoomOf(2 * FRAME_MIN_W)).toBeGreaterThan(8)
    expect(drawnNodesOf({ zone: 'a', up: 3, starting: 1 }, 4)).toEqual({ up: 3, starting: 1, more: 0 })
    expect(drawnNodesOf({ zone: 'a', up: 4, starting: 2 }, 4)).toEqual({ up: 2, starting: 0, more: 4 })
    expect(drawnNodesOf({ zone: 'a', up: 1, starting: 5 }, 4)).toEqual({ up: 1, starting: 1, more: 4 })
  })
})
