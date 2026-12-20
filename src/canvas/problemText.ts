// 검사의 문제(src/sim/validate.ts)를 사람이 읽는 문장으로. src/sim 은 코드만 내고 글자는 화면이 붙인다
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
}

const TARGETS: Record<Problem['target'], string> = { element: '요소', connection: '연결' }

// "연결 c2 의 to: 없는 요소를 가리킨다"처럼 어디(무엇의 어느 값)와 무엇이 문제인지를 한 줄로.
// id 와 값 이름은 코드에 적힌 그대로 둔다(기준 예시를 고칠 사람이 코드에서 찾게)
export function problemText(problem: Problem): string {
  const where = `${TARGETS[problem.target]} ${problem.id}${problem.field === null ? '' : ` 의 ${problem.field}`}`
  return `${where}: ${SENTENCES[problem.code]}`
}
