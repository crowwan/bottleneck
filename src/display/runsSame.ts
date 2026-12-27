import { isInRegion, type Architecture, type SimElement } from '../sim/architecture'

// 두 아키텍처의 계산이 같은가: 자리와 이름만 다르면 같다(블록을 끄는 동안 값이 움직이지 않게). 다른 리전으로 옮긴 것은 다르다.
// 고치는 명령이 바꾸지 않은 것은 같은 객체로 남기므로 객체가 같은지만 본다. 시험 길이는 바뀌면 고리가 처음부터 돌아 따로 안다
export function runsSame(a: Architecture, b: Architecture): boolean {
  if (a === b) return true
  return (
    a.connections === b.connections &&
    a.regions === b.regions &&
    a.elements.length === b.elements.length &&
    a.elements.every((element, index) => {
      const other = b.elements[index]
      return element.id === other.id && element.product === other.product && element.settings === other.settings && regionIdOf(element) === regionIdOf(other)
    })
  )
}

function regionIdOf(element: SimElement): string | null {
  return isInRegion(element) ? element.region : null
}
