import './CanvasEmpty.css'

// 요소가 하나도 없을 때 캔버스 가운데의 안내 한 줄(SPEC-003 "예외와 경계 상황"). 포인터를 가로막지 않는다.
// 좁은 화면(보기만)에는 놓기 줄이 없어 놓기 줄을 말하지 않는다
export function CanvasEmpty({ editable }: { editable: boolean }) {
  return <p className="canvas-empty">{editable ? '오른쪽 줄에서 요소를 끌어다 놓으세요' : '요소가 없습니다. 넓은 화면에서 놓을 수 있습니다'}</p>
}
