import { describe, expect, it } from 'vitest'
import { behindTimeText } from './behindText'
import type { BehindTime } from './graphData'

// 줄이 바뀌지 않는 빈칸도 빈칸으로 본다
const shown = (time: BehindTime) => behindTimeText(time).replaceAll('\u00a0', ' ')

describe('SPEC-008 SPEC-014 못 따라간 동안의 글자', () => {
  it.each([
    [{ now: 105, previous: 180 }, '못 따라간 동안 1분 45초 · 앞 시험 3분'],
    [{ now: 105, previous: null }, '못 따라간 동안 1분 45초'],
    [{ now: 45.9, previous: 60 }, '못 따라간 동안 45초 · 앞 시험 1분'],
    [{ now: 0, previous: null }, '못 따라간 동안 없음'],
    [{ now: 0, previous: 180 }, '못 따라간 동안 없음 · 앞 시험 3분'],
  ])('AC-23 %j → "%s"', (time, text) => {
    expect(shown(time)).toBe(text)
  })

  it('카드의 폭을 넘으면 앞 시험이 통째로 다음 줄로 간다: 길이의 가운데에서는 줄이 바뀌지 않는다', () => {
    expect(behindTimeText({ now: 84, previous: 105 }).split(' ')).toEqual(['못', '따라간', '동안', '1분\u00a024초', '·', '앞\u00a0시험\u00a01분\u00a045초'])
  })

  it('AC-23 앞 시험에 못 따라간 동안이 없었으면 "앞 시험 0초" 이다(앞 시험이 없는 것과 갈린다)', () => {
    expect(shown({ now: 105, previous: 0 })).toBe('못 따라간 동안 1분 45초 · 앞 시험 0초')
  })

  it('AC-23 1초가 안 되게 못 따라갔으면 1초 이다(없던 것과 갈린다)', () => {
    expect(shown({ now: 0.3, previous: 0.3 })).toBe('못 따라간 동안 1초 · 앞 시험 1초')
  })
})
