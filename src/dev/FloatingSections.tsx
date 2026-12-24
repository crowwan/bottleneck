import { useId, useState, type ReactNode } from 'react'
import { CostButton } from '../cost/CostButton'
import { Slider } from '../controls/Slider'
import { DocNameButton } from '../doc/DocNameButton'
import { Graph } from '../graph/Graph'
import { Card } from '../layout/Card'
import { Piece } from '../layout/Piece'
import { Sheet } from '../layout/Sheet'
import { Palette } from '../palette/Palette'
import { FieldGroup, SelectField } from '../panel/fields'
import { LearnGroup } from '../panel/LearnGroup'
import { ElementHead } from '../panel/SettingsPanel'
import type { GroupFolds } from '../panel/useGroupFolds'
import { VersionButton } from '../release/VersionButton'
import { GRAPH_LABEL, TRAFFIC_NOW, TRAFFIC_ONLY } from './graphSamples'
import { Section } from './Section'

// 뜬 화면 틀(SPEC-014)의 견본. 조각 · 카드 · 판의 자리와 모양을 본다. 안의 내용은 자리만 보이는 것이고, 앱의 것은 뒤 이슈에서 붙인다
const noop = () => undefined
const HEIGHT = 720

export function FloatingSections() {
  return (
    <>
      <Section title="뜬 화면 틀">
        <p className="catalog-caption">창 1280×720, 요소를 고른 때. 점선은 안쪽 영역(토큰으로 구한 네모)이다. "그래프"와 "모양 · 길이"를 누르면 판이 뜬다</p>
        <Screen width={1280} card={(aboveGraph) => <CardSample aboveGraph={aboveGraph} />} />
        <p className="catalog-caption">그래프 판을 펼친 때: 카드는 판의 위까지만 자라고 몸만 스크롤한다</p>
        <Screen width={1280} graphOpen card={(aboveGraph) => <CardSample aboveGraph={aboveGraph} open />} />
        <p className="catalog-caption">창 1024×720 · 760×720, 트래픽 판을 펼친 때</p>
        <Screen width={1024} trafficOpen />
        <Screen width={760} trafficOpen />
      </Section>

      <Section title="카드">
        <p className="catalog-caption">내용만큼의 높이 / 창이 낮아 몸만 스크롤 / 구역이 하나</p>
        <div className="catalog-floating-cards">
          <CardFrame>
            <CardSample />
          </CardFrame>
          <CardFrame low>
            <CardSample open />
          </CardFrame>
          <CardFrame>
            <Card head={<ElementHead kind="source" kindLabel="발생원" name={fieldOf('사용자')} readOnly />} now={<NowSample rows={[['보내는 양', '초당 500']]} />} />
          </CardFrame>
        </div>
      </Section>
    </>
  )
}

type ScreenProps = { width: number; graphOpen?: boolean; trafficOpen?: boolean; card?(aboveGraph: boolean): ReactNode }

// 창 하나. DOM 의 차례가 Tab 의 차례다: 문서 → 요약 → 놓기 → 캔버스 → 카드 → 조작 → 그래프 판
function Screen({ width, graphOpen = false, trafficOpen = false, card }: ScreenProps) {
  const [graph, setGraph] = useState(graphOpen)
  const [traffic, setTraffic] = useState(trafficOpen)
  const [rate, setRate] = useState(500)
  const id = useId()
  const ids = { graph: `${id}-graph`, traffic: `${id}-traffic` }
  const roomy = width >= 1024
  return (
    <div className="catalog-floating-scroll">
      <div className="floating-area catalog-floating" style={{ width, height: HEIGHT }}>
        <Piece place="doc">
          <b>bottleneck</b>
          <VersionButton text="v0.4" name="새로운 기능, v0.4" onOpen={noop} />
          <div className="doc-name-menu">
            <DocNameButton name={roomy ? '자동 확장하는 API' : '결제와 주문과 알림을 모두 담은 긴 이름'} expanded={false} onToggle={noop} />
          </div>
        </Piece>
        <Piece place="summary">
          <b>모두 버팀</b>
          {roomy && (
            <>
              <span className="summary-item">응답 시간 68ms</span>
              <span className="summary-item">오류율 0%</span>
            </>
          )}
          <CostButton hourly={0.73} monthly={536} short={!roomy} expanded={false} onToggle={noop} />
        </Piece>
        <Piece place="palette">
          <Palette onPick={noop} canUndo canRedo={false} onUndo={noop} onRedo={noop} onShowLearn={noop} onShowShortcuts={noop} showDigits />
        </Piece>
        <div className="floating-floor catalog-floating-floor">
          <div className="catalog-floating-inner" />
        </div>
        {card?.(graph)}
        <Piece place="controls">
          <button type="button" className="control-button catalog-floating-main">
            멈춤
          </button>
          <button type="button" className="catalog-floating-text">
            처음부터
          </button>
          <button type="button" className="control-button catalog-floating-graph" aria-expanded={graph} aria-controls={graph ? ids.graph : undefined} onClick={() => setGraph(!graph)}>
            그래프
          </button>
          <span>
            <b>1:45</b> / 5:00
          </span>
          <span className="summary-item">1배 4배 16배</span>
          {roomy && <Slider className="traffic-slider" label="사용자 트래픽" valueText={`초당 ${rate}`} value={rate} max={2000} onChange={setRate} />}
          <span className="summary-item">초당 {rate}</span>
          <button type="button" className="control-button" aria-expanded={traffic} aria-controls={traffic ? ids.traffic : undefined} onClick={() => setTraffic(!traffic)}>
            모양 · 길이
          </button>
          {traffic && (
            <Sheet place="traffic" id={ids.traffic}>
              <SelectField label="사용자 모양" value="spike" options={[{ value: 'spike', label: '갑자기' }]} onChange={noop} />
              <SelectField label="시험 길이" value="300" options={[{ value: '300', label: '5분' }]} onChange={noop} />
            </Sheet>
          )}
        </Piece>
        {graph && (
          <Sheet place="graph" id={ids.graph}>
            <Graph label={GRAPH_LABEL} data={TRAFFIC_ONLY} now={TRAFFIC_NOW} />
          </Sheet>
        )}
      </div>
    </div>
  )
}

function CardFrame({ low = false, children }: { low?: boolean; children: ReactNode }) {
  return (
    <div className="floating-area catalog-floating-card" data-low={low}>
      {children}
    </div>
  )
}

const fieldOf = (text: string) => ({ text, onTextChange: noop, onCommit: noop, onLeave: noop, alert: null })

// 컴퓨트를 고른 카드. open 이면 접는 묶음을 펼쳐 넘치게 한다
function CardSample({ aboveGraph, open = false }: { aboveGraph?: boolean; open?: boolean }) {
  const folds = useSampleFolds(open)
  return (
    <Card
      aboveGraph={aboveGraph}
      head={<ElementHead kind="compute" kindLabel="컴퓨트" name={fieldOf('API 서버')} readOnly />}
      now={<NowSample rows={[['들어오는 양', '초당 500'], ['사용률', '63%'], ['응답 시간', '68ms']]} />}
      graph={<div className="catalog-floating-graph-room">요소 그래프의 자리</div>}
      settings={
        <>
          <SelectField label="제품" value="eks" options={[{ value: 'eks', label: 'EKS' }]} onChange={noop} />
          <FieldGroup title="처리" fold={{ summary: '하나당 10건 · 50ms', open: folds.isOpen('처리'), onToggle: () => folds.toggle('처리') }}>
            <SelectField label="하나당 동시 처리 수" value="10" options={[{ value: '10', label: '10건' }]} onChange={noop} />
          </FieldGroup>
        </>
      }
      learn={<LearnGroup entryId="eks" folds={folds} onLearn={noop} />}
    />
  )
}

function NowSample({ rows }: { rows: ReadonlyArray<readonly [string, string]> }) {
  return (
    <dl className="panel-now">
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function useSampleFolds(open: boolean): GroupFolds {
  const [toggled, setToggled] = useState<readonly string[]>([])
  return {
    isOpen: (title) => toggled.includes(title) !== open,
    toggle: (title) => setToggled(toggled.includes(title) ? toggled.filter((other) => other !== title) : [...toggled, title]),
  }
}
