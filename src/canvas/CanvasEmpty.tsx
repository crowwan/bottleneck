import './CanvasEmpty.css'

// 요소가 하나도 없을 때 캔버스 가운데의 안내 한 줄(SPEC-003 "예외와 경계 상황"). 포인터를 가로막지 않는다
export function CanvasEmpty() {
  return <p className="canvas-empty">왼쪽 줄에서 요소를 끌어다 놓으세요</p>
}
