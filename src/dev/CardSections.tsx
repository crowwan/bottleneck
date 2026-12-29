import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createBlockStore } from '../canvas/blockStore'
import { onlyElementId, type Selection } from '../canvas/selection'
import { clusterCountsText } from '../cluster/clusterText'
import { pickedClusterOf } from '../cluster/clusterView'
import type { FieldText } from '../controls/useDraft'
import { createEditor } from '../edit/editor'
import { createEditorStore } from '../edit/editorStore'
import { createGraphHistory } from '../graph/history'
import type { FrameSource } from '../loop/simLoop'
import { useSimLoop } from '../loop/useSimLoop'
import { NumberField, SliderField } from '../panel/fields'
import { LiveClusterGroup } from '../panel/LiveClusterGroup'
import { LiveClusterLists } from '../panel/LiveClusterLists'
import { LiveNodePanel } from '../panel/LiveNodePanel'
import { LiveBadge, LiveNow } from '../panel/LiveNow'
import { LiveRouteRows } from '../panel/LiveRouteRows'
import { createPanelActions } from '../panel/panelActions'
import { rolloutPartsOf } from '../panel/rolloutParts'
import { SelectedPanel } from '../panel/SelectedPanel'
import { ConnectionHead, ElementHead, SettingsPanel } from '../panel/SettingsPanel'
import { useGroupFolds } from '../panel/useGroupFolds'
import { FIRST_REGION_ID, type Architecture } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { createTipStore } from '../tip/tipStore'
import { Section } from './Section'

// 고른 것마다의 카드(SPEC-014 "카드"). 앱의 부품을 멈춘 계산과 편집 상태에 이어, 칸을 고치면 그 견본만 바뀐다
const EXAMPLE = exampleById('asyncQueue').architecture
const STILL: FrameSource = { request: () => 0, cancel: () => undefined }
const noop = () => undefined

const element = (id: string): Selection => ({ type: 'elements', ids: [id] })
function connection(from: string, to: string): Selection {
  return { type: 'connection', id: EXAMPLE.connections.find((candidate) => candidate.from === from && candidate.to === to)?.id ?? '' }
}

const PICKED: readonly Selection[] = [
  ...EXAMPLE.elements.map(({ id }) => element(id)),
  { type: 'cluster', region: FIRST_REGION_ID },
  connection('alb', 'api'),
  connection('api', 'queue'),
  connection('queue', 'worker'),
]

export function CardSections() {
  return (
    <Section title="설정 패널">
      <p className="catalog-caption">
        고른 것마다의 카드: 요소 여덟(Route 53 을 뺀 종류 일곱, 컴퓨트는 Deployment 와 Lambda. Route 53 은 제 묶음에) · 클러스터 · 연결 셋(호출, 넣기, 꺼내기). 머리 → 지금 → 설정 → 알아보기 차례이고, 묶음을 누르면 펼쳐진다. 그 뒤의 둘은 클러스터 안(SPEC-017)에서 클러스터를 고른 카드와 노드의 카드, 끝의 둘은 이름 읽기 전용, 받지 않는 값의 알림
      </p>
      <div className="catalog-floor catalog-edit">
        {PICKED.map((selection) => (
          <CardFrame key={JSON.stringify(selection)}>
            <PickedCard selection={selection} />
          </CardFrame>
        ))}
        <CardFrame>
          <PickedCard selection={{ type: 'cluster', region: FIRST_REGION_ID }} inside />
        </CardFrame>
        <CardFrame>
          <NodeCard />
        </CardFrame>
        <CardFrame>
          <SettingsPanel head={<ElementHead kind="compute" kindLabel="Deployment" name={fixedText('API 서버')} readOnly />} />
        </CardFrame>
        <CardFrame>
          <SettingsPanel head={<ConnectionHead from="ALB" to="API 서버" modeLabel="호출" />} onDelete={noop}>
            <SliderField label="비율" unit="%" {...fixedText('33')} slider={{ value: 33, max: 100, valueText: '33%', onChange: noop }} />
            <NumberField label="재시도" unit="번" {...fixedText('7')} alert="0~5 사이의 정수만 받습니다" />
          </SettingsPanel>
        </CardFrame>
      </div>
    </Section>
  )
}

function NodeCard() {
  const loop = useSimLoop(EXAMPLE, { frames: STILL, running: false })
  return <LiveNodePanel loop={loop} region={FIRST_REGION_ID} number={1} folds={useGroupFolds(null)} onPickCluster={noop} onLearn={noop} />
}

export function PickedCard({ selection, inside = false, architecture = EXAMPLE }: { selection: Selection; inside?: boolean; architecture?: Architecture }) {
  const loop = useSimLoop(architecture, { frames: STILL, running: false })
  const [history] = useState(() => createGraphHistory(loop))
  const [store] = useState(() => createEditorStore(createEditor(architecture), noop))
  const [blocks] = useState(() => createBlockStore(loop))
  const [tips] = useState(() => createTipStore(loop, blocks))
  const { present } = useSyncExternalStore(store.subscribe, store.get)
  const actions = useMemo(() => createPanelActions(store), [store])
  const folds = useGroupFolds(null)
  const id = onlyElementId(selection)
  const deployment = pickedClusterOf(present.elements.find((candidate) => candidate.id === id) ?? null)
  return (
    <SelectedPanel
      architecture={present}
      selection={selection}
      actions={actions}
      folds={folds}
      badge={id !== null && <LiveBadge blocks={blocks} elementId={id} />}
      now={
        <>
          {id !== null && <LiveNow tips={tips} elementId={id} />}
          {inside && <LiveClusterLists loop={loop} region={FIRST_REGION_ID} folds={folds} onPick={noop} />}
          {!inside && (selection.type === 'cluster' || deployment !== null) && <LiveClusterGroup loop={loop} region={FIRST_REGION_ID} picked={deployment} folds={folds} />}
        </>
      }
      routes={id !== null && <LiveRouteRows loop={loop} architecture={present} dnsId={id} actions={actions} />}
      rollout={deployment === null ? undefined : rolloutPartsOf(loop, history, deployment.id)}
      clusterCounts={clusterCountsText(1, 16)}
      regionCost="시간당 $0.30"
      onPickCluster={noop}
      onLearn={noop}
      onDelete={noop}
    />
  )
}

// 카드를 앱의 높이처럼 잘라 보이는 틀. 내용이 길면 카드의 몸만 세로로 스크롤한다
export function CardFrame({ children }: { children: ReactNode }) {
  return <div className="catalog-panel-frame">{children}</div>
}

function fixedText(text: string): FieldText {
  return { text, onTextChange: noop, onCommit: noop }
}
