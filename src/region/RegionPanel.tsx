import type { ReactNode } from 'react'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_FRAME } from '../learn/entryOf'
import { SelectField } from '../panel/fields'
import { LearnGroup } from '../panel/LearnGroup'
import type { PanelActions } from '../panel/panelActions'
import { SettingsPanel } from '../panel/SettingsPanel'
import type { GroupFolds } from '../panel/useGroupFolds'
import { REGION_CODES, regionIdOf, type Architecture, type Region, type RegionCode } from '../sim/architecture'
import { regionNameOf } from '../display/regionNames'
import { regionWords } from '../language/words/region'
import { OutageFields } from './OutageFields'
import { RegionCopy } from './RegionCopy'
import { regionOptionText } from './regionText'

type RegionPanelProps = {
  architecture: Architecture
  region: Region
  cost: ReactNode // "시간당 $0.30". 도는 계산의 것이라 받는다
  outageFailures?: ReactNode // "이 장애로 실패한 요청 약 N건"(SPEC-020). 비용처럼 도는 계산의 것이다
  actions: PanelActions
  folds: GroupFolds
  onLearn(id: EntryId): void
  onCopy(code: RegionCode): void
  onRemove(): void
}

// 리전을 골랐을 때의 카드(SPEC-018 "리전을 고르고 고치기"): 이름과 코드 → 코드 바꾸기 → 든 것 → 장애(SPEC-020) → 복제 · 지우기 → 알아보기.
// 설정 구역은 아래의 작은 부품을 차례로 놓은 것이라, 절을 더하려면 그 사이에 하나를 더 놓는다
export function RegionPanel({ architecture, region, cost, outageFailures, actions, folds, onLearn, onCopy, onRemove }: RegionPanelProps) {
  const { regions, elements } = architecture
  const used = regions.map(({ code }) => code)
  const head = (
    <div className="panel-head">
      <h2 className="panel-title">{regionNameOf(region.code)}</h2>
      <span className="panel-kind">{region.code}</span>
    </div>
  )
  return (
    <SettingsPanel head={head} learn={<LearnGroup entryId={ENTRY_OF_FRAME.region} folds={folds} onLearn={onLearn} />}>
      <CodeField region={region} used={used} actions={actions} />
      <Contents count={elements.filter((element) => regionIdOf(element) === region.id).length} cost={cost} />
      <OutageFields region={region} duration={architecture.duration} failures={outageFailures} actions={actions} onLearn={onLearn} />
      <div className="panel-buttons">
        <RegionCopy code={region.code} used={used} onCopy={onCopy} />
        {regions.length > 1 && (
          <button type="button" className="panel-button" onClick={onRemove}>
            {regionWords().remove}
          </button>
        )}
      </div>
    </SettingsPanel>
  )
}

// 다른 리전이 쓰는 코드는 목록에 있되 고를 수 없다
function CodeField({ region, used, actions }: { region: Region; used: readonly RegionCode[]; actions: PanelActions }) {
  function change(value: string): void {
    const code = REGION_CODES.find((candidate) => candidate === value)
    if (code !== undefined) actions.edit({ type: 'setRegionCode', region: region.id, code })
  }
  const options = REGION_CODES.map((code) => ({ value: code, label: regionOptionText(code), disabled: code !== region.code && used.includes(code) }))
  return <SelectField label={regionWords().region} value={region.code} options={options} onChange={change} />
}

function Contents({ count, cost }: { count: number; cost: ReactNode }) {
  const words = regionWords()
  return (
    <dl className="panel-now">
      <div>
        <dt>{words.elements}</dt>
        <dd>{words.elementCount(String(count))}</dd>
      </div>
      <div>
        <dt>{words.cost}</dt>
        <dd>{cost}</dd>
      </div>
    </dl>
  )
}
