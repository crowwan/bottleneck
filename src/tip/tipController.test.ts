// @vitest-environment node
// 무엇이 어디에 떠 있는가: 포인터·터치·포커스·Esc 가 고르는 대상과 자리. React 를 모르는 작은 저장소다
import { describe, expect, it } from 'vitest'
import { createTipController } from './tipController'

const BLOCK = { left: 300, top: 200, right: 416, bottom: 296 }

// 대상이 바뀔 때마다 센다
function watched() {
  const tips = createTipController()
  let changes = 0
  let moves = 0
  tips.subscribe(() => (changes += 1))
  tips.subscribeAnchor(() => (moves += 1))
  return {
    tips,
    get changes() {
      return changes
    },
    get moves() {
      return moves
    },
  }
}

describe('SPEC-002 흐름 보기 — 올리면 뜨는 정보의 대상', () => {
  it('처음에는 아무것도 떠 있지 않다', () => {
    const tips = createTipController()

    expect(tips.getTarget()).toBeNull()
    expect(tips.getAnchor()).toBeNull()
  })

  it('AC-20 포인터를 올리면 그 요소가 포인터 자리에 뜬다', () => {
    const tips = createTipController()

    tips.pointerAt('db', 100, 120)

    expect(tips.getTarget()).toEqual({ id: 'db', via: 'pointer' })
    expect(tips.getAnchor()).toEqual({ left: 100, top: 120, right: 100, bottom: 120 })
  })

  it('AC-20 같은 요소 위에서 움직이면 자리만 바뀌고 대상은 그대로다(떠 있는 층만 다시 놓는다)', () => {
    const watch = watched()
    watch.tips.pointerAt('db', 100, 120)
    const target = watch.tips.getTarget()

    watch.tips.pointerAt('db', 140, 150)

    expect(watch.tips.getTarget()).toBe(target)
    expect(watch.changes).toBe(1)
    expect(watch.moves).toBe(2)
    expect(watch.tips.getAnchor()).toMatchObject({ left: 140, top: 150 })
  })

  it('AC-20 다른 요소로 옮기면 그 요소로 바뀌고, 요소를 벗어나면 사라진다', () => {
    const tips = createTipController()
    tips.pointerAt('db', 100, 120)

    tips.pointerAt('cache', 300, 120)
    expect(tips.getTarget()).toEqual({ id: 'cache', via: 'pointer' })

    tips.pointerLeave('cache')
    expect(tips.getTarget()).toBeNull()
  })

  it('AC-20 앞 요소의 벗어남이 늦게 와도 지금 떠 있는 다른 요소는 그대로다', () => {
    const tips = createTipController()
    tips.pointerAt('cache', 300, 120)

    tips.pointerLeave('db')

    expect(tips.getTarget()).toEqual({ id: 'cache', via: 'pointer' })
  })

  it('AC-24 터치로 누르면 뜨고, 벗어남(손가락을 뗌)으로는 사라지지 않고, 다른 곳을 누르면 사라진다', () => {
    const tips = createTipController()

    tips.press('db', 100, 120, 'touch')
    expect(tips.getTarget()).toEqual({ id: 'db', via: 'touch' })

    tips.pointerLeave('db')
    expect(tips.getTarget()).toEqual({ id: 'db', via: 'touch' })

    tips.clear()
    expect(tips.getTarget()).toBeNull()
  })

  it('AC-24 키보드 포커스가 가면 블록 옆에 뜨고, 포커스가 나가면 사라진다', () => {
    const tips = createTipController()

    tips.focus('db', BLOCK)
    expect(tips.getTarget()).toEqual({ id: 'db', via: 'focus' })
    expect(tips.getAnchor()).toEqual({ left: 300, top: 200, right: 416, bottom: 200 })

    tips.blur('db')
    expect(tips.getTarget()).toBeNull()
  })

  it('AC-24 Esc 로 닫으면 같은 블록에 포커스가 머무는 동안 다시 뜨지 않고, 나갔다 돌아오면 다시 뜬다', () => {
    const tips = createTipController()
    tips.focus('db', BLOCK)

    tips.dismiss()
    expect(tips.getTarget()).toBeNull()
    tips.pointerAt('db', 100, 120)
    expect(tips.getTarget()).toBeNull()

    tips.blur('db')
    tips.focus('db', BLOCK)
    expect(tips.getTarget()).toEqual({ id: 'db', via: 'focus' })
  })

  it('AC-24 포인터로 뜬 것도 Esc 로 닫히고, 그 요소를 벗어났다 다시 올리면 뜬다', () => {
    const tips = createTipController()
    tips.pointerAt('db', 100, 120)

    tips.dismiss()
    tips.pointerAt('db', 110, 120)
    expect(tips.getTarget()).toBeNull()

    tips.pointerLeave('db')
    tips.pointerAt('db', 100, 120)
    expect(tips.getTarget()).toEqual({ id: 'db', via: 'pointer' })
  })

  it('AC-24 Esc 로 닫은 요소도 다른 요소에는 뜬다', () => {
    const tips = createTipController()
    tips.pointerAt('db', 100, 120)
    tips.dismiss()

    tips.pointerAt('cache', 300, 120)

    expect(tips.getTarget()).toEqual({ id: 'cache', via: 'pointer' })
  })

  it('포인터로 뜬 것과 포커스로 뜬 것은 동시에 둘이 아니라 하나다(마지막 것)', () => {
    const tips = createTipController()
    tips.pointerAt('db', 100, 120)

    tips.focus('cache', BLOCK)
    expect(tips.getTarget()).toEqual({ id: 'cache', via: 'focus' })

    tips.pointerAt('db', 100, 120)
    expect(tips.getTarget()).toEqual({ id: 'db', via: 'pointer' })
  })

  it('포인터로 누른 블록이 포커스를 받아도 포인터 옆에 그대로 있다(누르면 포커스도 가므로)', () => {
    const tips = createTipController()
    tips.press('db', 100, 120, 'mouse')

    tips.focus('db', BLOCK)

    expect(tips.getTarget()).toEqual({ id: 'db', via: 'pointer' })
    expect(tips.getAnchor()).toMatchObject({ left: 100, top: 120 })
  })

  it('캔버스가 밀리거나 확대되면 떠 있는 것은 무엇으로 떴든 사라진다(블록이 옮겨 가 기준을 잃는다)', () => {
    const tips = createTipController()
    tips.focus('db', BLOCK)
    tips.viewportMoved()
    expect(tips.getTarget()).toBeNull()

    tips.press('db', 100, 120, 'touch')
    tips.viewportMoved()
    expect(tips.getTarget()).toBeNull()

    // 포인터를 움직이지 않고 휠로 확대하면 포인터 밑의 요소가 바뀌었을 수 있다. 앞 요소의 것을 남기지 않는다
    tips.pointerAt('db', 100, 120)
    tips.viewportMoved()
    expect(tips.getTarget()).toBeNull()
  })

  it('캔버스가 움직여 닫힌 뒤 포인터가 다시 움직이면 그 자리의 요소가 뜬다(Esc 와 달리 막지 않는다)', () => {
    const tips = createTipController()
    tips.pointerAt('db', 100, 120)
    tips.viewportMoved()

    tips.pointerAt('db', 104, 122)

    expect(tips.getTarget()).toEqual({ id: 'db', via: 'pointer' })
    expect(tips.getAnchor()).toMatchObject({ left: 104, top: 122 })
  })

  it('아무것도 떠 있지 않을 때 닫기·비우기는 알리지 않는다', () => {
    const watch = watched()

    watch.tips.dismiss()
    watch.tips.clear()
    watch.tips.viewportMoved()

    expect(watch.changes).toBe(0)
  })
})

describe('SPEC-009 빠르게 고치기 — 앱이 넘긴 포커스', () => {
  it('AC-38 떠 있던 것이 닫히고 넘긴 포커스로는 뜨지 않는다. 나갔다 다시 오면 뜬다', () => {
    const tips = createTipController()
    tips.focus('api', BLOCK)

    tips.quietly(() => tips.focus('sqs', BLOCK))
    expect(tips.getTarget()).toBeNull()

    tips.blur('sqs')
    tips.focus('sqs', BLOCK)
    expect(tips.getTarget()).toEqual({ id: 'sqs', via: 'focus' })
  })

  it('AC-38 가만히 둔 포인터로는(화면이 바뀌어 온 올림) 다시 뜨지 않고, 움직이거나 누르면 뜬다', () => {
    const tips = createTipController()
    tips.pointerSeen(100, 120)
    tips.pointerAt('api', 100, 120)
    tips.quietly(() => tips.focus('sqs', BLOCK))

    tips.pointerSeen(100, 120)
    tips.pointerAt('api', 100, 120)
    expect(tips.getTarget()).toBeNull()

    tips.pointerSeen(101, 120)
    tips.pointerAt('api', 101, 120)
    expect(tips.getTarget()).toEqual({ id: 'api', via: 'pointer' })

    tips.quietly(() => tips.focus('sqs', BLOCK))
    tips.press('api', 101, 120, 'mouse')
    expect(tips.getTarget()).toEqual({ id: 'api', via: 'pointer' })
  })
})

describe('SPEC-003 놓고 잇기 — 끄는 동안의 올리면 뜨는 정보', () => {
  it('블록을 끌기 시작하면 떠 있던 것이 닫히고, 끄는 동안에는 포인터·누르기·포커스로 뜨지 않는다', () => {
    const tips = createTipController()
    tips.pointerAt('db', 100, 120)

    tips.dragStart()
    expect(tips.getTarget()).toBeNull()

    tips.pointerAt('db', 140, 160)
    tips.press('api', 10, 10, 'mouse')
    tips.focus('cache', BLOCK)
    expect(tips.getTarget()).toBeNull()
  })

  it('놓은 뒤에는 다음 포인터 움직임에 다시 뜬다', () => {
    const tips = createTipController()
    tips.dragStart()
    tips.dragEnd()

    tips.pointerAt('db', 140, 160)

    expect(tips.getTarget()).toEqual({ id: 'db', via: 'pointer' })
  })
})
