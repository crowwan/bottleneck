import './ElementTip.css'

type ConnectionTipProps = {
  id?: string
  from: string
  to: string
  mode: string // 방식의 화면 이름
  lines: readonly string[]
}

// 연결에 올리면 뜨는 정보(SPEC-010, 모양만): 요소의 것과 같은 종이에 "앞 → 뒤", 방식, 줄들(흐르는 양 SPEC-015, Route 53 에서 나가면 가는 사용자 SPEC-019, Service 가 있으면 그 한 줄). 머리는 설정 패널의 연결 머리와 같은 말이다
export function ConnectionTip({ id, from, to, mode, lines }: ConnectionTipProps) {
  return (
    <div id={id} role="tooltip" className="element-tip">
      <div className="element-tip-head">
        <span className="element-tip-name">
          {from} → {to}
        </span>
      </div>
      <p className="element-tip-description">{mode}</p>
      <div className="element-tip-lines">
        {/* 이름과 양이 같은 사용자가 둘이면 같은 줄이 둘이다 */}
        {lines.map((line, index) => (
          <p key={index}>{line}</p>
        ))}
      </div>
    </div>
  )
}
