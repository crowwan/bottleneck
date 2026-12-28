// 검사의 문제(src/sim/validate.ts)와 받지 않은 명령의 이유(src/edit)를 사람이 읽는 문장으로.
// src/sim·src/edit 는 코드만 내고 글자는 화면이 붙인다. 문장은 src/language/words/problems.ts 에 있다
import type { RejectReason } from '../edit/commands'
import { kindLabel } from '../element/kinds'
import { problemWords } from '../language/words/problems'
import type { Kind } from '../sim/architecture'
import type { Problem, Warning } from '../sim/validate'

// "연결 c2 의 to: 없는 요소를 가리킨다"처럼 어디(무엇의 어느 값)와 무엇이 문제인지를 한 줄로.
// id 와 값 이름은 코드에 적힌 그대로 둔다(기준 예시를 고칠 사람이 코드에서 찾게)
export function problemText({ target, id, field, code }: Problem): string {
  const { targets, field: fieldOf, list } = problemWords()
  // id 가 없으면 아키텍처 전체의 값이다(시험 길이)
  const subject = id === null ? targets[target] : `${targets[target]} ${id}`
  return `${field === null ? subject : fieldOf(subject, field, id !== null)}: ${list[code]}`
}

// 막지 않는 문제(warningsOf)를 그 요소의 카드에 적는 한 줄(SPEC-019 AC-3)
export function warningText(code: Warning['code']): string {
  return problemWords()[code]
}

// 끌어 잇는 동안 이을 수 없는 블록 위에서 보이는 이유(SPEC-003 "잇기"의 이유 문장 표). 문제 목록의 문장(위)은 기준 예시를
// 고칠 사람에게 코드 자리를 알리는 말이고, 이것은 잇는 사람에게 왜 안 붙는지 알리는 말이라 따로 둔다.
// 자기 자신(selfConnection)은 이유 없이 안 붙고, 그 밖의 이유는 끌어 잇기에서 생기지 않는다
export function connectReasonText(reason: RejectReason): string | null {
  const reasons: Partial<Record<RejectReason, string>> = problemWords().connect
  return reasons[reason] ?? null
}

// 숫자 키로 이어 놓을 수 없을 때의 알림(SPEC-009 "숫자 키로 이어 놓기" 2). connectable 은 그 요소 뒤에 이을 수 있는 종류(＋ 판의 목록)다.
// 하나도 없으면(DB · 외부 API) 무슨 종류든 안 되므로 종류를 적지 않는다
export function placeAfterReasonText(elementName: string, kind: Kind, connectable: readonly Kind[]): string {
  return connectable.length === 0 ? problemWords().nothingAfter(elementName) : problemWords().notAfter(elementName, kindLabel(kind))
}

// 연결의 앞뒤 요소의 이름
type EndNames = { readonly from: { readonly name: string }; readonly to: { readonly name: string } }

// 끄는 동안 끼울 수 있는 연결 위에서 뜨는 안내(SPEC-015 "끼워 넣기" 1)
export function insertHintText({ from, to }: EndNames): string {
  return problemWords().insertHint(from.name, to.name)
}

// 고른 연결에 숫자 키로 끼울 수 없을 때의 알림(SPEC-015 AC-17)
export function insertReasonText({ from, to }: EndNames, kind: Kind): string {
  return problemWords().notBetween(from.name, to.name, kindLabel(kind))
}

// 맞는 자리가 가까이 없을 때의 알림(SPEC-016): 끌던 블록(returned) · 끌어서 리전을 넘길 때(taken, SPEC-018) · 화살표(blocked).
// misfit 과 tidy 는 전에 저장한 문서의 틀이 어긋나 있을 때의 알림과 단추(SPEC-016 "정리")
export function placementText(what: 'returned' | 'taken' | 'blocked' | 'misfit' | 'tidy'): string {
  return problemWords()[what]
}
