// 새 id 를 받는 법 (SPEC-003 "고치는 동안의 계산", AC-28)
// - 새 id 는 세는 값 하나(nextId)에서 받는다. 요소는 e<n>, 연결은 c<n>, 리전은 r<n>(SPEC-018). 받을 때마다 하나 늘고 줄지 않는다
// - 세는 값은 편집 상태(editor.ts 의 Editor.nextId)에 있고 되돌리기로 돌아가지 않는다. 그래서 지운 요소의 id 를
//   새 요소가 받지 않고(계산 상태를 물려받지 않음), 되돌리기로 되살린 요소는 기록에 남은 제 id 로 돌아온다
// - 처음 세는 값은 처음 아키텍처에 있는 e<n>·c<n>·r<n> 의 가장 큰 n 다음이다(기준 예시의 c1~c7 과 겹치지 않게)
import type { Architecture } from '../sim/architecture'

const ISSUED_ID = /^[ecr](\d+)$/

export function firstUnusedNumber(architecture: Architecture): number {
  const ids = [...architecture.elements, ...architecture.connections, ...architecture.regions].map((item) => item.id)
  const numbers = ids.flatMap((id) => {
    const match = ISSUED_ID.exec(id)
    return match === null ? [] : [Number(match[1])]
  })
  return Math.max(0, ...numbers) + 1
}

export function elementId(number: number): string {
  return `e${number}`
}

export function connectionId(number: number): string {
  return `c${number}`
}

export function regionId(number: number): string {
  return `r${number}`
}
