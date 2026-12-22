// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { checkScreenText, rangeText, rejectText, screenText } from './units'

describe('SPEC-003 설정 패널의 화면 단위', () => {
  it('AC-15 자기 일 시간은 ms, 적중률·기준 사용률은 % 로 보인다(아키텍처 값은 초, 0~1)', () => {
    expect(screenText(0.06, 'ms')).toBe('60')
    expect(screenText(0.002, 'ms')).toBe('2')
    expect(screenText(0.7, '%')).toBe('70')
    expect(screenText(0.07, '%')).toBe('7')
    expect(screenText(15, '초')).toBe('15')
    expect(screenText(20000, null)).toBe('20000')
  })

  it('AC-16 화면 단위로 넣은 값을 아키텍처 값으로 바꿔 받는다', () => {
    expect(checkScreenText('workTime', 'ms', '120')).toEqual({ ok: true, value: 0.12 })
    expect(checkScreenText('hitRate', '%', '85')).toEqual({ ok: true, value: 0.85 })
    expect(checkScreenText('autoscale.targetUtilization', '%', ' 33.5 ')).toEqual({ ok: true, value: 0.335 })
    expect(checkScreenText('limit', null, '6000')).toEqual({ ok: true, value: 6000 })
  })

  it('AC-17 범위 밖의 값은 받지 않고, 받는 범위를 화면 단위의 문장으로 알린다', () => {
    expect(checkScreenText('hitRate', '%', '120')).toEqual({ ok: false, alert: '0~100 사이의 값만 받습니다' })
    expect(checkScreenText('workTime', 'ms', '-1')).toEqual({ ok: false, alert: '0 이상의 값만 받습니다' })
    expect(checkScreenText('count', null, '2.5')).toEqual({ ok: false, alert: '0 이상의 정수만 받습니다' })
  })

  it('AC-17 숫자가 아닌 글자(빈 칸·쉼표·글자)도 받지 않고 받는 범위를 알린다', () => {
    for (const text of ['', 'abc', '1,000', '1e3', '0x10']) {
      expect(checkScreenText('limit', null, text)).toEqual({ ok: false, alert: '0 이상의 값만 받습니다' })
    }
  })

  it('SPEC-006 AC-32 최소가 최대보다 커서 받지 않은 것은 파드·노드의 줄 이름으로, 범위 밖은 그 줄의 범위로 알린다', () => {
    expect(rejectText('minAboveMax', 'autoscale.max', null)).toBe('파드 최소는 파드 최대보다 클 수 없습니다')
    expect(rejectText('nodeMinAboveMax', 'nodes.max', null)).toBe('노드 최소는 노드 최대보다 클 수 없습니다')
    expect(rejectText('outOfRange', 'nodes.podsPerNode', null)).toBe('1~32 사이의 정수만 받습니다')
  })

  it('받는 범위 문장: 끝이 있으면 "~ 사이", 정수만이면 "정수만", 큰 수는 쉼표', () => {
    expect(rangeText({ min: 0, max: 5, integer: true }, null)).toBe('0~5 사이의 정수만 받습니다')
    expect(rangeText({ min: 0.1, max: 60, integer: false }, '초')).toBe('0.1~60 사이의 값만 받습니다')
    expect(rangeText({ min: 1, max: 1000, integer: false }, null)).toBe('1~1,000 사이의 값만 받습니다')
    expect(rangeText({ min: 0, max: 1, integer: false }, '%')).toBe('0~100 사이의 값만 받습니다')
    expect(rangeText({ min: 0, max: Number.POSITIVE_INFINITY, integer: true }, null)).toBe('0 이상의 정수만 받습니다')
  })
})
