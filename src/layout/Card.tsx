import type { ReactNode } from 'react'
import { areaWords } from '../language/words/areas'
import './Floating.css'

type CardProps = {
  head: ReactNode // 이름 · 상태 · 지우기. 몸이 스크롤해도 그대로 있다
  // 몸의 구역. 차례는 늘 같고 없는 것은 건너뛴다
  now?: ReactNode
  graph?: ReactNode
  settings?: ReactNode
  events?: ReactNode // 접는 묶음 하나(EventsGroup, SPEC-023). 고치는 것이 아니라 설정의 밖이고, 알아보기처럼 제 이름과 구분선을 갖는다
  learn?: ReactNode // 접는 묶음(LearnGroup)이 제 이름과 구분선을 갖는다
}

// 고른 것의 카드(SPEC-014 "카드"): 왼쪽, 문서 조각 아래. 높이는 내용만큼이고 아래의 조각(펼친 그래프 판)의 위까지만 자라며, 넘치면 머리는 두고 몸만 스크롤한다.
// 몸 안에 포커스 받을 것이 없는 구역(지금 · 그래프)도 키보드로 스크롤해 볼 수 있게 몸이 포커스를 받는다(제목 있는 창과 같다)
export function Card({ head, now, graph, settings, events, learn }: CardProps) {
  const words = areaWords()
  return (
    <section className="card" aria-label={words.card}>
      <div className="card-head">{head}</div>
      <div className="card-body" role="group" aria-label={words.content} tabIndex={0}>
        {now && <CardSection name={words.now}>{now}</CardSection>}
        {graph && <CardSection name={words.graph}>{graph}</CardSection>}
        {settings && <CardSection name={words.settings}>{settings}</CardSection>}
        {events}
        {learn}
      </div>
    </section>
  )
}

// 구역의 이름은 읽히기만 하고 보이지 않는다(글자 조각을 늘리지 않게). 눈으로는 구분선이 가른다
function CardSection({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="card-section" role="group" aria-label={name}>
      {children}
    </div>
  )
}
