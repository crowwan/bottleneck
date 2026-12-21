import './ConnectPoints.css'

const SIDES = ['top', 'right', 'bottom', 'left'] as const

// 붙는 자리(SPEC-003 "잇기"): 블록 네 면의 작은 점. 블록에 올리거나 블록을 고르면 보이고, 점에 올리면 커지고 채워진다.
// 놓인 곳(블록을 감싸는 position: relative 상자)을 기준으로 자리를 잡는다. 끌기 손잡이라 글자·역할이 없는 장식이다
// (같은 일은 ＋ 단추로도 된다). 위·아래 점은 연결 선이 닿는 자리처럼 가운데에서 왼쪽으로 비켜 이름표·배지를 피한다
// 캔버스(src/canvas/ElementNode)에서는 React Flow 의 붙는 곳(Handle)에 같은 클래스·속성을 주어 이 모양으로 그린다
export function ConnectPoints({ shown }: { shown: boolean }) {
  return (
    <>
      {SIDES.map((side) => (
        <span key={side} className="connect-point" data-side={side} data-shown={shown} data-testid="connect-point" aria-hidden="true" />
      ))}
    </>
  )
}
