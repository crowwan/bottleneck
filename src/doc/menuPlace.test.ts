// @vitest-environment node
// 이름 메뉴의 자리: 단추 아래 왼쪽 끝을 맞추고, 화면 오른쪽 끝을 넘으면 화면 끝에 맞춘다 (SPEC-004 "이름 메뉴", AC-14)
import { describe, expect, it } from 'vitest'
import { menuShift } from './menuPlace'

const EDGE = 8

describe('SPEC-004 저장과 예시 — 이름 메뉴의 자리', () => {
  it('화면 안에 들면 단추 왼쪽 끝에 맞춘다(옮기지 않는다)', () => {
    expect(menuShift({ left: 120, width: 296 }, 1280, EDGE)).toBe(0)
  })

  it('딱 끝 여백까지 닿으면 옮기지 않는다', () => {
    expect(menuShift({ left: 76, width: 296 }, 380, EDGE)).toBe(0)
  })

  it('AC-14 폭 390 에서 화면 오른쪽 끝을 넘으면 오른쪽 끝을 화면 끝 여백에 맞춘다', () => {
    // 120 + 296 = 416 이 390 − 8 = 382 를 34 넘는다
    expect(menuShift({ left: 120, width: 296 }, 390, EDGE)).toBe(-34)
  })

  it('메뉴가 화면보다 넓어도 왼쪽 끝 여백보다 왼쪽으로 가지 않는다', () => {
    expect(menuShift({ left: 120, width: 400 }, 390, EDGE)).toBe(-112)
  })
})
