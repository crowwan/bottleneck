import { describe, expect, it } from 'vitest'
import { ENTRIES } from './entries'
import { ENTRY_FIELDS, textParts } from './learnText'

describe('SPEC-011 글을 그릴 조각으로 가르기', () => {
  it('백틱 짝 안은 코드이고 백틱은 남지 않는다', () => {
    expect(textParts('까닭은 `kubectl describe pod` 에 있다. `a`')).toEqual([
      { text: '까닭은 ', code: false },
      { text: 'kubectl describe pod', code: true },
      { text: ' 에 있다. ', code: false },
      { text: 'a', code: true },
    ])
  })

  it('백틱이 없으면 조각 하나이고, 짝이 없는 백틱은 글자 그대로다', () => {
    expect(textParts('그대로')).toEqual([{ text: '그대로', code: false }])
    expect(textParts('하나 ` 뿐')).toEqual([{ text: '하나 ` 뿐', code: false }])
  })

  it('모든 항목의 네 칸이 백틱만 빼고 글자 그대로 이어진다', () => {
    for (const entry of ENTRIES) {
      for (const { key } of ENTRY_FIELDS) {
        expect(textParts(entry[key]).map(({ text }) => text).join(''), `${entry.id} ${key}`).toBe(entry[key].replaceAll('`', ''))
      }
    }
  })
})
