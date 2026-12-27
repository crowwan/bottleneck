import { useId, useState, type ReactNode } from 'react'
import { CostButton } from '../cost/CostButton'
import { ControlsBar } from '../controls/ControlsBar'
import type { TrafficSource } from '../controls/traffic'
import { TrafficPart, type TrafficActions } from '../controls/TrafficPart'
import { DocNameButton } from '../doc/DocNameButton'
import { ElementGraph } from '../graph/ElementGraph'
import { MiniGraph } from '../graph/MiniGraph'
import { OverviewGraph } from '../graph/OverviewGraph'
import { ElapsedOfTestView } from '../loop/Elapsed'
import { Card } from '../layout/Card'
import { Piece } from '../layout/Piece'
import { Sheet } from '../layout/Sheet'
import { Palette } from '../palette/Palette'
import { FieldGroup, SelectField } from '../panel/fields'
import { LearnGroup } from '../panel/LearnGroup'
import { ElementHead } from '../panel/SettingsPanel'
import type { GroupFolds } from '../panel/useGroupFolds'
import { VersionButton } from '../release/VersionButton'
import { SummaryPieceView } from '../summary/Summary'
import { BROKEN, BROKEN_NOW, ELEMENT, ELEMENT_LABEL, ELEMENT_NOW, FINE as FINE_GRAPH, FINE_NOW, OVERVIEW_LABEL } from './graphSamples'
import { Section } from './Section'

// 뜬 화면 틀(SPEC-014)의 견본. 조각 · 카드 · 판의 자리와 모양을 본다. 안의 내용은 자리만 보이는 것이고, 앱의 것은 뒤 이슈에서 붙인다
const noop = () => undefined
const HEIGHT = 720
const FINE = { responseTime: '68ms', errorRate: '0%', firstDown: null, outage: null }
const DOWN = { responseTime: '3.0초', errorRate: '11%', firstDown: 'DB', outage: null }
const SOURCES: readonly TrafficSource[] = [
  { id: 'user', name: '사용자', requestsPerSecond: 500, shape: 'spike', location: 'korea' },
  { id: 'batch', name: '정산 배치', requestsPerSecond: 200, shape: 'flat', location: 'korea' },
]

export function FloatingSections() {
  return (
    <>
      <Section title="뜬 화면 틀">
        <p className="catalog-caption">창 1280×720, 요소를 고른 때. 점선은 안쪽 영역(토큰으로 구한 네모)이다. "모양 · 길이"를 누르면 트래픽 판이, 작은 그래프를 누르면 그래프 판이 뜬다</p>
        <Screen width={1280} card={<CardSample />} />
        <p className="catalog-caption">그래프 판을 펼친 때: 카드는 판의 위까지만 자라고 몸만 스크롤한다</p>
        <Screen width={1280} graphOpen card={<CardSample open />} />
        <p className="catalog-caption">창 1024×720 · 760×720, 발생원이 둘일 때 트래픽 판을 펼친 것. 760 은 먼저 무너진 곳이 있고 시험이 끝나 멈춘 때</p>
        <Screen width={1024} trafficOpen />
        <Screen width={760} trafficOpen down />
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

type ScreenProps = { width: number; graphOpen?: boolean; trafficOpen?: boolean; down?: boolean; card?: ReactNode }

// 창 하나. DOM 의 차례가 Tab 의 차례다: 문서 → 요약 → 놓기 → 캔버스 → 카드 → 조작 → 그래프 판
function Screen({ width, graphOpen: initial = false, trafficOpen = false, down = false, card }: ScreenProps) {
  const [graphOpen, setGraphOpen] = useState(initial)
  const sheetId = useId()
  const [traffic, setTraffic] = useState(trafficOpen)
  const [sources, setSources] = useState<readonly TrafficSource[]>(trafficOpen ? SOURCES : SOURCES.slice(0, 1))
  const [speed, setSpeed] = useState(1)
  const [running, setRunning] = useState(!down)
  const [duration, setDuration] = useState(300)
  const change = (next: TrafficSource): void => setSources(sources.map((source) => (source.id === next.id ? next : source)))
  const actions: TrafficActions = {
    sliderEnd: ({ requestsPerSecond }) => Math.max(2000, requestsPerSecond),
    change: (source, requestsPerSecond) => change({ ...source, requestsPerSecond }),
    slide: (source, requestsPerSecond) => change({ ...source, requestsPerSecond }),
    settle: noop,
    changeShape: (source, shape) => change({ ...source, shape }),
  }
  const roomy = width >= 1024
  return (
    <div className="catalog-floating-scroll">
      <div className="floating-area catalog-floating" data-graph-open={graphOpen} style={{ width, height: HEIGHT }}>
        <Piece place="doc">
          <b>bottleneck</b>
          <VersionButton text="v0.4" name="새로운 기능, v0.4" onOpen={noop} />
          <div className="doc-name-menu">
            <DocNameButton name={roomy ? '자동 확장하는 API' : '결제와 주문과 알림을 모두 담은 긴 이름'} expanded={false} onToggle={noop} />
          </div>
        </Piece>
        <Piece place="summary">
          <SummaryPieceView values={down ? DOWN : FINE} brief={!roomy} />
          <CostButton hourly={0.73} monthly={536} expanded={false} onToggle={noop} />
        </Piece>
        <Piece place="palette">
          <Palette onPick={noop} canUndo canRedo={false} onUndo={noop} onRedo={noop} onShowLearn={noop} onShowShortcuts={noop} showDigits />
        </Piece>
        <div className="floating-floor catalog-floating-floor">
          <div className="catalog-floating-inner" />
        </div>
        {card}
        <Piece place="controls">
          <ControlsBar
            running={running}
            finished={down}
            onRunningChange={setRunning}
            onReset={noop}
            graph={<MiniGraph data={down ? BROKEN : FINE_GRAPH} open={graphOpen} onToggle={() => setGraphOpen(!graphOpen)} sheetId={sheetId} />}
            elapsed={<ElapsedOfTestView elapsed={down ? '5:00' : '1:45'} duration={duration} />}
            speed={speed}
            onSpeedChange={setSpeed}
          >
            <TrafficPart sources={sources} actions={actions} duration={duration} onDurationChange={setDuration} withSlider={roomy} open={traffic} onOpenChange={setTraffic} />
          </ControlsBar>
        </Piece>
        {graphOpen && (
          <Sheet place="graph" id={sheetId}>
            <OverviewGraph label={OVERVIEW_LABEL} data={down ? BROKEN : FINE_GRAPH} now={down ? BROKEN_NOW : FINE_NOW} />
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
function CardSample({ open = false }: { open?: boolean }) {
  const folds = useSampleFolds(open)
  return (
    <Card
      head={<ElementHead kind="compute" kindLabel="컴퓨트" name={fieldOf('API 서버')} readOnly />}
      now={<NowSample rows={[['들어오는 양', '초당 500'], ['사용률', '63%'], ['응답 시간', '68ms']]} />}
      graph={<ElementGraph label={ELEMENT_LABEL} data={ELEMENT} now={ELEMENT_NOW} behindTime={{ now: 76, previous: 180 }} />}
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
