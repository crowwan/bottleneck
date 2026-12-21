import { describe, expect, it } from 'vitest'
import { isTypingTarget } from './typingTarget'

function input(type: string): HTMLInputElement {
  const element = document.createElement('input')
  element.type = type
  return element
}

describe('SPEC-003 지우기 — 키가 칸의 것인가', () => {
  it('AC-23 글자 칸·숫자 칸·고르는 칸은 칸의 것이다(앱이 지우지 않는다)', () => {
    expect(isTypingTarget(input('text'))).toBe(true)
    expect(isTypingTarget(input('number'))).toBe(true)
    expect(isTypingTarget(document.createElement('select'))).toBe(true)
  })

  it('AC-23 슬라이더·켬/끔·단추·블록·문서는 칸이 아니다(Delete 가 고른 것을 지운다)', () => {
    expect(isTypingTarget(input('range'))).toBe(false)
    expect(isTypingTarget(input('checkbox'))).toBe(false)
    expect(isTypingTarget(document.createElement('button'))).toBe(false)
    expect(isTypingTarget(document.createElement('div'))).toBe(false)
    expect(isTypingTarget(document.body)).toBe(false)
    expect(isTypingTarget(null)).toBe(false)
  })
})
