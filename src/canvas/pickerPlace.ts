// ＋ 의 종류 판의 자리 (SPEC-003 "놓으면서 잇는 ＋", #64). 화면 좌표(px)만 다루는 순수 함수다.
// 판은 ＋ 아래에 왼쪽 끝을 맞춰 뜬다. 보이는 곳(조각과 카드를 비킨 안쪽 영역, SPEC-014)의 끝(여백 edge)을 넘는 축만 반대쪽으로 뒤집는다:
// 가로는 오른쪽 끝을 ＋ 의 오른쪽 끝에, 세로는 ＋ 위로. 뒤집어도 들어가지 않으면 끝 여백에 붙인다(올리면 뜨는 정보의 placeTip 과 같은 규칙)
import { along, type Size, type TipAnchor, type TipSpacing } from '../tip/placeTip'

// size: 확대까지 넣은 판의 크기, gap: ＋ 와 판 사이. 돌려주는 것은 판의 왼쪽 위
export function pickerPlace(plus: TipAnchor, size: Size, bound: TipAnchor, { gap, edge }: TipSpacing): { left: number; top: number } {
  return {
    left: along(plus.right, plus.left, size.width, bound.left + edge, bound.right - edge, 0),
    top: along(plus.top, plus.bottom, size.height, bound.top + edge, bound.bottom - edge, gap),
  }
}
