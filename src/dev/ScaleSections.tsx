import { useState } from 'react'
import { K8S_WORDS } from '../display/k8sWords'
import { ElementBlock } from '../element/ElementBlock'
import { Graph } from '../graph/Graph'
import type { BehindTime, GraphData, GraphMarkerData, GraphPoint, LegendItem } from '../graph/graphData'
import { GraphStrip } from '../graph/GraphStrip'
import { MethodLearnButton } from '../panel/LearnOpener'
import { FieldGroup, NumberField, SelectField, SwitchField } from '../panel/fields'
import { SettingsPanel } from '../panel/SettingsPanel'
import { GRAPH_LABEL, NOW, PICKED, PICKED_LEGEND, PICKED_NOW, TRAFFIC_LEGEND, TRAFFIC_ONLY } from './graphSamples'
import { Section } from './Section'

// 확장 방식 설정(SPEC-008)의 부품 견본: 접는 묶음, "쉬는 중", 앞 시험의 선, 못 따라간 동안의 길이. 값은 여기서 적은 것이다

const noop = () => undefined
const POD_METHODS = [
  { value: 'utilization', label: '사용률 기준 (HPA)' },
  { value: 'queue', label: '큐에 쌓인 것 기준 (KEDA)' },
] as const

const PREVIOUS: LegendItem = { line: 'previous', label: '앞 시험' }
const LEGEND: readonly LegendItem[] = [...PICKED_LEGEND, PREVIOUS]
// 앞 시험의 처리 한도. 늘기 시작하는 1:30 까지는 지금 시험과 같다
const SLOWER: readonly GraphPoint[] = [[0, 500], [180, 700], [210, 1000], [240, 1300], [300, 1300]]
const FASTER: readonly GraphPoint[] = [[0, 500], [75, 700], [90, 1000], [105, 1300], [300, 1300]]
const BEHIND: BehindTime = { now: 105, previous: 180 }

type LineSample = { caption: string; legend: readonly LegendItem[]; data: GraphData; now: GraphMarkerData }
const LINES: readonly LineSample[] = [
  { caption: '앞 시험이 더 늦었다: 점선이 지금의 처리 한도 아래에', legend: LEGEND, data: { ...PICKED, previous: SLOWER }, now: PICKED_NOW },
  { caption: '앞 시험이 더 빨랐다: 점선이 못 따라간 동안의 면 위를 지난다', legend: LEGEND, data: { ...PICKED, previous: FASTER }, now: PICKED_NOW },
  {
    caption: '큐: 앞 시험의 쌓인 것(큐의 눈금)',
    legend: [...TRAFFIC_LEGEND, { line: 'waiting', label: '쌓인 것' }, PREVIOUS],
    data: {
      ...TRAFFIC_ONLY,
      picked: { kind: 'queue', waiting: [[0, 0], [60, 0], [NOW, 9000]], max: 20_000 },
      previous: [[0, 0], [60, 0], [180, 18_000], [270, 0], [300, 0]],
    },
    now: { at: NOW, rate: ['쌓임 9,000'], response: '응답 60ms', down: false },
  },
  {
    caption: '앞 시험(10분)이 지금 시험(5분)보다 길었다: 지금 축에 드는 데까지만',
    legend: LEGEND,
    data: { ...PICKED, previous: [[0, 500], [240, 700], [360, 1000], [600, 1300]] },
    now: PICKED_NOW,
  },
]

const TIMES: ReadonlyArray<{ caption: string; time: BehindTime }> = [
  { caption: '앞 시험이 있다', time: BEHIND },
  { caption: '앞 시험이 없다', time: { now: 105, previous: null } },
  { caption: '지금 시험에 못 따라간 동안이 없다', time: { now: 0, previous: null } },
  { caption: '지금 시험에는 없고 앞 시험에는 있었다', time: { now: 0, previous: 180 } },
]

export function ScaleSections() {
  return (
    <>
      <Section title="접는 묶음">
        <p className="catalog-caption">
          설정 패널의 "파드 확장"·"노드 확장". 둘 다 접힘(한 줄 요약) / 하나 펼침 / 요약이 길어 말줄임. 접힌 묶음의 높이는 줄 하나와 같다. 눌러 볼 수 있고, Tab
          으로 포커스 링
        </p>
        <div className="catalog-panels">
          <PanelSample pods="사용률 70% · 15초마다" nodes="Karpenter · 뜨는 데 60초" />
          <PanelSample pods="사용률 70% · 15초마다" nodes="Cluster Autoscaler · 뜨는 데 180초" podsOpen />
          <PanelSample pods="파드 하나에 10,000건 · 3,600초마다" nodes="Cluster Autoscaler · 뜨는 데 3,600초" />
        </div>
        <p className="catalog-caption">고른 방식을 받지 않았다(maxReplicas 가 0): 앞 방식인 채로 칸 아래에 알림</p>
        <div className="catalog-panels">
          <SettingsPanel head={<h3 className="panel-title">워커</h3>}>
            <SelectField label="방식" aside={<MethodLearnButton entryId="keda" onLearn={noop} />} value="queue" options={POD_METHODS} onChange={noop} alert="사용률 기준의 minReplicas는 1 이상이어야 합니다" />
          </SettingsPanel>
        </div>
      </Section>

      <Section title="쉬는 중">
        <p className="catalog-caption">파드가 0개이고 들어오는 것도 없는 컴퓨트: 괜찮음 상태에 회색 테두리 배지, 빈 게이지. 평소 / 고름</p>
        <div className="catalog-floor catalog-blocks">
          <ElementBlock kind="compute" name="워커" state="ok" badge="쉬는 중" usage={0} primary="0%" secondary="60ms" />
          <ElementBlock kind="compute" name="워커" state="ok" badge="쉬는 중" usage={0} primary="0%" secondary="60ms" selected />
        </div>
      </Section>

      <Section title="앞 시험의 선">
        {LINES.map(({ caption, legend, data, now }) => (
          <div key={caption}>
            <p className="catalog-caption">{caption}</p>
            <GraphStrip open onToggle={noop} legend={legend}>
              <Graph label={GRAPH_LABEL} data={data} now={now} />
            </GraphStrip>
          </div>
        ))}
      </Section>

      <Section title="못 따라간 동안의 길이">
        <p className="catalog-caption">띠의 머리, 범례 뒤 오른쪽 끝</p>
        {TIMES.map(({ caption, time }) => (
          <div key={caption}>
            <p className="catalog-caption">{caption}</p>
            <GraphStrip open={false} onToggle={noop} legend={time.previous === null ? PICKED_LEGEND : LEGEND} behindTime={time}>
              {null}
            </GraphStrip>
          </div>
        ))}
        <p className="catalog-caption">화면 폭 1024 의 띠: 범례 옆에 들지 않아 다음 줄 오른쪽 끝</p>
        <div className="catalog-strip-1024">
          <StripSample />
        </div>
        <p className="catalog-caption">화면 폭 390 의 띠</p>
        <div className="catalog-narrow">
          <StripSample narrow />
        </div>
      </Section>
    </>
  )
}

function StripSample({ narrow }: { narrow?: boolean }) {
  return (
    <GraphStrip open onToggle={noop} legend={LEGEND} behindTime={BEHIND}>
      <Graph label={GRAPH_LABEL} data={{ ...PICKED, previous: SLOWER }} now={PICKED_NOW} narrow={narrow} />
    </GraphStrip>
  )
}

// 앞뒤에 보통 줄을 하나 두어 묶음의 높이와 구분선을 견준다
function PanelSample({ pods, nodes, podsOpen: initial = false }: { pods: string; nodes: string; podsOpen?: boolean }) {
  const [podsOpen, setPodsOpen] = useState(initial)
  const [nodesOpen, setNodesOpen] = useState(false)
  return (
    <SettingsPanel head={<h3 className="panel-title">API 서버</h3>}>
      <NumberField label="자기 일 시간" unit="ms" {...fixed('60')} />
      <FieldGroup title="파드 확장" fold={{ summary: pods, open: podsOpen, onToggle: () => setPodsOpen(!podsOpen) }}>
        <SwitchField label="자동 확장" checked onChange={noop} />
        <SelectField label="방식" aside={<MethodLearnButton entryId="hpa" onLearn={noop} />} value="utilization" options={POD_METHODS} onChange={noop} />
        <NumberField label={K8S_WORDS.minReplicas.word} hint={K8S_WORDS.minReplicas.hint} {...fixed('2')} />
        <NumberField label="확인 주기" unit="초" {...fixed('15')} />
      </FieldGroup>
      <FieldGroup title="노드 확장" fold={{ summary: nodes, open: nodesOpen, onToggle: () => setNodesOpen(!nodesOpen) }}>
        <NumberField label="노드당 파드 수" {...fixed('4')} />
        <NumberField label="노드가 뜨는 시간" unit="초" {...fixed('60')} />
      </FieldGroup>
    </SettingsPanel>
  )
}

function fixed(text: string) {
  return { text, onTextChange: noop, onCommit: noop }
}
