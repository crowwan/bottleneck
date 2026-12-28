// 어느 언어로 여는가 (SPEC-021 "어느 언어로 여는가"). 순수 함수
import type { Language } from './language'

type OpenedWith = {
  readonly asked: string | null // 주소의 ?lang=
  readonly saved: string | null // 브라우저에 적어 둔 고른 언어
  readonly browser: string // 브라우저의 첫째 언어
}

export function firstLanguageOf({ asked, saved, browser }: OpenedWith): Language {
  return languageOf(asked) ?? languageOf(saved) ?? (/^ko(-|$)/i.test(browser) ? 'ko' : 'en')
}

// 아는 언어가 아니면 없는 것(null)
export function languageOf(value: string | null): Language | null {
  return value === 'ko' || value === 'en' ? value : null
}
