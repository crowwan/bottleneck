// 검사의 문제(src/sim/validate.ts)와 받지 않은 명령의 이유(src/edit)를 사람이 읽는 문장으로.
// src/sim·src/edit 는 코드만 내고 글자는 화면이 붙인다
import { K8S_WORDS } from '../display/k8sWords'
import type { RejectReason } from '../edit/commands'
import { KIND_LABELS } from '../element/kinds'
import type { Kind } from '../sim/architecture'
import { MAX_REGIONS } from '../sim/regions'
import type { Problem, ProblemCode, Warning } from '../sim/validate'

// 코드마다 하나. Record 라 코드가 늘면 타입 검사가 문장을 빠뜨린 곳을 알린다
const SENTENCES: Record<ProblemCode, string> = {
  duplicateId: '같은 id 가 앞에 이미 있다',
  unknownElement: '없는 요소를 가리킨다',
  selfConnection: '자기 자신으로 간다',
  pairNotAllowed: '이을 수 없는 짝이다',
  duplicateConnection: '같은 앞·뒤를 잇는 두 번째 연결이다',
  regionTaken: '같은 Route 53 에서 같은 리전으로 가는 두 번째 연결이다',
  cycle: '순환을 이룬다',
  outOfRange: '범위를 벗어났다',
  minAboveMax: '자동 확장의 최소가 최대보다 크다',
  podMinZero: `사용률 기준의 ${K8S_WORDS.minReplicas.word}가 0이다`,
  nodeMinAboveMax: '노드 최소가 노드 최대보다 크다',
  unknownShape: '없는 모양이다',
  unknownDuration: '고를 수 없는 시험 길이다',
  regionCount: `리전의 수가 1~${MAX_REGIONS} 밖이다`,
  duplicateRegion: '같은 리전이 둘이다',
  unknownRegion: '없는 리전을 가리킨다',
}

const TARGETS: Record<Problem['target'], string> = { element: '요소', connection: '연결', architecture: '아키텍처' }

// "연결 c2 의 to: 없는 요소를 가리킨다"처럼 어디(무엇의 어느 값)와 무엇이 문제인지를 한 줄로.
// id 와 값 이름은 코드에 적힌 그대로 둔다(기준 예시를 고칠 사람이 코드에서 찾게)
export function problemText(problem: Problem): string {
  // id 가 없으면 아키텍처 전체의 값이다(시험 길이)
  const subject = problem.id === null ? TARGETS[problem.target] : `${TARGETS[problem.target]} ${problem.id} `
  const where = problem.field === null ? subject.trimEnd() : `${subject}의 ${problem.field}`
  return `${where}: ${SENTENCES[problem.code]}`
}

// 막지 않는 문제(warningsOf)를 그 요소의 카드에 적는 한 줄(SPEC-019 AC-3)
export const WARNING_TEXTS: Record<Warning['code'], string> = { emptyDns: 'Route 53 에서 나가는 연결이 없습니다' }

// 끌어 잇는 동안 이을 수 없는 블록 위에서 보이는 이유(SPEC-003 "잇기"의 이유 문장 표). 문제 목록의 문장(위)은 기준 예시를
// 고칠 사람에게 코드 자리를 알리는 말이고, 이것은 잇는 사람에게 왜 안 붙는지 알리는 말이라 따로 둔다.
// 자기 자신(selfConnection)은 이유 없이 안 붙고, 그 밖의 이유는 끌어 잇기에서 생기지 않는다
const CONNECT_REASONS: Partial<Record<RejectReason, string>> = {
  pairNotAllowed: '이 종류로는 이을 수 없습니다',
  duplicateConnection: '이미 이어져 있습니다',
  regionTaken: '이 리전에는 이미 이어져 있습니다',
  cycle: '되돌아오는 길이 생깁니다',
}

export function connectReasonText(reason: RejectReason): string | null {
  return CONNECT_REASONS[reason] ?? null
}

// 숫자 키로 이어 놓을 수 없을 때의 알림(SPEC-009 "숫자 키로 이어 놓기" 2). connectable 은 그 요소 뒤에 이을 수 있는 종류(＋ 판의 목록)다.
// 하나도 없으면(DB · 외부 API) 무슨 종류든 안 되므로 종류를 적지 않는다
export function placeAfterReasonText(elementName: string, kind: Kind, connectable: readonly Kind[]): string {
  if (connectable.length === 0) return `${elementName} 뒤에는 이어 놓을 수 없습니다`
  return `${elementName} 뒤에 ${topicOf(kind)} 이어 놓을 수 없습니다`
}

// 받침으로 끝나는 종류 이름은 발생원과 나누는 곳이다
function topicOf(kind: Kind): string {
  return `${KIND_LABELS[kind]}${kind === 'source' || kind === 'dns' ? '은' : '는'}`
}

// 연결의 앞뒤 요소의 이름
type EndNames = { readonly from: { readonly name: string }; readonly to: { readonly name: string } }

// 끄는 동안 끼울 수 있는 연결 위에서 뜨는 안내(SPEC-015 "끼워 넣기" 1)
export function insertHintText({ from, to }: EndNames): string {
  return `놓으면 ${withAnd(from.name)} ${to.name} 사이에 끼워집니다`
}

// 고른 연결에 숫자 키로 끼울 수 없을 때의 알림(SPEC-015 AC-17)
export function insertReasonText({ from, to }: EndNames, kind: Kind): string {
  return `${withAnd(from.name)} ${to.name} 사이에 ${topicOf(kind)} 끼울 수 없습니다`
}

// 맞는 자리가 가까이 없을 때의 알림(SPEC-016): 끌던 블록 · 화살표
export const RETURNED_TEXT = '가까이에 맞는 자리가 없어 제자리로 돌아갔습니다'
export const TAKEN_TEXT = 'Route 53 이 그 리전에 이미 이어져 있어 제자리로 돌아갔습니다' // 끌어서 리전을 넘길 때(SPEC-018)
export const BLOCKED_TEXT = '그쪽 가까이에는 맞는 자리가 없습니다'

// 전에 저장한 문서의 틀이 어긋나 있을 때의 알림과 단추(SPEC-016 "정리")
export const MISFIT_TEXT = '틀이 겹칩니다'
export const TIDY = '정리'

const SOUNDS_CLOSED = /[lmn013678]$/i // 읽으면 받침으로 끝나는 글자와 숫자(엘 · 엠 · 엔 · 영 · 일 · 삼 · 육 · 칠 · 팔)

// 이름 뒤의 "와 / 과". 사람이 적은 이름이라 끝 글자를 본다
function withAnd(name: string): string {
  const last = name.trimEnd().at(-1) ?? ''
  const syllable = last.charCodeAt(0) - 0xac00
  const isHangul = syllable >= 0 && syllable <= 0xd7a3 - 0xac00
  const closed = isHangul ? syllable % 28 > 0 : SOUNDS_CLOSED.test(last)
  return `${name}${closed ? '과' : '와'}`
}
