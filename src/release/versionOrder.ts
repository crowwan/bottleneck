// 버전 글자("0.2")의 앞뒤 (SPEC-007 기술 메모 "본 버전"). 화면도 브라우저도 모르는 순수 모듈이다.
// 버전은 앱 버전의 앞 두 자리다. 글자로 견주면 "0.10" 이 "0.9" 보다 앞이 되므로 숫자로 견준다
const VERSION_SHAPE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)$/

// 아는 모양인가: 숫자 둘을 점으로 이은 것("v0.2"·"0.2.1" 은 아니다)
export function isVersion(text: string): boolean {
  return VERSION_SHAPE.test(text)
}

// a 가 새것이면 양수, 옛것이면 음수, 같으면 0. 알 수 없는 모양이 끼면 NaN — 어느 쪽으로 물어도(> 0, < 0) 거짓이다
export function compareVersions(a: string, b: string): number {
  if (!isVersion(a) || !isVersion(b)) return Number.NaN
  const [majorA, minorA] = a.split('.').map(Number)
  const [majorB, minorB] = b.split('.').map(Number)
  return majorA - majorB || minorA - minorB
}
