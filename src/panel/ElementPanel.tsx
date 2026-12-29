import type { ReactNode } from 'react'
import { useDraft } from '../controls/useDraft'
import { kindWordOf } from '../display/k8sWords'
import { panelWords } from '../language/words/panel'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_PRODUCT } from '../learn/entryOf'
import type { InstanceType, SimElement } from '../sim/architecture'
import { isDeployment, isProductId } from '../sim/products'
import { hasProductField, linesOf, productOptions } from './elementLines'
import { PanelNote, SelectField } from './fields'
import { LearnGroup } from './LearnGroup'
import { accepted, type PanelActions } from './panelActions'
import { PanelLines, type RolloutParts } from './PanelLines'
import { productPriceText } from './priceText'
import { ElementHead, SettingsPanel } from './SettingsPanel'
import type { GroupFolds } from './useGroupFolds'

type ElementPanelProps = {
  element: SimElement
  badge: ReactNode // 상태 배지(LiveBadge). 도는 계산의 것이라 받는다
  now: ReactNode // "지금" 구역(LiveNow, Deployment 면 묶음 "클러스터"도)
  graph?: ReactNode // "그래프" 구역(LiveElementGraph). 발생원이면 없다
  routes?: ReactNode // Route 53 의 리전마다의 줄(LiveRouteRows)
  events?: ReactNode // 묶음 "Events"(LiveEventsGroup). Deployment 가 아니면 그리지 않는다
  rollout?: RolloutParts // Deployment 의 묶음 "배포"에서 도는 계산의 것(rolloutPartsOf)
  warnings?: readonly string[] // 막지 않는 문제의 문장(나가는 연결이 없는 Route 53). "설정" 구역의 맨 위에 한 줄씩
  instanceType: InstanceType // 클러스터의 인스턴스 종류. 요청량 아래의 한 줄이 쓴다
  duration: number // 시험 길이(초). 배포의 시작의 끝이다
  actions: PanelActions
  folds: GroupFolds
  onPickCluster(): void // 클러스터를 고른다(Deployment 의 "클러스터 설정")
  onLearn(id: EntryId): void // 알아보기 창을 그 항목으로 연다
  onDelete?(): void
}

// 요소를 골랐을 때의 카드(SPEC-003 "설정 패널: 요소", SPEC-014 "카드"): 종류 그림·이름(고칠 수 있음)·종류·배지·지우기, 지금 값, 요소 그래프, 제품과 그 값의 한 줄(SPEC-013)과 종류마다의 줄,
// 묶음 "알아보기"(제품의 항목이라 제품을 바꾸면 글도 바뀐다). 발생원은 제품 칸이 없고 위치만 고친다(SPEC-018).
// 부르는 쪽이 요소 id 를 key 로 준다: 다른 요소를 고르면 치던 글자·슬라이더의 끝이 새 요소의 것으로 처음부터 정해진다
export function ElementPanel({ element, badge, now, graph, routes, events, rollout, warnings = [], instanceType, duration, actions, folds, onPickCluster, onLearn, onDelete }: ElementPanelProps) {
  const { id } = element
  const kind = kindWordOf(element)
  const price = productPriceText(element.product)
  const lines = linesOf(element, instanceType, duration)
  const hasProduct = hasProductField(element.kind)
  // 이름은 비울 수 없다(명령이 받지 않으면 알림 없이 앞 이름으로). 같은 이름은 막지 않는다
  const name = useDraft(element.name, (text) => accepted(actions.edit({ type: 'rename', id, name: text }), () => null))

  function changeProduct(value: string): void {
    if (isProductId(value)) actions.edit({ type: 'changeProduct', id, product: value })
  }

  return (
    <SettingsPanel
      head={<ElementHead kind={element.kind} kindLabel={kind.word} kindHint={kind.hint} name={name} badge={badge} />}
      onDelete={onDelete}
      now={now}
      graph={graph}
      events={isDeployment(element) && events}
      learn={<LearnGroup entryId={ENTRY_OF_PRODUCT[element.product]} folds={folds} onLearn={onLearn} />}
    >
      {(hasProduct || lines.length > 0) && (
        <>
          {warnings.map((text) => (
            <PanelNote key={text}>{text}</PanelNote>
          ))}
          {hasProduct && <SelectField label={panelWords().product} value={element.product} options={productOptions(element.kind)} onChange={changeProduct} />}
          {price !== null && <PanelNote>{price}</PanelNote>}
          {/* 제품을 바꾸면 줄을 새로 연 것으로 본다(개수 슬라이더의 끝이 새 제품의 값에서 다시 4배) */}
          <PanelLines key={element.product} lines={lines} commandOf={(change) => ({ type: 'setSettings', id, change })} actions={actions} folds={folds} routes={routes} rollout={rollout} onLearn={onLearn} />
          {isDeployment(element) && <ClusterLink onPickCluster={onPickCluster} />}
        </>
      )}
    </SettingsPanel>
  )
}

// 노드 설정은 클러스터의 것이다(SPEC-010). 어디 있는지 한 줄로 알리고, 단추가 클러스터를 고른다
function ClusterLink({ onPickCluster }: { onPickCluster(): void }) {
  return (
    <>
      <PanelNote>{panelWords().nodesNote}</PanelNote>
      <button type="button" className="panel-button" onClick={onPickCluster}>
        {panelWords().clusterSettings}
      </button>
    </>
  )
}
