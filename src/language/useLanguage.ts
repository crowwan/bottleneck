import { useLayoutEffect, useSyncExternalStore } from 'react'
import { getLanguage, subscribeLanguage, type Language } from './language'
import { appWords } from './words/app'

// 지금 언어. 바뀌면 이 부품을 다시 그린다. App 이 뿌리에서 부르고, memo 안에서 글자를 읽는 부품은 스스로 부른다
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeLanguage, getLanguage)
}

// 문서의 언어 표시와 탭의 제목
export function useDocumentLanguage(language: Language): void {
  useLayoutEffect(() => {
    document.documentElement.lang = language
    document.title = appWords().title
  }, [language])
}
