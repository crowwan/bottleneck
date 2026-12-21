import { describe, expect, it } from 'vitest'
import { pickerFlip } from './pickerFlip'

// 캔버스(0,0)~(1000,600), ＋ 는 지름 24, 판은 ＋ 아래 4px 에 180×160, 왼쪽 끝을 ＋ 의 왼쪽 끝에 맞춘다
const BOUND = { left: 0, top: 0, right: 1000, bottom: 600 }
const EDGE = 8

function plusAt(x: number, y: number) {
  return { left: x, top: y, right: x + 24, bottom: y + 24 }
}

function pickerUnder(plus: { left: number; bottom: number }) {
  return { left: plus.left, top: plus.bottom + 4, right: plus.left + 180, bottom: plus.bottom + 4 + 160 }
}

describe('SPEC-003 ＋ 의 종류 판 자리', () => {
  it('AC-13 캔버스 안에 들어가면 뒤집지 않는다(＋ 아래, 왼쪽 끝 맞춤)', () => {
    const plus = plusAt(300, 200)

    expect(pickerFlip(pickerUnder(plus), plus, BOUND, EDGE)).toEqual({ x: false, y: false })
  })

  it('AC-13 오른쪽 끝(여백 8 안)을 넘으면 가로만 뒤집는다(오른쪽 끝을 ＋ 의 오른쪽 끝에)', () => {
    const plus = plusAt(900, 200)

    expect(pickerFlip(pickerUnder(plus), plus, BOUND, EDGE)).toEqual({ x: true, y: false })
  })

  it('AC-13 아래 끝을 넘으면 세로만 뒤집는다(＋ 위로)', () => {
    const plus = plusAt(300, 450)

    expect(pickerFlip(pickerUnder(plus), plus, BOUND, EDGE)).toEqual({ x: false, y: true })
  })

  it('AC-13 오른쪽 아래 모서리에서는 두 축 모두 뒤집는다', () => {
    const plus = plusAt(900, 450)

    expect(pickerFlip(pickerUnder(plus), plus, BOUND, EDGE)).toEqual({ x: true, y: true })
  })

  it('뒤집어도 반대쪽 끝을 넘으면(캔버스가 판보다 작다) 뒤집지 않는다', () => {
    const plus = plusAt(100, 100)
    const small = { left: 0, top: 0, right: 200, bottom: 250 }

    expect(pickerFlip(pickerUnder(plus), plus, small, EDGE)).toEqual({ x: false, y: false })
  })
})
