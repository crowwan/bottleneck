import { describe, expect, it } from 'vitest'
import { isTextField, isTypingTarget, takesSpace } from './typingTarget'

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

describe('SPEC-003 되돌리기 — ⌘Z 가 칸의 것인가', () => {
  it('글자 칸·숫자 칸에서 치는 ⌘Z 는 칸의 것이다(브라우저의 글자 되돌리기)', () => {
    expect(isTextField(input('text'))).toBe(true)
    expect(isTextField(input('number'))).toBe(true)
  })

  it('고르는 칸(제품)·슬라이더·켬/끔·단추·문서에서는 앱이 되돌린다(칸에 되돌릴 글자가 없다)', () => {
    expect(isTextField(document.createElement('select'))).toBe(false)
    expect(isTextField(input('range'))).toBe(false)
    expect(isTextField(input('checkbox'))).toBe(false)
    expect(isTextField(document.createElement('button'))).toBe(false)
    expect(isTextField(document.body)).toBe(false)
    expect(isTextField(null)).toBe(false)
  })
})

describe('SPEC-009 보는 키 — Space 가 포커스를 받은 것의 키인가', () => {
  it('AC-26 단추(안의 글자까지)·링크·고르는 칸·라디오·켬/끔·글자 칸은 그것의 키다', () => {
    const button = document.createElement('button')
    const label = button.appendChild(document.createElement('span'))
    const link = document.createElement('a')
    link.href = '#'
    for (const target of [button, label, link, document.createElement('select'), input('radio'), input('checkbox'), input('text')]) {
      expect(takesSpace(target), target.outerHTML).toBe(true)
    }
  })

  it('슬라이더·블록·문서에서는 앱이 받는다', () => {
    for (const target of [input('range'), document.createElement('div'), document.body, null]) expect(takesSpace(target)).toBe(false)
  })
})
