// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getLanguage, inLanguage, setLanguage, subscribeLanguage, withLanguage, wordsOf } from './language'

// 영역마다의 사전. 파일을 더하면 저절로 든다
const FILES = import.meta.glob<Record<string, unknown>>('./words/*.ts', { eager: true })
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/

// 사전의 값에 든 글자를 모두 꺼낸다. 함수는 수를 넣어 부른다
function textsOf(value: unknown, path: string): [string, string][] {
  if (typeof value === 'string') return [[path, value]]
  if (typeof value === 'function') return textsOf(value(1, 2, 3), `${path}()`)
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, inner]) => textsOf(inner, `${path}.${key}`))
}

function textsOfFile(file: string): [string, string][] {
  return Object.entries(FILES[file]).flatMap(([name, words]) => textsOf(words, name))
}

describe('SPEC-021 영어로 보기 — 사전', () => {
  it.each(Object.keys(FILES))('AC-8 영어 사전의 값에 한글이 없고 빈 글자가 없다: %s', (file) => {
    const korean = textsOfFile(file)
    setLanguage('en')
    const english = textsOfFile(file)

    expect(english.length).toBeGreaterThan(0)
    expect(english.filter(([, text]) => HANGUL.test(text) || text.trim() === '')).toEqual([])
    // 배열(큰 수의 단위)은 언어마다 수가 다르다
    const places = (texts: [string, string][]) => texts.map(([path]) => path).filter((path) => !/\.\d+\./.test(path))
    expect(places(english)).toEqual(places(korean))
  })

  it('AC-8 한 언어에만 있는 글자가 있으면 타입 검사(빌드)가 실패한다', () => {
    const ko = { open: '열기', count: (n: number) => `${n}개` }
    // @ts-expect-error 영어에 count 가 없다
    const missing = { open: 'Open' } satisfies typeof ko
    // @ts-expect-error 한국어에 close 가 없다
    const extra = { open: 'Open', count: (n) => `${n}`, close: 'Close' } satisfies typeof ko
    expect([ko, missing, extra]).toHaveLength(3)
  })
})

describe('SPEC-021 영어로 보기 — 언어 저장소', () => {
  it('사전은 부를 때의 언어로 읽힌다', () => {
    const words = wordsOf({ ko: '큐', en: 'Queue' })
    expect(words()).toBe('큐')
    setLanguage('en')
    expect(words()).toBe('Queue')
  })

  it('언어가 바뀔 때만 구독한 쪽에 알린다', () => {
    let told = 0
    const stop = subscribeLanguage(() => (told += 1))
    setLanguage('ko')
    expect(told).toBe(0)
    setLanguage('en')
    expect(told).toBe(1)
    stop()
    setLanguage('ko')
    expect(told).toBe(1)
  })

  it('withLanguage 로 감싼 구독은 원래 알림과 언어의 바뀜을 모두 받고, 그만두면 둘 다 받지 않는다', () => {
    const own = new Set<() => void>()
    const subscribe = withLanguage((listener) => {
      own.add(listener)
      return () => own.delete(listener)
    })
    let told = 0
    const stop = subscribe(() => (told += 1))
    own.forEach((listener) => listener())
    setLanguage('en')
    expect(told).toBe(2)
    stop()
    setLanguage('ko')
    expect([told, own.size]).toEqual([2, 0])
  })

  it('inLanguage 는 만드는 동안만 그 언어이고, 만들다 던져도 언어가 남지 않는다', () => {
    const words = wordsOf({ ko: '큐', en: 'Queue' })
    expect(inLanguage('en', words)).toBe('Queue')
    expect(() => inLanguage('en', () => { throw new Error('만들지 못함') })).toThrow()
    expect(getLanguage()).toBe('ko')
  })
})
