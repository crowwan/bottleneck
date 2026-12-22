import { useState } from 'react'
import { DURATION_OPTIONS, SHAPE_OPTIONS, shapePoints } from '../controls/loadTest'
import { Graph } from '../graph/Graph'
import type { GraphData, GraphMarkerData, LegendItem } from '../graph/graphData'
import { GraphStrip } from '../graph/GraphStrip'
import { ShapeSelect } from '../graph/ShapeSelect'
import { SelectBox } from '../panel/fields'
import { DEFAULT_DURATION, isLoadShape, type LoadShape } from '../sim/architecture'
import { GRAPH_LABEL, NOW, PICKED, PICKED_LEGEND, PICKED_NOW, RESPONSE, TRAFFIC, TRAFFIC_LEGEND, TRAFFIC_NOW, TRAFFIC_ONLY } from './graphSamples'
import { Section } from './Section'

// 부하 테스트(SPEC-005)의 부품 견본: 모양·길이 고르는 칸, 그래프 띠, 그래프. 그래프의 값은 계산에서 오지 않고 여기서 적은 것이다

const QUEUE: GraphData = {
  ...TRAFFIC_ONLY,
  picked: { kind: 'queue', waiting: [[0, 0], [60, 0], [NOW, 15_000]], max: 20_000 },
}
// 끝 값으로 이어 가는 중: 6:20 이 오른쪽 끝이고 1:20 부터 보인다. 4:00 에 따라잡아 면이 그친다
const SHIFTED: GraphData = {
  axis: { start: 80, end: 380, ticks: [120, 180, 240, 300, 360] },
  max: 1500,
  traffic: [[80, 1200], [239, 1200], [240, 300], [380, 300]],
  upcoming: [],
  picked: {
    kind: 'load',
    incoming: [[80, 1200], [239, 1200], [240, 300], [380, 300]],
    limit: [[80, 500], [105, 700], [135, 900], [165, 1100], [195, 1300], [270, 1200], [285, 1100], [300, 1000], [315, 900], [380, 900]],
    behind: [{ from: 80, to: 195 }],
  },
  response: { lines: [[[80, 3], [195, 3], [215, 0.06], [380, 0.06]]], max: 3.5, down: [{ from: 80, to: 215 }] },
  nodeUps: [],
}

// 좁은 폭: 2:50, 축의 반을 넘은 때
const NARROW: GraphData = {
  ...TRAFFIC_ONLY,
  traffic: [...TRAFFIC, [170, 1200]],
  upcoming: [[170, 1200], [240, 1200], [240, 300], [300, 300]],
  response: { lines: [[...RESPONSE, [170, 3]]], max: 3.5, down: [{ from: 60, to: 170 }] },
}

type Sample = { caption: string; legend: readonly LegendItem[]; data: GraphData; now: GraphMarkerData | null; pointer?: GraphMarkerData }
const GRAPHS: readonly Sample[] = [
  { caption: '트래픽만(고른 요소 없음)', legend: TRAFFIC_LEGEND, data: TRAFFIC_ONLY, now: TRAFFIC_NOW },
  { caption: '고른 요소: 들어오는 양·처리 한도·못 따라간 동안, 무너진 동안의 응답 시간', legend: PICKED_LEGEND, data: PICKED, now: PICKED_NOW },
  {
    caption: '큐: 쌓인 것(제 눈금)',
    legend: [...TRAFFIC_LEGEND, { line: 'waiting', label: '쌓인 것' }],
    data: QUEUE,
    now: { at: NOW, rate: ['쌓임 15,000'], response: '응답 60ms', down: false },
  },
  {
    caption: '축이 밀린 모습: 지금 선이 오른쪽 끝, 이름표는 왼쪽',
    legend: PICKED_LEGEND,
    data: SHIFTED,
    now: { at: 380, rate: ['초당 300', '처리 한도 900 · 개수 9'], response: '응답 60ms', down: false },
  },
  {
    caption: '포인터 값: 지난 시각',
    legend: PICKED_LEGEND,
    data: PICKED,
    now: PICKED_NOW,
    pointer: { at: 62, rate: ['초당 1,200', '처리 한도 500 · 개수 5'], response: '응답 860ms', down: true },
  },
  {
    caption: '포인터 값: 지나지 않은 시각은 올 모양의 값만',
    legend: TRAFFIC_LEGEND,
    data: TRAFFIC_ONLY,
    now: TRAFFIC_NOW,
    pointer: { at: 270, rate: ['초당 300'], response: null, down: false },
  },
  {
    caption: '보내는 요청이 없던 동안(0:45~1:30): 응답 시간의 선이 끊긴다',
    legend: TRAFFIC_LEGEND,
    data: {
      ...TRAFFIC_ONLY,
      traffic: [[0, 1200], [44, 1200], [45, 0], [89, 0], [90, 1200], [NOW, 1200]],
      response: { lines: [[[0, 0.06], [44, 0.06]], [[90, 0.06], [NOW, 0.06]]], max: 0.08, down: [] },
    },
    now: TRAFFIC_NOW,
  },
  {
    caption: '아직 돌지 않음, 꼭대기 0: 올 모양이 바닥에 붙는다',
    legend: TRAFFIC_LEGEND,
    data: { ...TRAFFIC_ONLY, max: 0, traffic: [], upcoming: [[0, 0], [300, 0]], response: { lines: [], max: 0, down: [] } },
    now: null,
  },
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

      <Section title="그래프 띠">
        <p className="catalog-caption">캔버스와 조작 줄 사이. 펼침 / 접힘(머리 줄만). 단추를 누르면 바뀐다</p>
        <StripSample />
        <StripSample folded />
      </Section>

      <Section title="그래프">
        {GRAPHS.map(({ caption, legend, data, now, pointer }) => (
          <div key={caption}>
            <p className="catalog-caption">{caption}</p>
            <GraphStrip open onToggle={() => undefined} legend={legend}>
              <Graph label={GRAPH_LABEL} data={data} now={now} pointer={pointer} />
            </GraphStrip>
          </div>
        ))}
        <p className="catalog-caption">좁은 폭: 이름표가 축의 반을 넘으면 왼쪽으로</p>
        <div className="catalog-narrow">
          <GraphStrip open onToggle={() => undefined} legend={TRAFFIC_LEGEND}>
            <Graph
              label={GRAPH_LABEL}
              data={NARROW}
              now={{ at: 170, rate: ['초당 1,200'], response: '응답 3.0초 · 오류 20%', down: true }}
              narrow
            />
          </GraphStrip>
        </div>
      </Section>
    </>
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
    <GraphStrip open={open} onToggle={() => setOpen(!open)} legend={PICKED_LEGEND}>
      <Graph label={GRAPH_LABEL} data={PICKED} now={PICKED_NOW} />
    </GraphStrip>
  )
}
