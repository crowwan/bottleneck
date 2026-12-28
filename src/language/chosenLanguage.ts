// 고른 언어를 브라우저에 잇는 곳 (SPEC-021): 열 때 정하기와, 단추로 고른 것을 적기.
// 고른 언어는 저장소에 적고 주소의 lang 은 지운다. 저장소를 쓸 수 없으면 주소의 lang 에 적는다 — 새로 고쳐도 그 언어다
import { getItemSafely, writeSafely, type KeyValueStorage } from '../workspace/storage'
import { firstLanguageOf, languageOf } from './firstLanguage'
import { setLanguage, type Language } from './language'

export const LANGUAGE_KEY = 'bottleneck.language'
const LANG_PARAM = 'lang'

// 영어가 열린 빌드인가: 개발 서버와 VITE_ENGLISH=1 로 만든 빌드(E2E). 배포 빌드는 한국어만이다. #392 가 없앤다
export function opensEnglish(): boolean {
  return import.meta.env.DEV || import.meta.env.VITE_ENGLISH === '1'
}

// 앱을 그리기 전에 한 번
export function openLanguage(storage: KeyValueStorage | null): void {
  const english = opensEnglish()
  const asked = new URLSearchParams(location.search).get(LANG_PARAM)
  setLanguage(firstLanguageOf({ english, asked, saved: getItemSafely(storage, LANGUAGE_KEY), browser: navigator.languages[0] ?? navigator.language }))
  const chosen = languageOf(asked)
  if (english && chosen !== null) keep(chosen, storage)
}

// 단추로 바꾼다. 화면은 다시 열지 않는다
export function chooseLanguage(language: Language, storage: KeyValueStorage | null): void {
  keep(language, storage)
  setLanguage(language)
}

function keep(language: Language, storage: KeyValueStorage | null): void {
  const kept = writeSafely(storage, (to) => to.setItem(LANGUAGE_KEY, language))
  const url = new URL(location.href)
  if (kept.ok) url.searchParams.delete(LANG_PARAM)
  else url.searchParams.set(LANG_PARAM, language)
  if (url.href !== location.href) history.replaceState(history.state, '', url)
}
