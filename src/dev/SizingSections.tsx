import { NumberField, PanelNote } from '../panel/fields'
import { allocatableText, fitText } from '../panel/sizingText'
import { INSTANCES } from '../sim/instances'
import { Section } from './Section'

// 노드의 크기(SPEC-012)의 견본: 설정 패널의 요청량 두 칸과 한 줄 셋. 칸은 ClusterSections 에 있다

const noop = () => undefined
const { allocatable: LARGE, maxPods: LARGE_PODS } = INSTANCES['m7g.large']

export function SizingSections() {
  return (
    <Section title="설정 패널의 노드의 크기">
      <div className="catalog-panels">
        <aside className="settings-panel" aria-label="요청량">
          <NumberField label="requests.cpu" unit="m" {...fieldOf('450')} />
          <NumberField label="requests.memory" unit="Mi" {...fieldOf('1024')} />
          <PanelNote>{fitText({ fits: true, instance: 'm7g.large', count: 4, first: 'cpu' })}</PanelNote>
        </aside>
        <aside className="settings-panel" aria-label="놓이는 수의 다른 문장">
          <PanelNote>{fitText({ fits: true, instance: 'm7g.large', count: 2, first: 'memory' })}</PanelNote>
          <PanelNote>{fitText({ fits: true, instance: 'm7g.2xlarge', count: 58, first: 'maxPods' })}</PanelNote>
          <PanelNote>{fitText({ fits: false, instance: 'm7g.large', over: 'cpu', allocatable: LARGE.cpu })}</PanelNote>
          <PanelNote>{fitText({ fits: false, instance: 'm7g.large', over: 'memory', allocatable: LARGE.memory })}</PanelNote>
        </aside>
        <aside className="settings-panel" aria-label="줄 수 있는 양">
          <PanelNote>{allocatableText(LARGE, LARGE_PODS)}</PanelNote>
        </aside>
      </div>
    </Section>
  )
}

function fieldOf(text: string) {
  return { text, alert: null, onTextChange: noop, onCommit: noop }
}
