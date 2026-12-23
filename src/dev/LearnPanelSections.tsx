import { useState } from 'react'
import { ConnectionHead, SettingsPanel } from '../panel/SettingsPanel'
import { FieldGroup, SelectField } from '../panel/fields'
import { LearnGroup } from '../panel/LearnGroup'
import { MethodLearnButton } from '../panel/LearnOpener'
import type { GroupFolds } from '../panel/useGroupFolds'
import { Section } from './Section'

// 설정 패널의 알아보기(SPEC-011) 견본: 묶음(접힘 · 펴짐)과 방식 옆 단추. 누르면 접고 펴지기만 하고 창은 뜨지 않는다
export function LearnPanelSections() {
  return (
    <Section title="패널의 알아보기">
      <p className="catalog-caption">묶음 "알아보기": 접힘(한 줄, 넘치면 말줄임) · 펴짐(역할 · 언제 쓰나 · 더 보기). 마지막은 방식 옆 단추(이름은 고른 방식을 따른다)</p>
      <div className="catalog-panels">
        <LearnGroupSample />
        <LearnGroupSample open />
        <MethodSample />
      </div>
    </Section>
  )
}

const noop = () => undefined

function useSampleFolds(open: boolean): GroupFolds {
  const [opened, setOpened] = useState(open)
  return { isOpen: () => opened, toggle: () => setOpened(!opened) }
}

function LearnGroupSample({ open = false }: { open?: boolean }) {
  const folds = useSampleFolds(open)
  return (
    <SettingsPanel head={<ConnectionHead from="API 서버" to="큐" modeLabel="넣기" />}>
      <LearnGroup entryId="enqueue" folds={folds} onLearn={noop} />
    </SettingsPanel>
  )
}

const METHODS = [
  { value: 'karpenter', label: 'Karpenter' },
  { value: 'clusterAutoscaler', label: 'Cluster Autoscaler' },
] as const

function MethodSample() {
  const [method, setMethod] = useState<(typeof METHODS)[number]['value']>('karpenter')
  const folds = useSampleFolds(true)
  const change = (value: string) => setMethod(METHODS.find((candidate) => candidate.value === value)?.value ?? method)
  return (
    <SettingsPanel head={<h3 className="panel-title">EKS 클러스터</h3>}>
      <FieldGroup title="노드 확장" fold={{ summary: 'Karpenter · 뜨는 데 60초', open: folds.isOpen(''), onToggle: () => folds.toggle('') }}>
        <SelectField label="방식" aside={<MethodLearnButton entryId={method} onLearn={noop} />} value={method} options={METHODS} onChange={change} />
      </FieldGroup>
    </SettingsPanel>
  )
}
