// @vitest-environment node
// 트래픽 조작의 규칙: 발생원의 초당 양 바꾸기, 숫자 칸에 받는 값, 슬라이더의 끝 (SPEC-002 "아래 조작 줄")
import { describe, expect, it } from 'vitest'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { arrowStep, draggedTraffic, parseTraffic, sliderMax, sourcesOf } from './traffic'

describe('SPEC-002 흐름 보기 — 트래픽 바꾸기', () => {
  it('발생원 목록은 아키텍처의 발생원마다 id·이름·초당 양이다', () => {
    expect(sourcesOf(BASELINE_ARCHITECTURE)).toEqual([{ id: 'user', name: '사용자', requestsPerSecond: 500, shape: 'flat', location: 'korea' }])
  })

  it('AC-15 슬라이더의 끝은 처음 값의 4배다(기준 예시 2,000)', () => {
    expect(sliderMax(500)).toBe(2000)
  })

  it.each([
    ['1500', 1500],
    ['0', 0],
    ['0500', 500],
    [' 30 ', 30],
  ])('AC-15 숫자 칸의 "%s" 는 %s 로 받는다', (text, value) => {
    expect(parseTraffic(text)).toBe(value)
  })

  it.each(['-5', 'abc', '', '1.5', '1e3', '1,500', '12a'])('AC-15 숫자 칸의 "%s" 는 받지 않는다(음수·숫자 아닌 값)', (text) => {
    expect(parseTraffic(text)).toBeNull()
  })

  it.each([
    ['ArrowRight', 500, 510],
    ['ArrowUp', 500, 510],
    ['ArrowLeft', 500, 490],
    ['ArrowDown', 500, 490],
    // 10 의 배수가 아닌 값(숫자 칸에서 넣은 1505)도 그 자리에서 10 씩
    ['ArrowRight', 1505, 1515],
    // 끝을 넘지 않는다
    ['ArrowRight', 1995, 2000],
    ['ArrowLeft', 5, 0],
  ])('AC-15 슬라이더에서 %s 를 누르면 %s → %s (화살표 한 번에 10, 0 과 끝 사이)', (key, value, next) => {
    expect(arrowStep(key, value, 2000)).toBe(next)
  })

  it.each(['PageUp', 'PageDown', 'Home', 'End', 'Tab', 'a'])('화살표가 아닌 "%s" 는 슬라이더 표준 동작에 맡긴다(null)', (key) => {
    expect(arrowStep(key, 500, 2000)).toBeNull()
  })
})

describe('SPEC-003 놓고 잇기 — 트래픽 슬라이더를 끌어 넣은 값', () => {
  it.each([
    [1487, 2000, 1490],
    [1484, 2000, 1480],
    [3, 2000, 0],
    [1500, 2000, 1500],
  ])('AC-30 끌어 넣은 %i 는 10 단위로 맞춘다(끝 %i) → %i', (value, max, expected) => {
    expect(draggedTraffic(value, max)).toBe(expected)
  })

  it('AC-30 끝이 10 의 배수가 아니면(숫자 칸으로 1505 를 넣어 늘어난 끝) 끝까지 끈 값은 끝 그대로다', () => {
    expect(draggedTraffic(1505, 1505)).toBe(1505)
    expect(draggedTraffic(1503, 1505)).toBe(1500)
  })
})
