import type { ReactNode } from 'react'
import { frameWords } from '../language/words/frame'
import './Floating.css'

type PieceProps = {
  place: 'doc' | 'summary' | 'palette' | 'controls' // 어느 조각인가. 자리와 이름을 정한다
  children: ReactNode
}

// 캔버스 위에 뜬 조각 하나(SPEC-014 "화면 틀"). 넷(문서 · 요약 · 놓기 · 조작)의 모양은 하나이고 자리만 다르다.
// 뜬 화면 틀(.floating-area) 안에 둔다. 여기서 펼치는 것(메뉴 · 내역 · 트래픽 판)은 조각 안에 그리면 카드보다 위에 뜬다
export function Piece({ place, children }: PieceProps) {
  return (
    <section className="piece" data-place={place} aria-label={frameWords().pieces[place]}>
      {children}
    </section>
  )
}
