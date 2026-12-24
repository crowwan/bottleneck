import { NumberField, PanelNote } from '../panel/fields'
import { allocatableText, fitText } from '../panel/sizingText'
import { Section } from './Section'

// 노드의 크기(SPEC-012)의 견본: 설정 패널의 요청량 두 칸과 한 줄 셋. 칸은 ClusterSections 에 있다

const noop = () => undefined

export function SizingSections() {
  return (
    <Section title="설정 패널의 노드의 크기">
      <div className="catalog-panels">
        <aside className="catalog-panel-rows" aria-label="요청량">
          <NumberField label="requests.cpu" unit="m" {...fieldOf('450')} />
          <NumberField label="requests.memory" unit="Mi" {...fieldOf('1024')} />
          <PanelNote>{fitText('m7g.large', { cpu: 450, memory: 1024 })}</PanelNote>
        </aside>
        <aside className="catalog-panel-rows" aria-label="놓이는 수의 다른 문장">
          <PanelNote>{fitText('m7g.large', { cpu: 250, memory: 3072 })}</PanelNote>
          <PanelNote>{fitText('m7g.2xlarge', { cpu: 100, memory: 256 })}</PanelNote>
          <PanelNote>{fitText('m7g.large', { cpu: 2000, memory: 1024 })}</PanelNote>
          <PanelNote>{fitText('m7g.large', { cpu: 450, memory: 8000 })}</PanelNote>
        </aside>
        <aside className="catalog-panel-rows" aria-label="줄 수 있는 양">
          <PanelNote>{allocatableText('m7g.large')}</PanelNote>
        </aside>
      </div>
    </Section>
  )
}

function fieldOf(text: string) {
  return { text, alert: null, onTextChange: noop, onCommit: noop }
}
