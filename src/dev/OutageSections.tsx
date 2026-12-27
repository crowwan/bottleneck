import { useState } from 'react'
import type { GraphMarkerData, OutageData, OverviewData } from '../graph/graphData'
import { GraphStrip } from '../graph/GraphStrip'
import { MiniGraph } from '../graph/MiniGraph'
import { OverviewGraph } from '../graph/OverviewGraph'
import { ConnectionLine } from '../canvas/ConnectionEdge'
import { DiagramFrames } from '../canvas/DiagramFrames'
import { DocPath } from '../doc/DocPath'
import { DotSample } from '../dots/ConnectionDots'
import { ElementBlock } from '../element/ElementBlock'
import { ConnectionTip } from '../element/ConnectionTip'
import type { Road } from '../display/road'
import { regionFramesOf } from '../frames/diagramRects'
import { FIRST_REGION_ID } from '../sim/architecture'
import { createElement, seoulOnly } from '../sim/products'
import { regionOutage, routedRegions } from '../test/architectures'
import { CardFrame, PickedCard } from './CardSections'
import { AXIS, FINE_NOW, OVERVIEW_LABEL } from './graphSamples'
import { Section } from './Section'

// 그래프의 장애(SPEC-020)의 견본: 구간의 면과 "장애", 세로선. 값은 계산에서 오지 않고 여기서 적은 것이다

// 트래픽은 내내 1,200 이고 5:00 까지 돌았다
const STEADY: OverviewData = {
  axis: AXIS,
  max: 1500,
  traffic: [[0, 1200], [300, 1200]],
  upcoming: [],
  response: { lines: [[[0, 0.06], [210, 0.06], [220, 0.24], [300, 0.24]]], max: 0.3, down: [] },
}
const STEADY_NOW: GraphMarkerData = { ...FINE_NOW, at: 300, rate: [{ line: 'traffic', text: '트래픽' }], response: '응답 240ms' }
const NOT_RUN: OverviewData = { ...STEADY, traffic: [], upcoming: [[0, 1200], [300, 1200]], response: { lines: [], max: 0, down: [] } }

// 상태 확인 30초 × 3번, TTL 60초
const TO_THE_END: OutageData = { spans: [{ from: 60, to: 300 }], marks: [{ kind: 'judged', at: 150, checks: 3 }, { kind: 'moved', at: 210 }] }
// 다 돌아오는 5:30 은 시험의 끝 뒤라 받지 않는다
const COMES_BACK: OutageData = { spans: [{ from: 60, to: 180 }], marks: [...TO_THE_END.marks, { kind: 'healthy', at: 270, checks: 3 }] }
const SHORT: OutageData = { spans: [{ from: 60, to: 105 }], marks: [] }
// 간격 10초: 넷이 다 5분 안에 든다
const ALL_FOUR: OutageData = {
  spans: [{ from: 30, to: 150 }],
  marks: [{ kind: 'judged', at: 60, checks: 3 }, { kind: 'moved', at: 120 }, { kind: 'healthy', at: 180, checks: 3 }, { kind: 'returned', at: 240 }],
}

type Sample = { caption: string; data: OverviewData; now: GraphMarkerData | null }
const SAMPLES: readonly Sample[] = [
  { caption: '끝까지 가는 장애(1:00 ~): 판정 2:30 · 다 넘어감 3:30. 세로선에 올리거나 Tab 으로 가면 이름과 시각이 뜬다', data: { ...STEADY, outage: TO_THE_END }, now: STEADY_NOW },
  { caption: '끝나고 돌아오는 장애(1:00 ~ 3:00): 다시 건강함 4:30. 다 돌아오는 5:30 은 시험의 끝 뒤라 없다', data: { ...STEADY, outage: COMES_BACK }, now: STEADY_NOW },
  { caption: '간격이 10초: 세로선 넷이 다 선다', data: { ...STEADY, outage: ALL_FOUR }, now: STEADY_NOW },
  { caption: '판정에 이르지 못한 짧은 장애(45초): 구간만', data: { ...STEADY, outage: SHORT }, now: STEADY_NOW },
  { caption: '돌리기 전: 구간만 미리 보인다', data: { ...NOT_RUN, outage: { ...TO_THE_END, marks: [] } }, now: null },
  {
    caption: '트래픽이 바닥 가까이면 글자가 칸의 위로 간다',
    data: { ...STEADY, traffic: [[0, 300], [179, 300], [180, 1200], [300, 1200]], outage: TO_THE_END },
    now: STEADY_NOW,
  },
]

const MINIS: ReadonlyArray<{ caption: string; data: OverviewData }> = [
  { caption: '끝까지 가는 장애', data: { ...STEADY, outage: TO_THE_END } },
  { caption: '돌아온 장애, 무너진 동안도 있다', data: { ...STEADY, response: { ...STEADY.response, down: [{ from: 200, to: 240 }] }, outage: COMES_BACK } },
]

const NARROW = 390 // 폰의 폭

export function OutageSections() {
  return (
    <Section title="그래프의 장애">
      <p className="catalog-caption">리전의 장애(SPEC-020): 구간은 옅은 빗금 면과 "장애" 한 단어, 판정 · 다 넘어감 · 다시 건강함 · 다 돌아옴은 점선</p>
      {SAMPLES.map(({ caption, data, now }) => (
        <div key={caption}>
          <p className="catalog-caption">{caption}</p>
          <div className="catalog-graph-sheet">
            <OverviewGraph label={OVERVIEW_LABEL} data={data} now={now} />
          </div>
        </div>
      ))}
      <p className="catalog-caption">작은 그래프: 구간의 면만</p>
      <div className="catalog-floating-cards">
        {MINIS.map((sample) => (
          <MiniSample key={sample.caption} {...sample} />
        ))}
      </div>
      <p className="catalog-caption">폭 390 의 화면의 그래프 띠</p>
      <div className="catalog-outage-strip" style={{ width: NARROW }}>
        <StripSample outage={TO_THE_END} />
        <StripSample outage={ALL_FOUR} />
      </div>
    </Section>
  )
}

// 장애 동안의 캔버스와 카드(SPEC-020): 리전의 틀 · 멈춘 블록 · 그 리전으로 가는 길 · 리전의 카드 · 클러스터 안의 경로
const [DRAWN] = regionFramesOf({ regions: seoulOnly(), elements: [createElement('eks', { id: 'api', name: 'API 서버', x: 0, y: 0 })], connections: [] })
const ROADS: ReadonlyArray<{ caption: string; road: Road; dots: boolean }> = [
  { caption: '평소', road: { width: 7.2 }, dots: true },
  { caption: '판정 전: 가서 모두 실패한다', road: { width: 7.2, outage: 'failing' }, dots: true },
  { caption: '넘어가는 동안', road: { width: 4.4, outage: 'failing' }, dots: true },
  { caption: '넘어간 뒤: 보내지 않는다', road: { width: null, outage: 'cut' }, dots: false },
]
const DOTS = [
  [30, 12],
  [80, 12],
] as const

export function OutageViewSections() {
  const { x, y, width, height } = DRAWN.frames[0].rect
  return (
    <Section title="리전 장애">
      <p className="catalog-caption">장애 동안(SPEC-020) 리전의 틀은 선과 이름표가 빨강이고 이름표 끝에 "장애"가 붙는다. 안의 블록은 테두리 · 그림 · 막대 · 숫자가 흐리고 막대가 빈다. 이름표와 링은 그대로다</p>
      <div className="catalog-floor">
        {[false, true].map((selected) => (
          <figure key={String(selected)}>
            <div className="catalog-frame" style={{ width: Math.max(width, 260), height }}>
              <div className="catalog-frame-block" style={{ left: -x, top: -y }}>
                <DiagramFrames frames={DRAWN.frames} regionCode="ap-northeast-2" regionName="서울" selected={selected} onSelect={() => undefined} outage />
                <ElementBlock kind="compute" name="API 서버" state="ok" outage usage={null} cells={8} primary="—" selected={selected} />
              </div>
            </div>
            <figcaption>{selected ? '장애 · 고름' : '장애'}</figcaption>
          </figure>
        ))}
      </div>
      <p className="catalog-caption">그 리전으로 가는 길</p>
      <div className="catalog-floor catalog-edges" role="group" aria-label="장애 중인 리전으로 가는 길">
        {ROADS.map(({ caption, road, dots }) => (
          <figure key={caption}>
            <svg className="catalog-edge" viewBox="0 0 120 24" aria-hidden="true">
              <ConnectionLine x1={4} y1={12} x2={112} y2={12} mode="call" road={road} />
              {dots && <DotSample shape="fill" hot={false} points={DOTS} />}
            </svg>
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
        <ConnectionTip from="Route 53" to="ALB" mode="호출 · 서울" lines={['초당 300', '리전 장애 — 가서 모두 실패한다', '한국 사용자 초당 300']} />
      </div>
      <p className="catalog-caption">리전의 카드의 장애 절: 끔 · 길이가 있는 장애 · 끝까지. 클러스터 안에 있으면 경로 끝에 "장애"가 붙는다</p>
      <div className="catalog-floor catalog-edit">
        {[routedRegions(), regionOutage('latency', { start: 60, length: 120 }), regionOutage()].map((architecture, index) => (
          <CardFrame key={index}>
            <PickedCard architecture={architecture} selection={{ type: 'region', id: FIRST_REGION_ID }} />
          </CardFrame>
        ))}
        <DocPath name="두 리전" place="서울 · EKS 클러스터" outage onLeave={() => undefined} />
      </div>
    </Section>
  )
}

function MiniSample({ caption, data }: { caption: string; data: OverviewData }) {
  const [open, setOpen] = useState(false)
  return (
    <figure className="catalog-graph-mini">
      <figcaption className="catalog-caption">{caption}</figcaption>
      <MiniGraph data={data} open={open} onToggle={() => setOpen(!open)} sheetId="catalog-outage-sheet" />
    </figure>
  )
}

function StripSample({ outage }: { outage: OutageData }) {
  const [open, setOpen] = useState(true)
  return (
    <GraphStrip open={open} onToggle={() => setOpen(!open)}>
      <OverviewGraph label={OVERVIEW_LABEL} data={{ ...STEADY, outage }} now={{ ...STEADY_NOW, rate: [{ text: '초당 1,200' }] }} />
    </GraphStrip>
  )
}
