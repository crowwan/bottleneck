import { describe, expect, it } from 'vitest'
import { pickerPlace } from './pickerPlace'

// 보이는 곳(0,0)~(1000,600), ＋ 는 지름 24, 판은 ＋ 아래 4px 에 180×160, 왼쪽 끝을 ＋ 의 왼쪽 끝에 맞춘다
const BOUND = { left: 0, top: 0, right: 1000, bottom: 600 }
const SPACING = { gap: 4, edge: 8 }
const SIZE = { width: 180, height: 160 }

function plusAt(x: number, y: number) {
  return { left: x, top: y, right: x + 24, bottom: y + 24 }
}

describe('SPEC-003 ＋ 의 종류 판 자리', () => {
  it('AC-13 보이는 곳 안에 들어가면 ＋ 아래에, 왼쪽 끝을 맞춰 놓는다', () => {
    expect(pickerPlace(plusAt(300, 200), SIZE, BOUND, SPACING)).toEqual({ left: 300, top: 228 })
  })

  it('AC-13 오른쪽 끝(여백 8 안)을 넘으면 가로만 뒤집는다(오른쪽 끝을 ＋ 의 오른쪽 끝에)', () => {
    expect(pickerPlace(plusAt(900, 200), SIZE, BOUND, SPACING)).toEqual({ left: 924 - 180, top: 228 })
  })

  it('AC-13 아래 끝을 넘으면 세로만 뒤집는다(＋ 위로)', () => {
    expect(pickerPlace(plusAt(300, 450), SIZE, BOUND, SPACING)).toEqual({ left: 300, top: 450 - 4 - 160 })
  })

  it('AC-13 오른쪽 아래 모서리에서는 두 축 모두 뒤집는다', () => {
    expect(pickerPlace(plusAt(900, 450), SIZE, BOUND, SPACING)).toEqual({ left: 744, top: 286 })
  })
})

describe('SPEC-014 ＋ 의 종류 판 — 조각에 닿으면 뒤집기', () => {
  it('보이는 곳이 안쪽 영역이면 그 끝에서 뒤집는다', () => {
    const inner = { left: 316, top: 76, right: 1188, bottom: 456 }
    expect(pickerPlace(plusAt(1100, 380), SIZE, inner, SPACING)).toEqual({ left: 1124 - 180, top: 380 - 4 - 160 })
  })

  it('뒤집어도 들어가지 않으면 끝 여백에 붙인다', () => {
    const small = { left: 0, top: 0, right: 200, bottom: 250 }
    expect(pickerPlace(plusAt(100, 100), SIZE, small, SPACING)).toEqual({ left: 200 - 8 - 180, top: 250 - 8 - 160 })
  })
})
