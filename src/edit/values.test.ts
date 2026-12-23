// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { checkValue } from './values'

describe('SPEC-003 설정값 하나의 검사', () => {
  it('AC-17 범위 안의 값은 받는다', () => {
    expect(checkValue('count', 12)).toEqual({ ok: true })
    expect(checkValue('hitRate', 0.5)).toEqual({ ok: true })
    expect(checkValue('timeout', 60)).toEqual({ ok: true })
    expect(checkValue('retries', 5)).toEqual({ ok: true })
  })

  it('AC-17 범위를 벗어난 값은 받지 않고, 알림 글자를 만들 수 있게 받는 범위(최소·최대)를 돌려준다', () => {
    expect(checkValue('hitRate', 1.2)).toEqual({ ok: false, range: { min: 0, max: 1, integer: false } })
    expect(checkValue('autoscale.targetUtilization', -0.1)).toEqual({ ok: false, range: { min: 0, max: 1, integer: false } })
    expect(checkValue('timeout', 0.05)).toEqual({ ok: false, range: { min: 0.1, max: 60, integer: false } })
    expect(checkValue('workTime', -1)).toEqual({ ok: false, range: { min: 0, max: Number.POSITIVE_INFINITY, integer: false } })
  })

  it('AC-17 재시도와 개수를 세는 값(개수·동시 처리 수·자동 확장 최소·최대)은 정수만 받는다', () => {
    expect(checkValue('retries', 2.5)).toEqual({ ok: false, range: { min: 0, max: 5, integer: true } })
    const countRange = { min: 0, max: Number.POSITIVE_INFINITY, integer: true }
    for (const field of ['count', 'concurrency', 'autoscale.min', 'autoscale.max'] as const) {
      expect(checkValue(field, 2.5)).toEqual({ ok: false, range: countRange })
      expect(checkValue(field, 3)).toEqual({ ok: true })
    }
  })

  it('SPEC-006 AC-11 노드 설정의 범위: 노드 최소·최대 1~100 의 정수, 뜨는 시간 0 이상', () => {
    for (const field of ['nodes.min', 'nodes.max'] as const) {
      expect(checkValue(field, 0)).toEqual({ ok: false, range: { min: 1, max: 100, integer: true } })
    }
    expect(checkValue('nodes.startupTime', -1)).toEqual({ ok: false, range: { min: 0, max: Number.POSITIVE_INFINITY, integer: false } })
  })

  it('SPEC-012 AC-2 요청량의 범위: CPU 10~8,000m, 메모리 16~32,768Mi 의 정수', () => {
    for (const [field, min, max] of [['requests.cpu', 10, 8000], ['requests.memory', 16, 32_768]] as const) {
      expect([min, max].map((value) => checkValue(field, value).ok)).toEqual([true, true])
      for (const value of [min - 1, max + 1, 100.5]) expect(checkValue(field, value)).toEqual({ ok: false, range: { min, max, integer: true } })
    }
  })

  it('SPEC-008 AC-21 확장 방식의 새 값의 범위: 맡을 건수 1~10,000 의 정수, 깨우는 주기·부르기까지 1~600초, 줄이기 전 기다림·빈 노드를 지우기까지 0~3,600초', () => {
    expect(checkValue('autoscale.perPod', 0)).toEqual({ ok: false, range: { min: 1, max: 10_000, integer: true } })
    for (const field of ['autoscale.wakeInterval', 'nodes.callInterval'] as const) {
      expect(checkValue(field, 0.5)).toEqual({ ok: false, range: { min: 1, max: 600, integer: false } })
    }
    for (const field of ['autoscale.scaleDownWait', 'nodes.emptyWait'] as const) {
      expect(checkValue(field, 3601)).toEqual({ ok: false, range: { min: 0, max: 3600, integer: false } })
    }
  })

  it('AC-17 숫자가 아닌 값(NaN·무한대)은 받지 않는다', () => {
    expect(checkValue('workTime', Number.NaN).ok).toBe(false)
    expect(checkValue('limit', Number.POSITIVE_INFINITY).ok).toBe(false)
  })
})
