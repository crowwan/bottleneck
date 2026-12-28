// 문서에 들어가는 이름의 언어(SPEC-021). 계산 쪽은 지금 언어를 모르므로 이름이 필요한 함수는 이것을 인자로 받는다: 같은 입력이면 같은 결과다.
// 값은 화면의 언어(src/language 의 Language)와 같다. 화면에 언어가 늘면 넘기는 곳에서 타입이 맞지 않아 여기를 알려 준다
export const NAME_LANGUAGES = ['ko', 'en'] as const

export type NameLanguage = (typeof NAME_LANGUAGES)[number]

// 언어를 넘기지 않으면 한국어다. 화면에서 부르는 곳은 늘 넘긴다
export const DEFAULT_NAME_LANGUAGE: NameLanguage = 'ko'
