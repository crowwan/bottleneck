// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { firstLanguageOf } from './firstLanguage'

const OPENED = { english: true, asked: null, saved: null, browser: 'ko-KR' }

describe('SPEC-021 영어로 보기 — 어느 언어로 여는가', () => {
  it.each([
    ['ko', 'ko'],
    ['ko-KR', 'ko'],
    ['en-US', 'en'],
    ['ja-JP', 'en'],
    ['kok-IN', 'en'],
    ['', 'en'],
  ])('AC-1 브라우저의 첫째 언어가 한국어면 한국어로, 그 밖이면 영어로 연다: %s → %s', (browser, language) => {
    expect(firstLanguageOf({ ...OPENED, browser })).toBe(language)
  })

  it('AC-2 주소의 lang 이 적어 둔 언어보다, 적어 둔 언어가 브라우저의 언어보다 먼저다', () => {
    expect(firstLanguageOf({ ...OPENED, asked: 'en', saved: 'ko' })).toBe('en')
    expect(firstLanguageOf({ ...OPENED, saved: 'en' })).toBe('en')
    expect(firstLanguageOf({ ...OPENED, saved: 'ko', browser: 'en-US' })).toBe('ko')
  })

  it('AC-2 모르는 값은 없는 것으로 치고 다음 것을 본다', () => {
    expect(firstLanguageOf({ ...OPENED, asked: 'fr', saved: 'en' })).toBe('en')
    expect(firstLanguageOf({ ...OPENED, asked: '', saved: 'EN' })).toBe('ko')
  })

  it('영어를 열지 않은 빌드는 주소 · 적어 둔 언어 · 브라우저가 영어여도 한국어다', () => {
    expect(firstLanguageOf({ english: false, asked: 'en', saved: 'en', browser: 'en-US' })).toBe('ko')
  })
})
