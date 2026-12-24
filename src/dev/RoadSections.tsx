import { ConnectionLine } from '../canvas/ConnectionEdge'
import { roadOf } from '../display/road'
import { ConnectReason } from '../element/ConnectReason'
import { DotSample } from '../dots/ConnectionDots'
import { Section } from './Section'

// 길의 굵기(SPEC-015)의 견본. 굵기는 앱과 같은 식(roadOf)으로 구한다
const FLOWS = [0, 10, 100, 500, 2000, 10_000] as const
const KINDS = [
  { caption: '호출', mode: 'call', shape: 'fill', hot: false, selected: false, insertable: false },
  { caption: '넣기·꺼내기', mode: 'enqueue', shape: 'ring', hot: false, selected: false, insertable: false },
  { caption: '무너진 요소로 가는 호출', mode: 'call', shape: 'fill', hot: true, selected: false, insertable: false },
  { caption: '호출 · 고름', mode: 'call', shape: 'fill', hot: false, selected: true, insertable: false },
  { caption: '넣기·꺼내기 · 고름', mode: 'enqueue', shape: 'ring', hot: false, selected: true, insertable: false },
  { caption: '호출 · 끼울 수 있음', mode: 'call', shape: 'fill', hot: false, selected: false, insertable: true },
] as const
const DOT_POINTS = [
  [20, 12],
  [50, 12],
  [80, 12],
] as const

export function RoadSections() {
  return (
    <Section title="길의 굵기">
      <p className="catalog-caption">흐르는 양이 굵기다: 2 + 0.3 × √(초당) px, 16 까지. 흐르지 않으면 가는 선. 화살촉과 점의 크기는 굵기와 상관없이 같다</p>
      {KINDS.map(({ caption, mode, shape, hot, selected, insertable }) => (
        <div key={caption} className="catalog-floor catalog-edges" role="group" aria-label={caption}>
          {FLOWS.map((flow) => (
            <figure key={flow}>
              {/* 견본 그림의 좌표(가로 120). 화면 크기는 CSS 가 정한다 */}
              <svg className="catalog-edge" viewBox="0 0 120 24" aria-hidden="true">
                <ConnectionLine x1={4} y1={12} x2={112} y2={12} mode={mode} road={roadOf({ mode, flow })} selected={selected} insertable={insertable} />
                {flow > 0 && <DotSample shape={shape} hot={hot} points={DOT_POINTS} />}
              </svg>
              <figcaption>{`${caption} · 초당 ${flow.toLocaleString('ko-KR')}`}</figcaption>
            </figure>
          ))}
        </div>
      ))}
      <div className="catalog-floor catalog-reasons">
        <ConnectReason text="놓으면 API 서버와 DB 사이에 끼워집니다" />
      </div>
    </Section>
  )
}
