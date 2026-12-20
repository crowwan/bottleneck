// @vitest-environment node
// 올리면 뜨는 정보의 자리: 기준(포인터 또는 블록)·뜬 것의 크기·화면 크기 → 왼쪽 위 좌표
import { describe, expect, it } from 'vitest'
import { placeTip, pointAnchor, sideAnchor } from './placeTip'

const VIEWPORT = { width: 1280, height: 720 }
const SIZE = { width: 232, height: 200 }
const SPACING = { gap: 16, edge: 8 }

describe('SPEC-002 흐름 보기 — 올리면 뜨는 정보의 자리', () => {
  it('AC-20 포인터의 오른쪽 아래에 간격만큼 떨어져 뜬다', () => {
    expect(placeTip(pointAnchor(100, 120), SIZE, VIEWPORT, SPACING)).toEqual({ left: 116, top: 136 })
  })

  it('AC-21 오른쪽 끝 가까이에서는 포인터의 왼쪽으로 뒤집힌다', () => {
    // 1100 + 16 + 232 = 1348 > 1280 − 8
    expect(placeTip(pointAnchor(1100, 120), SIZE, VIEWPORT, SPACING)).toEqual({ left: 1100 - 16 - 232, top: 136 })
  })

  it('AC-21 아래 끝 가까이에서는 포인터의 위로 뒤집힌다', () => {
    // 600 + 16 + 200 = 816 > 720 − 8
    expect(placeTip(pointAnchor(100, 600), SIZE, VIEWPORT, SPACING)).toEqual({ left: 116, top: 600 - 16 - 200 })
  })

  it('AC-21 오른쪽 아래 구석에서는 둘 다 뒤집혀 화면 안에 들어온다', () => {
    const place = placeTip(pointAnchor(1270, 710), SIZE, VIEWPORT, SPACING)

    expect(place).toEqual({ left: 1270 - 16 - 232, top: 710 - 16 - 200 })
  })

  it('AC-21 끝에 딱 닿는 자리(끝 여백까지)는 뒤집지 않는다', () => {
    // 1024 + 16 + 232 = 1272 = 1280 − 8
    expect(placeTip(pointAnchor(1024, 120), SIZE, VIEWPORT, SPACING).left).toBe(1040)
    expect(placeTip(pointAnchor(1025, 120), SIZE, VIEWPORT, SPACING).left).toBe(1025 - 16 - 232)
  })

  it('AC-21 뒤집어도 들어가지 않는 좁은 화면(폭 390)에서는 원래 쪽(오른쪽·아래) 끝 여백에 붙여 화면 밖으로 나가지 않는다', () => {
    const narrow = { width: 390, height: 300 }
    const place = placeTip(pointAnchor(200, 150), SIZE, narrow, SPACING)

    // 오른쪽 200 + 16 + 232 > 382, 왼쪽 200 − 16 − 232 < 8 → 오른쪽 끝 여백 안쪽(390 − 8 − 232). 위아래도 같다
    expect(place).toEqual({ left: 150, top: 92 })
  })

  it('AC-21 뜬 것이 화면보다 크면 왼쪽·위 끝 여백에 붙인다(앞머리가 보이게)', () => {
    expect(placeTip(pointAnchor(100, 100), SIZE, { width: 200, height: 150 }, SPACING)).toEqual({ left: 8, top: 8 })
  })

  it('AC-24 포커스로 뜰 때는 블록의 오른쪽 옆, 블록 위 끝에서 간격만큼 내려온 자리에 뜬다', () => {
    const block = { left: 300, top: 200, right: 416, bottom: 296 }

    expect(placeTip(sideAnchor(block), SIZE, VIEWPORT, SPACING)).toEqual({ left: 432, top: 216 })
  })

  it('AC-21 포커스로 뜬 것도 오른쪽 끝에서는 블록의 왼쪽 옆으로 뒤집힌다', () => {
    const block = { left: 1100, top: 200, right: 1216, bottom: 296 }

    expect(placeTip(sideAnchor(block), SIZE, VIEWPORT, SPACING).left).toBe(1100 - 16 - 232)
  })
})
