// 검사의 문제(src/sim/validate.ts)와 받지 않은 명령의 이유(src/edit)를 사람이 읽는 문장으로.
// src/sim·src/edit 는 코드만 내고 글자는 화면이 붙인다
import type { RejectReason } from '../edit/commands'
import type { Problem, ProblemCode } from '../sim/validate'

// 코드마다 하나. Record 라 코드가 늘면 타입 검사가 문장을 빠뜨린 곳을 알린다
const SENTENCES: Record<ProblemCode, string> = {
  duplicateId: '같은 id 가 앞에 이미 있다',
  unknownElement: '없는 요소를 가리킨다',
  selfConnection: '자기 자신으로 간다',
  pairNotAllowed: '이을 수 없는 짝이다',
  duplicateConnection: '같은 앞·뒤를 잇는 두 번째 연결이다',
  cycle: '순환을 이룬다',
  outOfRange: '범위를 벗어났다',
  minAboveMax: '자동 확장의 최소가 최대보다 크다',
  podMinZero: '사용률 기준의 파드 최소가 0이다',
  nodeMinAboveMax: '노드 최소가 노드 최대보다 크다',
  unknownShape: '없는 모양이다',
  unknownDuration: '고를 수 없는 시험 길이다',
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

// 끌어 잇는 동안 이을 수 없는 블록 위에서 보이는 이유(SPEC-003 "잇기"의 이유 문장 표). 문제 목록의 문장(위)은 기준 예시를
// 고칠 사람에게 코드 자리를 알리는 말이고, 이것은 잇는 사람에게 왜 안 붙는지 알리는 말이라 따로 둔다.
// 자기 자신(selfConnection)은 이유 없이 안 붙고, 그 밖의 이유는 끌어 잇기에서 생기지 않는다
const CONNECT_REASONS: Partial<Record<RejectReason, string>> = {
  pairNotAllowed: '이 종류로는 이을 수 없습니다',
  duplicateConnection: '이미 이어져 있습니다',
  cycle: '되돌아오는 길이 생깁니다',
}

export function connectReasonText(reason: RejectReason): string | null {
  return CONNECT_REASONS[reason] ?? null
}
