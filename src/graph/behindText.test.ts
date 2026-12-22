import { describe, expect, it } from 'vitest'
import { behindTimeText } from './behindText'

describe('SPEC-008 못 따라간 동안의 글자', () => {
  it.each([
    [{ now: 105, previous: 180 }, '못 따라간 동안 1:45 · 앞 시험 3:00'],
    [{ now: 105, previous: null }, '못 따라간 동안 1:45'],
    [{ now: 0, previous: null }, '못 따라간 동안 없음'],
    [{ now: 0, previous: 180 }, '못 따라간 동안 없음 · 앞 시험 3:00'],
  ])('AC-24 %j → "%s"', (time, text) => {
    expect(behindTimeText(time)).toBe(text)
  })

  it('AC-24 앞 시험에 못 따라간 동안이 없었으면 "앞 시험 0:00" 이다(앞 시험이 없는 것과 갈린다)', () => {
    expect(behindTimeText({ now: 105, previous: 0 })).toBe('못 따라간 동안 1:45 · 앞 시험 0:00')
  })

  it('AC-24 1초가 안 되게 못 따라갔으면 0:01 이다(없던 것과 갈린다)', () => {
    expect(behindTimeText({ now: 0.3, previous: 0.3 })).toBe('못 따라간 동안 0:01 · 앞 시험 0:01')
  })
})
