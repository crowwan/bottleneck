import { useState } from 'react'
import type { FieldText } from '../controls/useDraft'
import { K8S_WORDS } from '../display/k8sWords'
import { ElementBlock } from '../element/ElementBlock'
import { createGraphHistory } from '../graph/history'
import { ElementGraph } from '../graph/ElementGraph'
import type { PickedLines, RolloutData } from '../graph/graphData'
import { useSimLoop } from '../loop/useSimLoop'
import { FieldGroup, NumberField, PanelNote, SwitchField } from '../panel/fields'
import { rolloutPartsOf } from '../panel/rolloutParts'
import { SettingsPanel } from '../panel/SettingsPanel'
import { exampleById } from '../sim/examples'
import { CardFrame } from './CardSections'
import { ELEMENT, ELEMENT_LABEL, ELEMENT_NOW } from './graphSamples'
import { Section } from './Section'

const ARCHITECTURE = exampleById('apiDb').architecture
const STILL = { request: () => 0, cancel: () => undefined }
const noop = () => undefined

const NOT_RUN: PickedLines = { kind: 'load', max: 0, incoming: [], limit: [], behind: [] }
const GRAPHS: ReadonlyArray<{ caption: string; rollout: RolloutData; ran?: boolean }> = [
  { caption: '돌리기 전: 적어 둔 시작(1:00)의 세로 점선', rollout: { spans: [], planned: 60 }, ran: false },
  { caption: '진행 중: 지금까지의 구간', rollout: { spans: [{ from: 80, to: 135 }], planned: null } },
  { caption: '끝난 배포가 둘: 글자는 앞의 것에 하나', rollout: { spans: [{ from: 10, to: 50 }, { from: 62, to: 120 }], planned: null } },
]

// 롤링 배포의 보기(SPEC-024): 카드의 묶음 "배포", 블록의 배지, 요소 그래프의 구간. 칸의 값은 고정이고 맨 위의 줄 · 접힌 한 줄 · 단추는 멈춘 계산에 이어져 있다.
// 새 버전의 파드는 "클러스터 칸"과 "클러스터 안"에 있다
export function RolloutSections() {
  return (
    <Section title="배포">
      <p className="catalog-caption">카드의 묶음 "배포": 끈 것, 켠 것(시작 칸이 생긴다)과 진행 중. 맨 위의 줄은 배포한 적이 없으면 그렇다고, 진행 중이면 새 버전과 Ready 의 수를, 끝난 뒤에는 걸린 시간을 말한다. 접으면 진행 중의 한 줄이 바뀐다. 진행 중이면 단추가 "배포 중"으로 꺼지고 포커스는 남는다. 단추에 올리면 kubectl 의 한 줄이 뜬다</p>
      <div className="catalog-floor catalog-edit">
        <CardFrame>
          <RolloutSample enabled={false} rolling={false} />
        </CardFrame>
        <CardFrame>
          <RolloutSample enabled rolling />
        </CardFrame>
      </div>
      <p className="catalog-caption">블록의 배지 "배포 중": 괜찮음일 때만. 주의 · 무너짐의 배지가 앞선다</p>
      <div className="catalog-floor catalog-blocks">
        <ElementBlock kind="compute" name="API 서버" state="ok" badge="배포 중" usage={0.72} cells={8} primary="72%" />
        <ElementBlock kind="compute" name="API 서버" state="ok" badge="배포 중" usage={0.72} cells={8} primary="72%" selected />
      </div>
      <p className="catalog-caption">요소 그래프의 배포의 구간</p>
      <div className="catalog-floating-cards">
        {GRAPHS.map(({ caption, rollout, ran = true }) => (
          <figure key={caption} className="catalog-graph-card">
            <figcaption className="catalog-caption">{caption}</figcaption>
            <ElementGraph label={ELEMENT_LABEL} data={{ ...ELEMENT, picked: ran ? ELEMENT.picked : NOT_RUN, rollout }} now={ran ? ELEMENT_NOW : null} />
          </figure>
        ))}
      </div>
    </Section>
  )
}

function RolloutSample({ enabled, rolling }: { enabled: boolean; rolling: boolean }) {
  const loop = useSimLoop(ARCHITECTURE, { frames: STILL, running: false })
  const [parts] = useState(() => rolloutPartsOf(loop, createGraphHistory(loop), 'api'))
  useState(() => rolling && loop.startRollout('api')) // 멈춘 채라 누른 뒤의 모습 그대로다
  const [open, setOpen] = useState(true)
  return (
    <SettingsPanel head={<h3 className="panel-title">API 서버</h3>}>
      <FieldGroup title="배포" fold={{ summary: parts.summary(enabled ? '1:00 · 25% · 25%' : '25% · 25%'), open, onToggle: () => setOpen(!open) }}>
        {parts.status}
        <SwitchField label="배포" checked={enabled} onChange={noop} />
        {enabled && <NumberField label="시작" unit="초" {...fixed('60')} />}
        <NumberField label={K8S_WORDS.maxSurge.word} hint={K8S_WORDS.maxSurge.hint} unit="%" {...fixed('25')} />
        <NumberField label={K8S_WORDS.maxUnavailable.word} hint={K8S_WORDS.maxUnavailable.hint} unit="%" {...fixed('25')} />
        <PanelNote>시작을 바꾸면 처음부터 다시 돕니다</PanelNote>
        {parts.button}
      </FieldGroup>
    </SettingsPanel>
  )
}

function fixed(text: string): FieldText {
  return { text, onTextChange: noop, onCommit: noop }
}
