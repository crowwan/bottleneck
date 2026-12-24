import { ConnectionLine, OverflowLabel, OverflowStrip } from '../canvas/ConnectionEdge'
import { roadLabelAt } from '../canvas/overflowPlace'
import { TraceLabel, TraceOutline } from '../canvas/RoadTrace'
import { roadOf, roadWidthOf, type RoadEnds } from '../display/road'
import { ElementBlock } from '../element/ElementBlock'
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

// 바꾼 흔적의 견본: 전의 양 → 지금의 양. 줄어듦, 늘어남, 흐르지 않던 것, 없어진 연결
const TRACES = [
  { caption: '줄어듦', was: 500, is: 150 },
  { caption: '늘어남', was: 150, is: 500 },
  { caption: '흐르지 않던 길', was: 0, is: 500 },
  { caption: '없어진 연결', was: 500, is: null },
] as const

function TraceSample({ caption, was, is }: (typeof TRACES)[number]) {
  return (
    <figure className="catalog-overflow">
      <svg className="catalog-edge" viewBox="0 0 120 24" aria-hidden="true">
        {is !== null && <ConnectionLine {...OVERFLOW_LINE} mode="call" road={roadOf({ mode: 'call', flow: is }, undefined)} />}
        <TraceOutline {...OVERFLOW_LINE} width={roadWidthOf(was)} />
      </svg>
      {is !== null && <TraceLabel label={{ before: `초당 ${was}`, after: `→ ${is}` }} at={roadLabelAt(OVERFLOW_LINE, BELOW)} />}
      <figcaption>{caption}</figcaption>
    </figure>
  )
}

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
      <OverflowLabel label={{ amount: `초당 ${flow.toLocaleString('ko-KR')}`, limit: `한도 ${(flow * (1 - share)).toLocaleString('ko-KR')}` }} at={roadLabelAt(OVERFLOW_LINE, BELOW)} />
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
      <p className="catalog-caption">바꾼 흔적: 바꾸기 전의 굵기가 점선 테두리로, 막대의 전의 자리가 세로 눈금으로 6초 동안 남는다</p>
      <div className="catalog-floor catalog-edges" role="group" aria-label="바꾼 흔적">
        {TRACES.map((sample) => (
          <TraceSample key={sample.caption} {...sample} />
        ))}
      </div>
      <div className="catalog-floor catalog-blocks" role="group" aria-label="바꾼 흔적 · 막대">
        <ElementBlock kind="db" name="DB" state="ok" usage={0.38} primary="38%" usageBefore={1} />
        <ElementBlock kind="db" name="DB" state="down" usage={1.25} primary="125%" usageBefore={0.38} />
        <ElementBlock kind="compute" name="API 서버" state="ok" usage={0.27} cells={16} primary="27%" usageBefore={0.75} />
      </div>
    </Section>
  )
}
