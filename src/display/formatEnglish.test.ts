// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { costButtonName, hourlyText, totalText } from '../cost/costText'
import { setLanguage } from '../language/language'
import { unitWords } from '../language/words/units'
import { formatCount, formatDuration, formatErrorRate, formatLength, formatLessThan, formatPercent, formatRate, formatTimes, formatWait, perSecond } from './format'
import { formatAmount, formatUsage } from './tipFormat'

beforeEach(() => setLanguage('en'))

describe('SPEC-021 영어로 보기 — 숫자와 단위', () => {
  it.each([
    ['500 req/s', '양', () => formatRate(500)],
    ['26.7 req/s', '줄이지 않는 양', () => perSecond(formatAmount(26.66))],
    ['9,999', '1만 아래', () => formatCount(9999.4)],
    ['12K', '1만부터', () => formatCount(12_345)],
    ['999K', '백만 바로 아래', () => formatCount(999_499)],
    ['1M', '반올림하면 백만', () => formatCount(999_500)],
    ['1.2M', '소수 한 자리', () => formatCount(1_234_567)],
    ['120M', '억', () => formatCount(120_000_000)],
    ['1B', '반올림하면 십억', () => formatCount(999_500_000)],
    ['68 ms', 'ms', () => formatDuration(0.068)],
    ['3.0 s', '초', () => formatDuration(3)],
    ['47 s', '긴 초', () => formatDuration(47)],
    ['12 min', '분', () => formatDuration(720)],
    ['10 h', '시간', () => formatDuration(36_000)],
    ['0.4 s', '큐의 대기', () => formatWait(0.4)],
    ['113%', '사용률', () => formatPercent(1.13)],
    ['12×', '넘치는 사용률', () => formatPercent(12)],
    ['1,200%', '줄이지 않는 사용률', () => formatUsage(12)],
    ['4×', '빠르기', () => formatTimes(4)],
    ['<0.1%', '아주 작은 오류율', () => formatErrorRate(0.0001)],
    ['<1%', '아주 작은 몫', () => formatLessThan('1%')],
    ['$0.50/hr', '비용', () => hourlyText(0.5)],
    ['/hr', '비용 단추의 단위', () => unitWords().perHourMark],
    ['$0.50/hr · $365/mo', '비용의 합', () => totalText(0.5, 365)],
  ])('AC-13 숫자의 표기가 표대로다: %s (%s)', (expected, _, textOf) => {
    expect(textOf()).toBe(expected)
  })

  it.each([
    [45, '45 s'],
    [120, '2 min'],
    [105, '1 min 45 s'],
  ])('AC-13 길이는 분과 초로 적는다: %s → %s', (seconds, expected) => {
    expect(formatLength(seconds).replaceAll('\u00a0', ' ')).toBe(expected)
  })

  it('한국어로 돌아오면 앞 버전의 표기 그대로다', () => {
    setLanguage('ko')
    expect([formatRate(500), formatCount(12_345), formatDuration(0.068), formatPercent(12), formatErrorRate(0.0001), totalText(0.5, 365), costButtonName(0.5, 365)]).toEqual([
      '초당 500', '1.2만', '68ms', '12배', '0.1% 미만', '시간당 $0.50 · 한 달 $365', '비용 시간당 $0.50, 한 달 $365. 내역 보기',
    ])
  })
})
