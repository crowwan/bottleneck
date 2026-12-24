// 클러스터 틀의 네모(SPEC-010 "캔버스의 틀"). 실제로 블록과 이름표가 들어오는지는 e2e/cluster-frame.spec.ts 가 잰다
import { describe, expect, it } from 'vitest'
import { BLOCK_SIZE, LABEL_SPACE } from '../edit/footprint'
import { createConnection, type SimElement } from '../sim/architecture'
import { createElement } from '../sim/products'
import { clusterFrameOf, FRAME_HEAD_H, FRAME_MIN_W, FRAME_PAD, SERVICE_BREATHING } from './frameRect'
import { EDGE_GAP } from './connectionLine'
import { SERVICE_ARROW, SERVICE_RISE, SERVICE_SIZE } from './servicePlace'

function eks(x: number, y: number, name = 'api'): SimElement {
  return createElement('eks', { id: `${name}-${x}-${y}`, name, x, y })
}

function frameOf(...elements: SimElement[]) {
  const frame = clusterFrameOf({ elements, connections: [] })
  if (frame === null) throw new Error('틀이 없다')
  return { left: frame.x, top: frame.y, right: frame.x + frame.width, bottom: frame.y + frame.height }
}

describe('SPEC-010 캔버스의 틀 — 네모', () => {
  it('AC-14 Deployment 가 없으면 틀이 없다. Lambda 컴퓨트와 다른 종류는 Deployment 가 아니다', () => {
    expect(clusterFrameOf({ elements: [], connections: [] })).toBeNull()
    expect(clusterFrameOf({ elements: [createElement('lambda', { id: 'l', name: '작업', x: 0, y: 0 }), createElement('rdsSmall', { id: 'd', name: 'DB', x: 200, y: 0 })], connections: [] })).toBeNull()
  })

  it('AC-14 모든 Deployment 의 블록과 이름표를 여백을 두고 감싸고, 위에는 머리와 배지의 자리를 더 둔다', () => {
    const { left, top, right, bottom } = frameOf(eks(0, 0), eks(400, 180))

    expect(left).toBe(-FRAME_PAD)
    expect(right).toBe(400 + BLOCK_SIZE.width + FRAME_PAD)
    expect(bottom).toBe(180 + BLOCK_SIZE.height + LABEL_SPACE + FRAME_PAD)
    // 블록 위의 배지(19px + 띄움 4px)가 머리를 가리지 않는다
    expect(-top).toBeGreaterThanOrEqual(FRAME_HEAD_H + 23)
  })

  it('AC-14 틀 밖에 놓인 다른 종류는 틀의 크기에 들지 않는다', () => {
    const alone = clusterFrameOf({ elements: [eks(200, 0), eks(200, 180)], connections: [] })
    const others = [createElement('user', { id: 'u', name: '사용자', x: -900, y: 0 }), createElement('lambda', { id: 'l', name: '작업', x: 900, y: 900 })]

    expect(clusterFrameOf({ elements: [...others, eks(200, 0), eks(200, 180)], connections: [] })).toEqual(alone)
  })

  it('AC-14 하나뿐이어도 머리의 글자가 들어갈 폭이고, 블록은 가운데에 있다', () => {
    const { left, right } = frameOf(eks(100, 0))

    expect(right - left).toBe(FRAME_MIN_W)
    expect((left + right) / 2).toBe(100 + BLOCK_SIZE.width / 2)
  })

  it('AC-14 이름이 블록보다 길면 이름표가 들어오게 양옆으로 넓어진다', () => {
    const name = '주문과 결제와 배송을 모두 맡는 아주 긴 이름의 서버'
    const short = frameOf(eks(0, 0), eks(300, 0))
    const long = frameOf(eks(0, 0, name), eks(300, 0))

    expect(long.left).toBeLessThan(short.left)
    // 긴 이름표가 왼쪽 블록의 것이라 오른쪽 끝은 그대로다
    expect(long.right).toBe(short.right)
  })

  it('AC-15 블록을 바깥으로 옮기면 커지고 안으로 옮기면 줄어든다', () => {
    const before = frameOf(eks(0, 0), eks(300, 0))

    expect(frameOf(eks(0, 0), eks(400, 60))).toEqual({ ...before, right: before.right + 100, bottom: before.bottom + 60 })
    expect(frameOf(eks(0, 0), eks(240, 0))).toEqual({ ...before, right: before.right - 60 })
  })

  it('Service 이름표가 여백보다 나가는 쪽만 넓어지고, 위에서 들어오면 머리가 이름표 위에 있다', () => {
    const api = eks(400, 400)
    const plain = frameOf(api)
    const calledFrom = (...spots: ReadonlyArray<readonly [number, number]>) => {
      const users = spots.map(([x, y], index) => createElement('user', { id: `u${index}`, name: '사용자', x, y }))
      const frame = clusterFrameOf({ elements: [api, ...users], connections: users.map(({ id }) => createConnection(`c-${id}`, id, api.id)) })
      if (frame === null) throw new Error('틀이 없다')
      return { left: frame.x, top: frame.y, right: frame.x + frame.width, bottom: frame.y + frame.height }
    }

    // 하나가 옆에서 들어오면 이미 드는 폭이라 그대로다
    expect(calledFrom([200, 400])).toEqual(plain)
    expect(calledFrom([600, 400])).toEqual(plain)
    // 여럿이면 화살촉까지 비킨 만큼 그쪽만
    const crowded = calledFrom([200, 300], [200, 400], [200, 500])
    expect(crowded).toEqual({ ...plain, left: 400 - EDGE_GAP - SERVICE_ARROW - SERVICE_SIZE.width - SERVICE_BREATHING })
    expect(calledFrom([400, 100])).toEqual({ ...plain, top: 400 - EDGE_GAP - SERVICE_RISE - SERVICE_SIZE.height - FRAME_HEAD_H })
    expect(calledFrom([400, 700]).bottom).toBeCloseTo(400 + BLOCK_SIZE.height + EDGE_GAP + SERVICE_RISE + SERVICE_SIZE.height + FRAME_PAD) // 아래 여백에는 영역 띠가 있다(SPEC-016)
  })
})
