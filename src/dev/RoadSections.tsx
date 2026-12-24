import { ConnectionLine, OverflowLabel, OverflowStrip } from '../canvas/ConnectionEdge'
import { overflowLabelAt } from '../canvas/overflowPlace'
import { roadOf, type RoadEnds } from '../display/road'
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

// 넘침의 견본: 들어오는 양 가운데 못 받는 몫. 가는 길(초당 100)과 굵은 길(초당 2,000)
const LOST_SHARES = [0.1, 0.5, 1] as const
const OVERFLOW_FLOWS = [100, 2000] as const
const OVERFLOW_LINE = { x1: 4, y1: 12, x2: 112, y2: 12 } as const
const BELOW = { x: 0, y: 1 } as const

function droppingEnds(flow: number, share: number): RoadEnds {
  return {
    stretch: 1,
    receiver: { incoming: flow, capacity: flow * (1 - share), rejected: flow * share, timedOut: 0, downRole: { role: 'cause' } },
  }
}

function OverflowSample({ flow, share }: { flow: number; share: number }) {
  const road = roadOf({ mode: 'call', flow }, droppingEnds(flow, share))
  if (road.width === null || road.overflow === undefined) return null
  return (
    <figure className="catalog-overflow">
      <svg className="catalog-edge" viewBox="0 0 120 24" aria-hidden="true">
        <ConnectionLine {...OVERFLOW_LINE} mode="call" road={road} />
        <DotSample shape="fill" hot points={DOT_POINTS} />
        <OverflowStrip {...OVERFLOW_LINE} side={BELOW} roadWidth={road.width} overflow={road.overflow} />
      </svg>
      <OverflowLabel label={{ amount: `초당 ${flow.toLocaleString('ko-KR')}`, limit: `한도 ${(flow * (1 - share)).toLocaleString('ko-KR')}` }} at={overflowLabelAt(OVERFLOW_LINE, BELOW)} />
      <figcaption>{`초당 ${flow.toLocaleString('ko-KR')} · 못 받는 몫 ${share * 100}%`}</figcaption>
    </figure>
  )
}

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
                <ConnectionLine x1={4} y1={12} x2={112} y2={12} mode={mode} road={roadOf({ mode, flow }, undefined)} selected={selected} insertable={insertable} />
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
      <p className="catalog-caption">넘침: 원인인 요소로 들어가는 호출에서, 못 받는 몫만큼이 빨간 줄이다. 이름표는 넘치는 길에만 붙는다</p>
      <div className="catalog-floor catalog-edges" role="group" aria-label="넘침">
        {OVERFLOW_FLOWS.flatMap((flow) => LOST_SHARES.map((share) => <OverflowSample key={`${flow} ${share}`} flow={flow} share={share} />))}
      </div>
    </Section>
  )
}
