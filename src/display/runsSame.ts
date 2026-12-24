import type { Architecture } from '../sim/architecture'

// 두 아키텍처의 계산이 같은가: 자리와 이름만 다르면 같다(블록을 끄는 동안 값이 움직이지 않게).
// 고치는 명령이 바꾸지 않은 것은 같은 객체로 남기므로 객체가 같은지만 본다. 시험 길이는 바뀌면 고리가 처음부터 돌아 따로 안다
export function runsSame(a: Architecture, b: Architecture): boolean {
  if (a === b) return true
  return (
    a.connections === b.connections &&
    a.cluster === b.cluster &&
    a.elements.length === b.elements.length &&
    a.elements.every(({ id, product, settings }, index) => {
      const other = b.elements[index]
      return id === other.id && product === other.product && settings === other.settings
    })
  )
}
