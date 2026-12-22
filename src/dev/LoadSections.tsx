import { useState } from 'react'
import { Graph } from '../graph/Graph'
import type { GraphAxis, GraphData, GraphMarkerData, GraphPoint } from '../graph/graphData'
import { GraphStrip, type LegendItem } from '../graph/GraphStrip'
import { ShapeSelect } from '../graph/ShapeSelect'
import { SelectBox } from '../panel/fields'
import { Section } from './Section'

// 부하 테스트(SPEC-005)의 부품 견본: 모양·길이 고르는 칸, 그래프 띠, 그래프. 값은 계산에서 오지 않고 여기서 적은 것이다

// 모양 넷: (시험 길이에 대한 시각 비율, 꼭대기에 대한 값 비율). SPEC-005 "모양 넷" 표 그대로
const SHAPES: ReadonlyArray<{ value: string; label: string; points: readonly GraphPoint[] }> = [
  { value: 'flat', label: '일정', points: [[0, 1], [1, 1]] },
  { value: 'ramp', label: '서서히', points: [[0, 0.25], [0.1, 0.25], [0.6, 1], [0.8, 1], [0.95, 0.25], [1, 0.25]] },
  { value: 'spike', label: '갑자기', points: [[0, 0.25], [0.2, 0.25], [0.2, 1], [0.8, 1], [0.8, 0.25], [1, 0.25]] },
  {
    value: 'step',
    label: '계단',
    points: [[0, 0.25], [0.2, 0.25], [0.2, 0.5], [0.4, 0.5], [0.4, 0.75], [0.6, 0.75], [0.6, 1], [0.8, 1], [0.8, 0.25], [1, 0.25]],
  },
]
const LENGTHS = [
  { value: '300', label: '5분' },
  { value: '600', label: '10분' },
]

const LABEL = '시간에 따른 트래픽과 응답 시간'
const AXIS: GraphAxis = { start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] }

// "갑자기", 꼭대기 1,200, 2:15 까지 돈 것
const NOW = 135
const TRAFFIC: readonly GraphPoint[] = [[0, 300], [59, 300], [60, 1200], [NOW, 1200]]
const TRAFFIC_ONLY: GraphData = {
  axis: AXIS,
  max: 1500,
  traffic: TRAFFIC,
  upcoming: [[NOW, 1200], [240, 1200], [240, 300], [300, 300]],
  picked: null,
  response: { points: [[0, 0.06], [NOW, 0.06]], max: 3.5, down: [] },
}
// API 서버를 골랐을 때: 1:00 부터 못 따라가고 개수가 15초마다 는다. 따라잡지 못한 채 무너져 있다
const PICKED: GraphData = {
  ...TRAFFIC_ONLY,
  picked: {
    kind: 'load',
    incoming: TRAFFIC,
    limit: [[0, 500], [90, 600], [105, 700], [120, 900], [NOW, 1000]],
    behind: [{ from: 59, to: NOW }],
  },
  response: { points: [[0, 0.06], [59, 0.06], [64, 1.4], [72, 3], [NOW, 3]], max: 3.5, down: [{ from: 60, to: NOW }] },
}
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
  response: { points: [[80, 3], [195, 3], [215, 0.06], [380, 0.06]], max: 3.5, down: [{ from: 80, to: 215 }] },
}

// 좁은 폭: 2:50, 축의 반을 넘은 때
const NARROW: GraphData = {
  ...TRAFFIC_ONLY,
  traffic: [...TRAFFIC, [170, 1200]],
  upcoming: [[170, 1200], [240, 1200], [240, 300], [300, 300]],
  response: { points: [...PICKED.response.points, [170, 3]], max: 3.5, down: [{ from: 60, to: 170 }] },
}

const TRAFFIC_NOW: GraphMarkerData = { at: NOW, rate: ['초당 1,200'], response: '응답 60ms', down: false }
const PICKED_NOW: GraphMarkerData = { at: NOW, rate: ['초당 1,200', '처리 한도 1,000 · 개수 10+2'], response: '응답 3.0초 · 오류 20%', down: true }

const TRAFFIC_LEGEND: readonly LegendItem[] = [
  { line: 'traffic', label: '트래픽' },
  { line: 'upcoming', label: '올 모양' },
]
const PICKED_LEGEND: readonly LegendItem[] = [
  ...TRAFFIC_LEGEND,
  { line: 'incoming', label: '들어오는 양' },
  { line: 'limit', label: '처리 한도' },
  { line: 'behind', label: '못 따라간 동안' },
]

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
    caption: '아직 돌지 않음, 꼭대기 0: 올 모양이 바닥에 붙는다',
    legend: TRAFFIC_LEGEND,
    data: { ...TRAFFIC_ONLY, max: 0, traffic: [], upcoming: [[0, 0], [300, 0]], response: { points: [], max: 0, down: [] } },
    now: null,
  },
]

export function LoadSections() {
  return (
    <>
      <Section title="모양·길이 고르는 칸">
        <p className="catalog-caption">조작 줄에서 부하 테스트의 모양(일정·서서히·갑자기·계단)과 시험 길이. 레이블은 보이지 않고 이름만 있다. 골라 보면 그림이 바뀐다</p>
        <div className="catalog-floor catalog-controls">
          {SHAPES.map((shape) => (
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
              <Graph label={LABEL} data={data} now={now} pointer={pointer} />
            </GraphStrip>
          </div>
        ))}
        <p className="catalog-caption">좁은 폭: 이름표가 축의 반을 넘으면 왼쪽으로</p>
        <div className="catalog-narrow">
          <GraphStrip open onToggle={() => undefined} legend={TRAFFIC_LEGEND}>
            <Graph
              label={LABEL}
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

function ShapeSample({ initial, name }: { initial: string; name: string }) {
  const [value, setValue] = useState(initial)
  const points = SHAPES.find((shape) => shape.value === value)?.points ?? []
  return <ShapeSelect name={name} value={value} options={SHAPES} points={points} onChange={setValue} />
}

function LengthSample() {
  const [value, setValue] = useState('300')
  return <SelectBox name="시험 길이" value={value} options={LENGTHS} onChange={setValue} />
}

function StripSample({ folded = false }: { folded?: boolean }) {
  const [open, setOpen] = useState(!folded)
  return (
    <GraphStrip open={open} onToggle={() => setOpen(!open)} legend={PICKED_LEGEND}>
      <Graph label={LABEL} data={PICKED} now={PICKED_NOW} />
    </GraphStrip>
  )
}
