// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { servicePlaces, type InboundLine } from './servicePlace'

function line(id: string, side: InboundLine['side'], dx: number, dy: number, hasService = true): InboundLine {
  return { id, to: 'api', side, dx, dy, hasService }
}

function placeOf(side: InboundLine['side'], dx: number, dy: number) {
  return servicePlaces([line('c1', side, dx, dy)]).get('c1')
}

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — Service 이름표의 자리', () => {
  it('옆면으로 하나가 들어오면 블록 바깥쪽에, 선이 오는 쪽의 반대(곧으면 위)에 놓인다', () => {
    expect(placeOf('left', 200, 0)).toEqual({ side: 'left', x: 'before', y: 'above', row: 0, crowded: false })
    expect(placeOf('left', 200, -40)).toMatchObject({ x: 'before', y: 'above' })
    expect(placeOf('left', 200, 40)).toMatchObject({ x: 'before', y: 'below' })
    expect(placeOf('right', -200, 0)).toMatchObject({ x: 'after', y: 'above' })
    expect(placeOf('right', -200, 40)).toMatchObject({ x: 'after', y: 'below' })
  })

  it('위·아래 면으로 하나가 들어오면 블록 바깥쪽에, 선의 왼쪽(선이 왼쪽에서 오면 오른쪽)에 놓인다', () => {
    expect(placeOf('top', 0, 180)).toMatchObject({ x: 'before', y: 'above', row: 0 })
    expect(placeOf('top', 40, 180)).toMatchObject({ x: 'after', y: 'above' })
    expect(placeOf('bottom', -40, -180)).toMatchObject({ x: 'before', y: 'below' })
    expect(placeOf('bottom', 40, -180)).toMatchObject({ x: 'after', y: 'below' })
  })

  it('같은 면으로 여럿이 들어오면 앞 요소가 놓인 차례로 위아래에 쌓여 서로 겹치지 않는다', () => {
    const places = servicePlaces([line('mid', 'left', 200, 0), line('low', 'left', 200, -120), line('high', 'left', 200, 120)])

    expect(places.get('high')).toMatchObject({ y: 'above', row: 1, crowded: true })
    expect(places.get('mid')).toMatchObject({ y: 'above', row: 0, crowded: true })
    expect(places.get('low')).toMatchObject({ y: 'below', row: 0, crowded: true })
  })

  it('같은 면에 꺼내기도 닿으면 이름표는 호출에만 있고 꺼내기의 화살촉을 비킨다. 다른 면·다른 Deployment 는 보지 않는다', () => {
    const places = servicePlaces([
      line('call', 'left', 200, 0),
      line('dequeue', 'left', 200, 120, false),
      line('top', 'top', 0, 180),
      { ...line('other', 'left', 200, 0), to: 'worker' },
    ])

    expect([...places.keys()]).toEqual(['call', 'top', 'other'])
    expect(places.get('call')).toMatchObject({ y: 'above', row: 0, crowded: true })
    expect(places.get('top')).toMatchObject({ crowded: false })
    expect(places.get('other')).toMatchObject({ crowded: false })
  })
})
