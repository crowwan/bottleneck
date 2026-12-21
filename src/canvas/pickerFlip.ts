// ＋ 의 종류 판이 캔버스 끝에서 잘리지 않게 뒤집을 축 (SPEC-003 "놓으면서 잇는 ＋", #64). 화면 좌표(px)만 다루는 순수 함수다.
// 판은 ＋ 아래에 왼쪽 끝을 맞춰 뜬다. 캔버스 끝(여백 edge)을 넘는 축만 반대쪽으로 뒤집는다(올리면 뜨는 정보의 placeTip 과 같은 규칙):
// 가로는 오른쪽 끝을 ＋ 의 오른쪽 끝에, 세로는 ＋ 위로(＋ 와의 틈은 그대로). 뒤집어도 반대쪽 끝을 넘으면 그대로 둔다.
// 판은 캔버스 확대를 따라가는 것이라 자리는 CSS 가 정하고, 여기서는 지금 그려진 자리를 재서 뒤집을지만 정한다

export type Edges = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }
export type PickerFlip = { readonly x: boolean; readonly y: boolean }

// picker: 뒤집지 않은 판, plus: ＋, bound: 캔버스
export function pickerFlip(picker: Edges, plus: Edges, bound: Edges, edge: number): PickerFlip {
  const flippedLeft = plus.right - (picker.right - picker.left)
  const gap = picker.top - plus.bottom
  const flippedTop = plus.top - gap - (picker.bottom - picker.top)
  return {
    x: picker.right > bound.right - edge && flippedLeft >= bound.left + edge,
    y: picker.bottom > bound.bottom - edge && flippedTop >= bound.top + edge,
  }
}
