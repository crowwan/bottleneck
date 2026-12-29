import { useState } from 'react'
import type { FieldText } from '../controls/useDraft'
import { K8S_WORDS } from '../display/k8sWords'
import { useSimLoop } from '../loop/useSimLoop'
import { FieldGroup, NumberField, PanelNote, SwitchField } from '../panel/fields'
import { LiveRolloutButton } from '../panel/LiveRolloutButton'
import { SettingsPanel } from '../panel/SettingsPanel'
import { exampleById } from '../sim/examples'
import { CardFrame } from './CardSections'
import { Section } from './Section'

const ARCHITECTURE = exampleById('apiDb').architecture
const STILL = { request: () => 0, cancel: () => undefined }
const noop = () => undefined

// 카드의 묶음 "배포"(SPEC-024). 칸의 값은 고정이고 단추만 멈춘 계산에 이어져 있다
export function RolloutSections() {
  return (
    <Section title="배포">
      <p className="catalog-caption">카드의 묶음 "배포": 끈 것, 켠 것(시작 칸이 생긴다)과 진행 중. 진행 중이면 단추가 "배포 중"으로 꺼지고 포커스는 남는다. 단추에 올리면 kubectl 의 한 줄이 뜬다</p>
      <div className="catalog-floor catalog-edit">
        <CardFrame>
          <RolloutSample enabled={false} rolling={false} />
        </CardFrame>
        <CardFrame>
          <RolloutSample enabled rolling />
        </CardFrame>
      </div>
    </Section>
  )
}

function RolloutSample({ enabled, rolling }: { enabled: boolean; rolling: boolean }) {
  const loop = useSimLoop(ARCHITECTURE, { frames: STILL, running: false })
  useState(() => rolling && loop.startRollout('api')) // 멈춘 채라 누른 뒤의 모습 그대로다
  const [open, setOpen] = useState(true)
  return (
    <SettingsPanel head={<h3 className="panel-title">API 서버</h3>}>
      <FieldGroup title="배포" fold={{ summary: enabled ? '1:00 · 25% · 25%' : '25% · 25%', open, onToggle: () => setOpen(!open) }}>
        <SwitchField label="배포" checked={enabled} onChange={noop} />
        {enabled && <NumberField label="시작" unit="초" {...fixed('60')} />}
        <NumberField label={K8S_WORDS.maxSurge.word} hint={K8S_WORDS.maxSurge.hint} unit="%" {...fixed('25')} />
        <NumberField label={K8S_WORDS.maxUnavailable.word} hint={K8S_WORDS.maxUnavailable.hint} unit="%" {...fixed('25')} />
        <PanelNote>시작을 바꾸면 처음부터 다시 돕니다</PanelNote>
        <LiveRolloutButton loop={loop} elementId="api" />
      </FieldGroup>
    </SettingsPanel>
  )
}

function fixed(text: string): FieldText {
  return { text, onTextChange: noop, onCommit: noop }
}
