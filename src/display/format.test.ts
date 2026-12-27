// @vitest-environment node
// 계산의 숫자 → 블록에 들어가는 짧은 글자. 도면 위와 뜬 정보에서 짧게 읽히게 줄인다
import { describe, expect, it } from 'vitest'
import { formatCount, formatDuration, formatElapsed, formatErrorRate, formatPercent, formatWait } from './format'

describe('SPEC-002 흐름 보기 — 숫자 표기', () => {
  describe('개수와 양', () => {
    it.each([
      [0, '0'],
      [0.4, '0'],
      [12.6, '13'],
      [1333.33, '1,333'],
      [9999.4, '9,999'],
    ])('1만 아래는 반올림한 정수에 천 단위 쉼표: %s → %s', (value, text) => {
      expect(formatCount(value)).toBe(text)
    })

    it.each([
      [9999.6, '1만'],
      [12_345, '1.2만'],
      [99_960, '10만'],
      [123_456, '12만'],
      [99_994_999, '9,999만'],
      [123_456_789, '1.2억'],
    ])('1만부터는 만·억으로 줄인다(10 아래는 소수 한 자리): %s → %s', (value, text) => {
      expect(formatCount(value)).toBe(text)
    })
  })

  describe('사용률', () => {
    it.each([
      [0, '0%'],
      [0.266, '27%'],
      [1, '100%'],
      [1.125, '113%'],
      [9.994, '999%'],
      // 기준 예시 초당 1,500 에서 API 서버의 사용률(1,500 ÷ 1,333.3…)이 계산에서 나오는 값. 오차 때문에 112% 로 내려가지 않는다
      [1.1249999999999998, '113%'],
    ])('100% 를 넘어도 그대로 보인다: %s → %s', (value, text) => {
      expect(formatPercent(value)).toBe(text)
    })

    it.each([
      [9.996, '10배'],
      [12.4, '12배'],
      [250, '250배'],
      [12_345, '1.2만배'],
    ])('1,000% 부터는 배로 줄인다: %s → %s', (value, text) => {
      expect(formatPercent(value)).toBe(text)
    })
  })

  describe('시간', () => {
    it.each([
      [0, '0ms'],
      [0.068, '68ms'],
      [0.9994, '999ms'],
      [0.9996, '1.0초'],
      [2, '2.0초'],
      [3.04, '3.0초'],
      [9.96, '10초'],
      [46.83, '47초'],
      [59.6, '1.0분'],
      [66.7, '1.1분'],
      [599.9, '10분'],
      [3599, '1.0시간'],
      [3600 * 2.5, '2.5시간'],
      [3600 * 30, '30시간'],
    ])('1초 아래는 ms, 10 아래는 소수 한 자리, 60 을 넘으면 분·시간으로: %s초 → %s', (value, text) => {
      expect(formatDuration(value)).toBe(text)
    })
  })

  describe('큐의 대기 시간', () => {
    it.each([
      [0.04, '0.0초'],
      [0.44, '0.4초'],
      [2, '2.0초'],
      [46.83, '47초'],
      [66.7, '1.1분'],
    ])('ms 없이 초부터: %s초 → %s', (value, text) => {
      expect(formatWait(value)).toBe(text)
    })
  })

  describe('지난 시간(분:초)', () => {
    it.each([
      [0, '0:00'],
      [0.05, '0:00'],
      [5.95, '0:05'],
      [60, '1:00'],
      [200, '3:20'],
      [3725, '62:05'],
    ])('초는 버리고 두 자리로: %s초 → %s', (value, text) => {
      expect(formatElapsed(value)).toBe(text)
    })
  })

  describe('오류율(위 줄·올리면 뜨는 정보)', () => {
    it.each([
      [0, '0%'],
      [0.0004, '0.1% 미만'],
      [0.004, '0.4%'],
      [0.0995, '10%'],
      [0.05, '5.0%'],
      [0.11111111111111313, '11%'],
      [1, '100%'],
    ])('%s → %s (10% 아래는 소수 한 자리, 0 이 아닌데 0.1% 아래면 "미만")', (rate, text) => {
      expect(formatErrorRate(rate)).toBe(text)
    })
  })
})
