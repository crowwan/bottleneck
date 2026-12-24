import { useState } from 'react'
import { K8S_WORDS } from '../display/k8sWords'
import { ElementBlock } from '../element/ElementBlock'
import { ElementGraph } from '../graph/ElementGraph'
import type { BehindTime, ElementData, GraphMarkerData, GraphPoint } from '../graph/graphData'
import { MethodLearnButton } from '../panel/LearnOpener'
import { FieldGroup, NumberField, SelectField, SwitchField } from '../panel/fields'
import { SettingsPanel } from '../panel/SettingsPanel'
import { AXIS, ELEMENT, ELEMENT_LABEL, ELEMENT_NOW, NOW, PREVIOUS_NOW } from './graphSamples'
import { Section } from './Section'

// 확장 방식 설정(SPEC-008)의 부품 견본: 접는 묶음, "쉬는 중", 앞 시험의 선, 못 따라간 동안의 길이. 값은 여기서 적은 것이다

const noop = () => undefined
const POD_METHODS = [
  { value: 'utilization', label: '사용률 기준 (HPA)' },
  { value: 'queue', label: '큐에 쌓인 것 기준 (KEDA)' },
] as const

// 앞 시험의 처리 한도. 늘기 시작하는 1:30 까지는 지금 시험과 같다
const SLOWER: readonly GraphPoint[] = [[0, 500], [180, 700], [210, 1000], [240, 1300], [300, 1300]]
const FASTER: readonly GraphPoint[] = [[0, 500], [75, 700], [90, 1000], [105, 1300], [300, 1300]]
const BEHIND: BehindTime = { now: 105, previous: 180 }

type LineSample = { caption: string; data: ElementData; now: GraphMarkerData }
const LINES: readonly LineSample[] = [
  { caption: '앞 시험이 더 늦었다: 점선이 지금의 처리 한도 아래에', data: { ...ELEMENT, previous: SLOWER }, now: PREVIOUS_NOW },
  { caption: '앞 시험이 더 빨랐다: 점선이 못 따라간 동안의 면 위를 지난다', data: { ...ELEMENT, previous: FASTER }, now: PREVIOUS_NOW },
  {
    caption: '큐: 앞 시험의 쌓인 것',
    data: {
      axis: AXIS,
      picked: { kind: 'queue', max: 20_000, waiting: [[0, 0], [60, 0], [NOW, 9000]] },
      nodeUps: [],
      previous: [[0, 0], [60, 0], [180, 18_000], [270, 0], [300, 0]],
    },
    now: { at: NOW, rate: [{ line: 'waiting', text: '쌓임' }, { line: 'previous', text: '앞 시험' }], response: null, down: false },
  },
  {
    caption: '앞 시험(10분)이 지금 시험(5분)보다 길었다: 지금 축에 드는 데까지만',
    data: { ...ELEMENT, previous: [[0, 500], [240, 700], [360, 1000], [600, 1300]] },
    now: PREVIOUS_NOW,
  },
]

// 넘은 적이 없는 시험: 처리 한도가 늘 들어오는 양 위에 있다
const KEPT_UP: ElementData = { ...ELEMENT, picked: { kind: 'load', max: 2000, incoming: ELEMENT.picked.kind === 'load' ? ELEMENT.picked.incoming : [], limit: [[0, 1600], [NOW, 1600]], behind: [] } }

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
        <div className="catalog-floating-cards">
          {LINES.map(({ caption, data, now }) => (
            <figure key={caption} className="catalog-graph-card">
              <figcaption className="catalog-caption">{caption}</figcaption>
              <ElementGraph label={ELEMENT_LABEL} data={data} now={now} />
            </figure>
          ))}
        </div>
      </Section>

      <Section title="못 따라간 동안의 길이">
        <p className="catalog-caption">요소 그래프 아래의 한 줄</p>
        <div className="catalog-floating-cards">
          {TIMES.map(({ caption, time }) => (
            <figure key={caption} className="catalog-graph-card">
              <figcaption className="catalog-caption">{caption}</figcaption>
              <ElementGraph label={ELEMENT_LABEL} data={{ ...(time.now === 0 ? KEPT_UP : ELEMENT), previous: time.previous === null ? undefined : SLOWER }} now={time.previous === null ? ELEMENT_NOW : PREVIOUS_NOW} behindTime={time} />
            </figure>
          ))}
        </div>
      </Section>
    </>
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
        <NumberField label="노드가 뜨는 시간" unit="초" {...fixed('60')} />
      </FieldGroup>
    </SettingsPanel>
  )
}

function fixed(text: string) {
  return { text, onTextChange: noop, onCommit: noop }
}
