import { useState } from 'react'
import { DURATION_OPTIONS, SHAPE_OPTIONS, shapePoints } from '../controls/loadTest'
import { ElementGraph } from '../graph/ElementGraph'
import type { BehindTime, ElementData, GraphMarkerData, OverviewData } from '../graph/graphData'
import { GraphStrip } from '../graph/GraphStrip'
import { MiniGraph } from '../graph/MiniGraph'
import { OverviewGraph } from '../graph/OverviewGraph'
import { ShapeSelect } from '../graph/ShapeSelect'
import { SelectBox } from '../panel/fields'
import { DEFAULT_DURATION, isLoadShape, type LoadShape } from '../sim/architecture'
import { AXIS, BROKEN, BROKEN_NOW, ELEMENT, ELEMENT_LABEL, ELEMENT_NOW, FINE, FINE_NOW, NOW, OVERVIEW_LABEL } from './graphSamples'
import { Section } from './Section'

// 부하 테스트(SPEC-005)와 그래프 나누기(SPEC-014)의 부품 견본: 모양·길이 고르는 칸, 시험 전체의 그래프, 작은 그래프, 요소 그래프, 좁은 화면의 띠.
// 그래프의 값은 계산에서 오지 않고 여기서 적은 것이다

// 끝 값으로 이어 가는 중: 6:20 이 오른쪽 끝이고 1:20 부터 보인다. 4:00 에 따라잡아 면이 그친다
const SHIFTED_AXIS = { start: 80, end: 380, ticks: [120, 180, 240, 300, 360] }
const SHIFTED: OverviewData = {
  axis: SHIFTED_AXIS,
  max: 1500,
  traffic: [[80, 1200], [239, 1200], [240, 300], [380, 300]],
  upcoming: [],
  response: { lines: [[[80, 3], [195, 3], [215, 0.06], [380, 0.06]]], max: 3.5, down: [{ from: 80, to: 215 }] },
}
const SHIFTED_ELEMENT: ElementData = {
  axis: SHIFTED_AXIS,
  picked: {
    kind: 'load',
    max: 1500,
    incoming: SHIFTED.traffic,
    limit: [[80, 500], [105, 700], [135, 900], [165, 1100], [195, 1300], [270, 1200], [285, 1100], [300, 1000], [315, 900], [380, 900]],
    behind: [{ from: 80, to: 195 }],
  },
  nodeUps: [],
}
const NOT_RUN: OverviewData = { ...FINE, max: 0, traffic: [], upcoming: [[0, 0], [300, 0]], response: { lines: [], max: 0, down: [] } }

type Overview = { caption: string; data: OverviewData; now: GraphMarkerData | null; pointer?: GraphMarkerData }
const OVERVIEWS: readonly Overview[] = [
  { caption: '버티는 동안: 선의 이름은 지금 선의 이름표에', data: FINE, now: FINE_NOW },
  { caption: '무너진 동안의 응답 시간', data: BROKEN, now: BROKEN_NOW },
  { caption: '축이 밀린 모습: 지금 선이 오른쪽 끝, 이름표는 왼쪽. 올 모양이 없다', data: SHIFTED, now: { ...FINE_NOW, at: 380, rate: [{ line: 'traffic', text: '트래픽' }] } },
  { caption: '포인터 값: 지난 시각', data: BROKEN, now: BROKEN_NOW, pointer: { at: 62, rate: [{ line: 'traffic', text: '트래픽 초당 1,200' }], response: '응답 860ms', down: true } },
  { caption: '포인터 값: 지나지 않은 시각은 올 모양의 값만', data: FINE, now: FINE_NOW, pointer: { at: 270, rate: [{ line: 'upcoming', text: '올 모양 초당 300' }], response: null, down: false } },
  {
    caption: '보내는 요청이 없던 동안(0:45~1:30): 응답 시간의 선이 끊긴다',
    data: {
      ...FINE,
      traffic: [[0, 1200], [44, 1200], [45, 0], [89, 0], [90, 1200], [NOW, 1200]],
      response: { lines: [[[0, 0.06], [44, 0.06]], [[90, 0.06], [NOW, 0.06]]], max: 0.08, down: [] },
    },
    now: FINE_NOW,
  },
  { caption: '아직 돌지 않음, 꼭대기 0: 올 모양이 바닥에 붙는다', data: NOT_RUN, now: null },
]

const MINIS: ReadonlyArray<{ caption: string; data: OverviewData }> = [
  { caption: '버티는 동안', data: FINE },
  { caption: '1:00 부터 무너져 있다: 축 아래의 빨간 줄', data: BROKEN },
  { caption: '무너졌다가 돌아온 뒤, 축이 밀린 모습', data: SHIFTED },
  { caption: '아직 돌지 않음', data: NOT_RUN },
]

type Element = { caption: string; data: ElementData; now: GraphMarkerData; pointer?: GraphMarkerData; behindTime: BehindTime | null; label?: string }
const ELEMENTS: readonly Element[] = [
  { caption: '들어오는 양 · 처리 한도 · 못 따라간 동안', data: ELEMENT, now: ELEMENT_NOW, behindTime: { now: 76, previous: null } },
  {
    caption: '큐: 쌓인 것. 견줄 한도가 없어 길이가 없다',
    data: { axis: AXIS, picked: { kind: 'queue', max: 20_000, waiting: [[0, 0], [60, 0], [NOW, 15_000]] }, nodeUps: [] },
    now: { ...ELEMENT_NOW, rate: [{ line: 'waiting', text: '쌓임' }] },
    behindTime: null,
    label: '시간에 따라 쌓인 것',
  },
  { caption: '축이 밀린 모습', data: SHIFTED_ELEMENT, now: { ...ELEMENT_NOW, at: 380 }, behindTime: { now: 115, previous: null } },
  {
    caption: '포인터 값: 가장 긴 이름표도 그래프 안에',
    data: ELEMENT,
    now: ELEMENT_NOW,
    pointer: { at: 140, rate: [{ line: 'incoming', text: '들어오는 양 초당 20,000' }, { line: 'limit', text: '처리 한도 20,000 · 파드 100+12' }, { text: 'Pending 999,760' }], response: null, down: false },
    behindTime: { now: 76, previous: null },
  },
  { caption: '포인터 값: 지나지 않은 시각', data: ELEMENT, now: ELEMENT_NOW, pointer: { at: 270, rate: [{ line: 'incoming', text: '들어오는 양 —' }], response: null, down: false }, behindTime: { now: 76, previous: null } },
]

export function LoadSections() {
  return (
    <>
      <Section title="모양·길이 고르는 칸">
        <p className="catalog-caption">조작 줄에서 부하 테스트의 모양(일정·서서히·갑자기·계단·몰아서)과 시험 길이. 레이블은 보이지 않고 이름만 있다. 골라 보면 그림이 바뀐다</p>
        <div className="catalog-floor catalog-controls">
          {SHAPE_OPTIONS.map((shape) => (
            <ShapeSample key={shape.value} initial={shape.value} name={`${shape.label} 견본 모양`} />
          ))}
          <LengthSample />
        </div>
      </Section>

      <Section title="그래프 판">
        <p className="catalog-caption">시험 전체: 위 칸은 트래픽과 올 모양, 아래 칸은 응답 시간. 범례 줄이 없다</p>
        {OVERVIEWS.map(({ caption, data, now, pointer }) => (
          <div key={caption}>
            <p className="catalog-caption">{caption}</p>
            <div className="catalog-graph-sheet">
              <OverviewGraph label={OVERVIEW_LABEL} data={data} now={now} pointer={pointer} />
            </div>
          </div>
        ))}
      </Section>

      <Section title="작은 그래프">
        <p className="catalog-caption">조작 조각에서 그래프 판을 여닫는 단추. 누르면 테두리가 진해진다</p>
        <div className="catalog-floating-cards">
          {MINIS.map((sample) => (
            <MiniSample key={sample.caption} {...sample} />
          ))}
        </div>
      </Section>

      <Section title="요소 그래프">
        <p className="catalog-caption">카드의 "그래프" 구역. 카드의 폭이다</p>
        <div className="catalog-floating-cards">
          {ELEMENTS.map(({ caption, label = ELEMENT_LABEL, ...graph }) => (
            <figure key={caption} className="catalog-graph-card">
              <figcaption className="catalog-caption">{caption}</figcaption>
              <ElementGraph label={label} {...graph} />
            </figure>
          ))}
        </div>
      </Section>

      <Section title="그래프 띠">
        <p className="catalog-caption">좁은 화면에서 캔버스와 조작 줄 사이. 펼침 / 접힘(머리 줄만). 단추를 누르면 바뀐다. 이름표가 축의 반을 넘으면 왼쪽으로</p>
        <div className="catalog-narrow">
          <StripSample />
          <StripSample folded />
        </div>
      </Section>
    </>
  )
}

function MiniSample({ caption, data }: { caption: string; data: OverviewData }) {
  const [open, setOpen] = useState(false)
  return (
    <figure className="catalog-graph-mini">
      <figcaption className="catalog-caption">{caption}</figcaption>
      <MiniGraph data={data} open={open} onToggle={() => setOpen(!open)} sheetId="catalog-graph-sheet" />
    </figure>
  )
}

function ShapeSample({ initial, name }: { initial: LoadShape; name: string }) {
  const [value, setValue] = useState(initial)
  return <ShapeSelect name={name} value={value} options={SHAPE_OPTIONS} points={shapePoints(value)} onChange={(next) => isLoadShape(next) && setValue(next)} />
}

function LengthSample() {
  const [value, setValue] = useState(String(DEFAULT_DURATION))
  return <SelectBox name="시험 길이" value={value} options={DURATION_OPTIONS} onChange={setValue} />
}

function StripSample({ folded = false }: { folded?: boolean }) {
  const [open, setOpen] = useState(!folded)
  return (
    <GraphStrip open={open} onToggle={() => setOpen(!open)}>
      <OverviewGraph label={OVERVIEW_LABEL} data={BROKEN} now={{ ...BROKEN_NOW, rate: [{ text: '초당 1,200' }] }} narrow />
    </GraphStrip>
  )
}
