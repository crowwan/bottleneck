import { describe, expect, it } from 'vitest'
import { historyKeyOf, watchPointerHeld } from './historyKeys'

type Keys = { key: string; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean }

function keyOf(keys: Keys) {
  return historyKeyOf({ metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...keys })
}

describe('SPEC-003 되돌리기 — 단축키', () => {
  it('AC-24 ⌘Z·Ctrl+Z 는 되돌리기다', () => {
    expect(keyOf({ key: 'z', metaKey: true })).toBe('undo')
    expect(keyOf({ key: 'z', ctrlKey: true })).toBe('undo')
  })

  it('AC-24 ⇧⌘Z·Ctrl+Shift+Z·Ctrl+Y 는 다시 하기다(Shift 를 누르면 글자가 대문자 Z 로 온다)', () => {
    expect(keyOf({ key: 'Z', metaKey: true, shiftKey: true })).toBe('redo')
    expect(keyOf({ key: 'z', metaKey: true, shiftKey: true })).toBe('redo')
    expect(keyOf({ key: 'Z', ctrlKey: true, shiftKey: true })).toBe('redo')
    expect(keyOf({ key: 'y', ctrlKey: true })).toBe('redo')
  })

  it('수정 키 없는 Z, Alt 를 같이 누른 것, ⌘Y 는 단축키가 아니다(브라우저 것 그대로)', () => {
    expect(keyOf({ key: 'z' })).toBeNull()
    expect(keyOf({ key: 'z', metaKey: true, altKey: true })).toBeNull()
    expect(keyOf({ key: 'y', metaKey: true })).toBeNull()
    expect(keyOf({ key: 'x', metaKey: true })).toBeNull()
  })
})

describe('SPEC-003 되돌리기 — 손동작 중인가(포인터를 누르고 있음)', () => {
  it('포인터를 누르면 손동작 중이고, 어디서 놓든(놓기·취소) 끝난다', () => {
    const held = watchPointerHeld(window)
    expect(held.now()).toBe(false)

    window.dispatchEvent(new Event('pointerdown'))
    expect(held.now()).toBe(true)
    window.dispatchEvent(new Event('pointerup'))
    expect(held.now()).toBe(false)

    window.dispatchEvent(new Event('pointerdown'))
    window.dispatchEvent(new Event('pointercancel'))
    expect(held.now()).toBe(false)
    held.stop()
  })

  it('창이 포커스를 잃으면(놓는 것을 못 받을 수 있다) 끝난 것으로 본다', () => {
    const held = watchPointerHeld(window)
    window.dispatchEvent(new Event('pointerdown'))

    window.dispatchEvent(new Event('blur'))

    expect(held.now()).toBe(false)
    held.stop()
  })

  it('누르면서 포커스가 옮겨 가도(앞 칸의 blur) 손동작 중이다', () => {
    const before = document.body.appendChild(document.createElement('button'))
    const pressed = document.body.appendChild(document.createElement('button'))
    before.focus()
    const held = watchPointerHeld(window)

    pressed.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    pressed.focus()

    expect(held.now()).toBe(true)
    held.stop()
    before.remove()
    pressed.remove()
  })

  it('멈추면 더 듣지 않는다', () => {
    const held = watchPointerHeld(window)
    held.stop()

    window.dispatchEvent(new Event('pointerdown'))

    expect(held.now()).toBe(false)
  })
})
