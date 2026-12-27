// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createPaletteDrag, DRAG_THRESHOLD } from './paletteDrag'

describe('SPEC-003 놓기 줄에서 끌기', () => {
  it('누른 뒤 문턱보다 적게 움직이면 끌기가 아니다(누르기로 친다): 끄는 동안의 요소가 없고, 놓아도 놓을 것이 없다', () => {
    const drag = createPaletteDrag()
    drag.press('compute', 100, 100)

    drag.move(100 + DRAG_THRESHOLD - 1, 100)

    expect(drag.getGhost()).toBeNull()
    expect(drag.release()).toBeNull()
    // 뒤따르는 click 은 누르기다(가운데에 놓는다)
    expect(drag.takeClick()).toBe(false)
  })

  it('문턱만큼 움직이면 끌기가 되어 끄는 동안의 요소가 포인터를 따라다닌다', () => {
    const drag = createPaletteDrag()
    drag.press('db', 100, 100)

    drag.move(100, 100 + DRAG_THRESHOLD)
    expect(drag.getGhost()).toEqual({ kind: 'db', x: 100, y: 100 + DRAG_THRESHOLD })

    drag.move(400, 300)
    expect(drag.getGhost()).toEqual({ kind: 'db', x: 400, y: 300 })
  })

  it('SPEC-015 AC-14 연결에 끼워질 자리에서는 그 표시가 있고, 움직이면 다시 알릴 때까지 풀린다', () => {
    const drag = createPaletteDrag()
    drag.setInserting(true)
    expect(drag.getGhost()).toBeNull()
    drag.press('cache', 100, 100)
    drag.move(400, 300)

    drag.setInserting(true)
    expect(drag.getGhost()).toEqual({ kind: 'cache', x: 400, y: 300, inserting: true })
    drag.move(420, 300)
    drag.setInserting(false)
    expect(drag.getGhost()).toEqual({ kind: 'cache', x: 420, y: 300 })
  })

  it('AC-4 끌다가 놓으면 놓은 종류와 포인터 자리를 돌려주고, 끄는 동안의 요소는 사라진다', () => {
    const drag = createPaletteDrag()
    drag.press('cache', 10, 10)
    drag.move(300, 200)

    expect(drag.release()).toEqual({ kind: 'cache', x: 300, y: 200 })
    expect(drag.getGhost()).toBeNull()
  })

  it('끌기 뒤에 오는 click 은 놓기로 치지 않는다(한 번만)', () => {
    const drag = createPaletteDrag()
    drag.press('cache', 10, 10)
    drag.move(300, 200)
    drag.release()

    expect(drag.takeClick()).toBe(true)
    expect(drag.takeClick()).toBe(false)
  })

  it('Esc(그만두기)면 끄는 동안의 요소가 사라지고, 그 뒤에 놓아도·click 이 와도 아무것도 놓지 않는다', () => {
    const drag = createPaletteDrag()
    drag.press('queue', 10, 10)
    drag.move(300, 200)

    drag.cancel()

    expect(drag.getGhost()).toBeNull()
    expect(drag.release()).toBeNull()
    expect(drag.takeClick()).toBe(true)
  })

  it('새로 누르면 앞의 끌기에서 남은 click 표시를 지운다(키보드 Enter 를 삼키지 않게)', () => {
    const drag = createPaletteDrag()
    drag.press('queue', 10, 10)
    drag.move(300, 200)
    drag.release()

    drag.press('queue', 10, 10)

    expect(drag.takeClick()).toBe(false)
  })

  it('끄는 동안의 요소가 생기고 움직이고 사라질 때 구독한 쪽에 알린다', () => {
    const drag = createPaletteDrag()
    let calls = 0
    drag.subscribe(() => {
      calls += 1
    })
    drag.press('source', 0, 0)
    drag.move(1, 0) // 문턱 안: 알리지 않는다
    expect(calls).toBe(0)

    drag.move(50, 0)
    drag.move(60, 0)
    drag.release()

    expect(calls).toBe(3)
  })
})
