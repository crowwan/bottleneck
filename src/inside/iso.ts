// 등각으로 옮기는 식(SPEC-017 AC-8). React 도 브라우저도 모르는 순수 함수.
// x 는 오른쪽 아래, y 는 왼쪽 아래, z 는 위. 보는 사람에게 가까울수록 셋 다 커진다. 길이 1 은 배율 1 에서 화면의 1px 이다

export type FloorPoint = { readonly x: number; readonly y: number; readonly z: number }
export type ScreenPoint = { readonly x: number; readonly y: number }
// 상자: 뒤쪽 아래 모서리의 자리와 x · y · z 방향의 길이
export type Box = FloorPoint & { readonly w: number; readonly d: number; readonly h: number }

const TILT = Math.PI / 6 // 바닥의 두 축이 화면의 가로와 이루는 각. 바꾸면 Inside.css 의 skewY 도 같이 바꾼다
const COS = Math.cos(TILT)
const SIN = Math.sin(TILT)

export function project({ x, y, z }: FloorPoint): ScreenPoint {
  return { x: (x - y) * COS, y: (x + y) * SIN - z }
}

export type Face = readonly ScreenPoint[]

// 보이는 면 셋. 보는 사람 쪽을 향한 윗면, 앞 y 의 왼쪽 옆면, 앞 x 의 오른쪽 옆면
export function facesOf({ x, y, z, w, d, h }: Box): { readonly top: Face; readonly left: Face; readonly right: Face } {
  const at = (dx: number, dy: number, dz: number) => project({ x: x + dx, y: y + dy, z: z + dz })
  return {
    top: [at(0, 0, h), at(w, 0, h), at(w, d, h), at(0, d, h)],
    left: [at(0, d, h), at(w, d, h), at(w, d, 0), at(0, d, 0)],
    right: [at(w, d, h), at(w, 0, h), at(w, 0, 0), at(w, d, 0)],
  }
}

// 보이는 모서리 아홉. 면마다 테두리를 그으면 맞닿은 모서리가 두 번 그어져, 둘레 하나와 안쪽 선 둘로 나눈다
export function outlineOf(box: Box): readonly Face[] {
  const { top, left, right } = facesOf(box)
  const [back, topRight, corner, topLeft] = top
  const [, , bottom, bottomLeft] = left
  const [, , bottomRight] = right
  return [
    [back, topRight, bottomRight, bottom, bottomLeft, topLeft, back],
    [topLeft, corner, topRight],
    [corner, bottom],
  ]
}

const digits = (value: number) => String(Number(value.toFixed(2)))

// <polygon points>
export function pointsOf(face: Face): string {
  return face.map(({ x, y }) => `${digits(x)},${digits(y)}`).join(' ')
}

// <path d>: 이어지지 않는 선 여럿
export function pathOf(lines: readonly Face[]): string {
  return lines.map((line) => `M${line.map(({ x, y }) => `${digits(x)} ${digits(y)}`).join('L')}`).join('')
}
