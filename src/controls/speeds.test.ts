import { describe, expect, it } from 'vitest'
import { stepSpeed } from './speeds'

describe('SPEC-009 보는 키 — 빠르기 한 칸', () => {
  it('AC-24 1배 · 4배 · 16배를 한 칸씩 오가고 끝에서는 그대로다', () => {
    expect([1, 4, 16].map((speed) => stepSpeed(speed, 1))).toEqual([4, 16, 16])
    expect([1, 4, 16].map((speed) => stepSpeed(speed, -1))).toEqual([1, 1, 4])
  })
})
