import type { FocusEventHandler, ReactNode } from 'react'
import { Piece } from './Piece'
import './WideFrame.css'

type WideFrameProps = {
  // 조각 넷에 담는 것
  doc: ReactNode
  summary: ReactNode
  palette: ReactNode
  controls: ReactNode
  children: ReactNode // 바닥: 캔버스나 문제 목록
  tools?: ReactNode // 바닥 위의 단추("전체 보기" · "정리")
  card?: ReactNode // 고른 것의 카드(Card). 고른 것이 없으면 없다
  graph?: ReactNode // 펼친 그래프 판(Sheet). 접혀 있으면 없다. 카드 · 알림 · tools 가 그 위로 비킨다
  notice?: ReactNode // 알림 한 줄. 조작 조각(펼친 그래프 판) 위 가운데
  cornered?: boolean // 조작 조각의 왼쪽에 tools 가 드는 폭인가(wideScreen.ts). 아니면 tools 가 조작 조각 위로 올라간다
  inside?: boolean // 클러스터 안인가(SPEC-017). tools 에 단추가 늘어 폭과 상관없이 조작 조각 위로 올라간다
  onFocus?: FocusEventHandler<HTMLDivElement>
}

// 넓은 화면(폭 760 이상)의 틀(SPEC-014 "화면 틀"): 바닥이 창 전체이고 그 위에 조각 넷 · 카드 · 그래프 판이 뜬다.
// DOM 의 차례가 Tab 의 차례다: 문서 → 요약 → 놓기 → 바닥 → 카드 → 조작 → 그래프 판. 자리는 Floating.css 와 WideFrame.css 가 정한다
export function WideFrame({ doc, summary, palette, controls, children, tools, card, graph, notice, cornered = true, inside = false, onFocus }: WideFrameProps) {
  return (
    <div className="floating-area wide-frame" data-tools={cornered && !inside ? 'corner' : 'above'} data-graph-open={Boolean(graph)} onFocus={onFocus}>
      <header className="wide-top">
        <Piece place="doc">{doc}</Piece>
        <Piece place="summary">{summary}</Piece>
      </header>
      <Piece place="palette">{palette}</Piece>
      <div className="floating-floor">{children}</div>
      {tools && <div className="wide-tools">{tools}</div>}
      {card}
      <footer className="wide-bottom">
        <Piece place="controls">{controls}</Piece>
        {graph}
        {notice}
      </footer>
    </div>
  )
}
