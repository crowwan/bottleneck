// 설정값 하나의 검사 (SPEC-003 "설정 패널" 숫자 칸). 범위는 src/sim/validate.ts 의 표가 기준이다
import { isInRange, rangeOf, type Range, type ValueField } from '../sim/validate'

// 받지 않으면 받는 범위(최소·최대·정수만)를 같이 돌려준다. 알림 글자는 화면이 이 값으로 만든다
export type ValueCheck = { readonly ok: true } | { readonly ok: false; readonly range: Range }

export function checkValue(field: ValueField, value: number): ValueCheck {
  const range = rangeOf(field)
  return isInRange(value, range) ? { ok: true } : { ok: false, range }
}
