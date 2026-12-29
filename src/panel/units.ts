// 설정 패널의 화면 단위 (SPEC-003 "설정 패널: 요소"). 화면 값 ↔ 아키텍처 값을 바꾸는 곳은 여기 하나다.
// 아키텍처는 시간이 초, 적중률·기준 사용률이 0~1 이다(SPEC-001). 화면은 자기 일 시간을 ms, 비율을 % 로 보인다
import type { RejectReason } from '../edit/commands'
import { checkValue } from '../edit/values'
import { panelWords } from '../language/words/panel'
import { rangeOf, type Range, type ValueField } from '../sim/validate'

// 칸의 단위. 화면의 글자는 unitText 가 지금 언어로 붙인다. null 은 단위 없음(초당 한도처럼 이름이 단위를 말한다). 초·번·건·m·Mi 는 아키텍처 값 그대로다
// '%' 는 아키텍처 값이 0~1 인 비율이고, '정수%' 는 값이 이미 퍼센트인 것(배포의 maxSurge · maxUnavailable)이다. 화면의 글자는 같다
export type Unit = 'ms' | '%' | '정수%' | '초' | '번' | '건' | 'm' | 'Mi' | null

const UNIT_WORDS = { 초: 'seconds', 번: 'times', 건: 'requests' } as const

// 칸 뒤에 붙는 글자
export function unitText(unit: Unit): string | undefined {
  if (unit === null) return undefined
  if (unit === '정수%') return '%'
  return unit === '초' || unit === '번' || unit === '건' ? panelWords().units[UNIT_WORDS[unit]] : unit
}

// 화면 값 = 아키텍처 값 × 배수
function scaleOf(unit: Unit): number {
  if (unit === 'ms') return 1000
  if (unit === '%') return 100
  return 1
}

// 아키텍처 값 → 화면 값. 곱셈의 부동소수 꼬리(0.07 × 100 = 7.000000000000001)를 떼어 낸다
export function toScreen(value: number, unit: Unit): number {
  return Number((value * scaleOf(unit)).toPrecision(12))
}

// 화면 값 → 아키텍처 값(슬라이더)
export function fromScreen(value: number, unit: Unit): number {
  return value / scaleOf(unit)
}

// 칸에 보이는 글자: 쉼표 없는 수(칸에서 고치기 쉽게)
export function screenText(value: number, unit: Unit): string {
  return String(toScreen(value, unit))
}

// 숫자로 읽히는 글자: 부호, 정수, 소수점. 쉼표·지수·16진수는 숫자가 아니다
const NUMBER_TEXT = /^-?(\d+\.?\d*|\.\d+)$/

export type ScreenCheck = { readonly ok: true; readonly value: number } | { readonly ok: false; readonly alert: string }

// 칸의 글자 → 아키텍처 값. 숫자가 아니거나 범위 밖이면 받는 범위를 화면 단위의 문장으로 돌려준다. max 는 표의 범위보다 작은 끝(아키텍처 값)
export function checkScreenText(field: ValueField, unit: Unit, text: string, max = Number.POSITIVE_INFINITY): ScreenCheck {
  const trimmed = text.trim()
  // 숫자가 아니면 NaN 으로 검사해 범위를 받는다(NaN 은 늘 범위 밖이다)
  const value = NUMBER_TEXT.test(trimmed) ? fromScreen(Number(trimmed), unit) : Number.NaN
  if (checkValue(field, value).ok && value <= max) return { ok: true, value }
  const range = rangeOf(field)
  return { ok: false, alert: rangeText({ ...range, max: Math.min(range.max, max) }, unit) }
}

const NUMBER_FORMAT = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 6 })

// 문장 속의 값(접힌 묶음의 요약): "70%", "3,600초" / "3,600 s"
export function summaryNumber(value: number, unit: Unit): string {
  const amount = NUMBER_FORMAT.format(toScreen(value, unit))
  // %·m·Mi 는 어느 언어에서나 붙여 적는다
  return unit === null || unit === '%' || unit === '정수%' || unit === 'm' || unit === 'Mi' ? `${amount}${unitText(unit) ?? ''}` : panelWords().withUnit(amount, unitText(unit) ?? '')
}

// 받는 범위 문장: "0~100 사이의 값만 받습니다", "0~5 사이의 정수만 받습니다", "0 이상의 값만 받습니다"
export function rangeText(range: Range, unit: Unit): string {
  const what = range.integer ? 'integer' : 'number'
  const min = NUMBER_FORMAT.format(toScreen(range.min, unit))
  if (range.max === Number.POSITIVE_INFINITY) return panelWords().atLeast[what](min)
  return panelWords().between[what](min, NUMBER_FORMAT.format(toScreen(range.max, unit)))
}

// 명령이 받지 않은 이유 → 칸 아래 알림 문장. 두 줄이 어긋난 것은 어느 두 줄인지를 줄 이름으로, 방식에 맞지 않는 것은 방식과 함께, 그 밖은 그 줄이 받는 범위로 알린다
export function rejectText(reason: RejectReason, field: ValueField, unit: Unit): string {
  if (reason === 'minAboveMax' || reason === 'podMinZero' || reason === 'rolloutStuck' || reason === 'nodeMinAboveMax') return panelWords()[reason]
  return rangeText(rangeOf(field), unit)
}
