import { kindLabel } from '../element/kinds'
import { panelWords } from '../language/words/panel'
import { KINDS, type Kind } from '../sim/architecture'

// 여럿을 고른 설정 패널의 글자(SPEC-009 "여럿을 골랐을 때")

export function elementCountText(count: number): string {
  return panelWords().elementCount(count)
}

const NBSP = '\u00a0'

// 종류마다의 수: "컴퓨트 2 · 큐 1". 차례는 놓기 줄 그대로다. 종류가 많으면 줄이 감기는데, 이름과 수가 떨어지지 않게
// 종류 하나와 뒤의 구분점까지는 줄이 바뀌지 않는 빈칸으로 붙인다
export function kindCountsText(kinds: readonly Kind[]): string {
  return KINDS.map((kind) => ({ kind, count: kinds.filter((each) => each === kind).length }))
    .filter(({ count }) => count > 0)
    .map(({ kind, count }) => `${kindLabel(kind)} ${count}`.replaceAll(' ', NBSP))
    .join(`${NBSP}· `)
}
