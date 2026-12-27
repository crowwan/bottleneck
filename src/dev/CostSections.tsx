import { useState, type ReactNode } from 'react'
import { CostBreakdown, type CostGroup, type CostRow } from '../cost/CostBreakdown'
import { CostButton } from '../cost/CostButton'
import { clusterHow, clusterPriceText, functionHow, instanceHow, instancePriceText, loadBalancerHow, loadBalancerPriceText, nodePriceText, queueHow, requestPriceText, withHourlyPrice } from '../cost/costText'
import { DocNameButton } from '../doc/DocNameButton'
import { PanelNote, SelectField } from '../panel/fields'
import { Piece } from '../layout/Piece'
import { WIDE_MIN_WIDTH } from '../layout/wideScreen'
import '../layout/WideFrame.css'
import { SettingsPanel } from '../panel/SettingsPanel'
import { VersionButton } from '../release/VersionButton'
import { SummaryView } from '../summary/Summary'
import { Section } from './Section'

// 비용 보기(SPEC-013)의 부품 견본. 값은 스펙의 요금 표로 만든 견본이다(앱의 값은 계산에서 온다)
const ROWS: readonly CostRow[] = [
  { id: 'alb', name: 'ALB', product: null, hourly: 0.0657, how: loadBalancerHow(0.0225, 5.4, 10) },
  { id: 'cluster', name: 'EKS 클러스터', product: null, hourly: 0.5012, how: clusterHow(0.1, 'm7g.large', 4) },
  { id: 'worker', name: '썸네일 만들기', product: 'Lambda', hourly: 0.8064, how: functionHow(120, 0.5, 0.2) },
  { id: 'queue', name: '큐', product: 'SQS', hourly: 1.296, how: queueHow(300, 3) },
  { id: 'cache', name: '캐시', product: 'ElastiCache', hourly: 0.192, how: instanceHow('cache.m7g.large', 1) },
  { id: 'db', name: 'DB', product: 'RDS 크게', hourly: 0.4688, how: instanceHow('db.m7g.xlarge', 1) },
]
const MANY_ROWS: readonly CostRow[] = Array.from({ length: 30 }, (_, index) => ({
  id: `db-${index + 1}`,
  name: `DB ${index + 1}`,
  product: 'RDS 보통',
  hourly: 0.2344,
  how: instanceHow('db.m7g.large', 1),
}))
// 리전이 하나면 묶음은 하나이고 머리가 없다
const oneGroup = (rows: readonly CostRow[]): readonly CostGroup[] => [{ id: 'r0', name: null, hourly: totalOf(rows).hourly, rows }]
const REGION_GROUPS: readonly CostGroup[] = [
  { id: 'r0', name: '서울', rows: ROWS.slice(0, 3), hourly: 1.3733 },
  { id: 'r1', name: '버지니아', rows: ROWS.slice(3), hourly: 1.9568 },
]
const CHECKED_ON = '2026-12-23'

// 시간당 값에서 견본의 한 달 값을 만든다(730시간)
const amounts = (hourly: number) => ({ hourly, monthly: hourly * 730 })
const totalOf = (rows: readonly CostRow[]) => amounts(rows.reduce((sum, row) => sum + row.hourly, 0))

const BAR_WIDTHS = [1280, 760, 390] as const
const PRICES = [0, 0.5, 12.3, 123, 1234, 12345] as const

export function CostSections() {
  return (
    <>
      <Section title="비용 단추">
        <p className="catalog-caption">값의 표기: 0 · 10달러 아래 · 10 · 100 · 1,000 · 10,000달러부터. 누르면 펼침이 바뀐다. Tab 으로 포커스 링</p>
        <div className="catalog-floor catalog-controls">
          {PRICES.map((price) => (
            <ButtonSample key={price} hourly={price} />
          ))}
        </div>
      </Section>

      <Section title="비용 단추가 있는 위 줄">
        {BAR_WIDTHS.map((width) => (
          <BarSamples key={width} width={width} />
        ))}
        <p className="catalog-caption">폭 390 에서 펼친 모습: 단추 아래에 오른쪽 끝을 맞춘다</p>
        <div className="catalog-cost-open">
          <TopBar width={390} hourly={totalOf(ROWS).hourly} breakdown={<CostBreakdown groups={oneGroup(ROWS)} {...totalOf(ROWS)} checkedOn={CHECKED_ON} />} />
        </div>
      </Section>

      <Section title="비용 내역">
        <p className="catalog-caption">요소마다 한 줄(제품마다의 센 법) / 요소 30개: 줄 목록만 스크롤하고 합은 늘 보인다 / 값을 세는 요소가 없음 / 리전이 둘: 리전마다 묶고 머리에 그 합</p>
        <div className="catalog-floor catalog-edit">
          <CostBreakdown groups={oneGroup(ROWS)} {...totalOf(ROWS)} checkedOn={CHECKED_ON} />
          <div className="catalog-cost-low">
            <CostBreakdown groups={oneGroup(MANY_ROWS)} {...totalOf(MANY_ROWS)} checkedOn={CHECKED_ON} />
          </div>
          <CostBreakdown groups={[]} {...amounts(0)} checkedOn={CHECKED_ON} />
          <CostBreakdown groups={REGION_GROUPS} {...totalOf(ROWS)} checkedOn={CHECKED_ON} />
        </div>
      </Section>

      <Section title="패널의 값 한 줄">
        <p className="catalog-caption">제품 아래의 한 줄: 시간으로 내는 것 · 쓴 만큼 내는 것 · 둘 다인 것 · EKS. 마지막은 인스턴스 종류를 고르는 줄에 붙는 시간당 값과, 닫힌 칸에서 잘리는 값을 다시 말하는 한 줄</p>
        <div className="catalog-panels">
          <PanelSample title="DB" product="RDS 크게" text={instancePriceText('db.m7g.xlarge', 0.4688)} />
          <PanelSample title="썸네일 만들기" product="Lambda" text={requestPriceText(0.2, '실행 시간')} />
          <PanelSample title="큐" product="SQS" text={requestPriceText(0.4)} />
          <PanelSample title="ALB" product="ALB" text={loadBalancerPriceText(0.0225)} />
          <PanelSample title="API 서버" product="EKS" text={clusterPriceText(0.1)} />
          <InstanceSample />
        </div>
      </Section>
    </>
  )
}

function ButtonSample({ hourly }: { hourly: number }) {
  const [expanded, setExpanded] = useState(false)
  return <CostButton {...amounts(hourly)} expanded={expanded} onToggle={() => setExpanded(!expanded)} />
}

// 한 폭의 위 줄 셋: 보통 / 값과 이름이 긴 때 / 거기에 넓은 글꼴(기기의 글꼴이 달라 글자가 넓은 때)
function BarSamples({ width }: { width: number }) {
  return (
    <>
      <p className="catalog-caption">폭 {width}: 보통 / 값과 이름이 긴 때 / 넓은 글꼴</p>
      <div className="catalog-cost-bars">
        <TopBar width={width} hourly={0.5} />
        <TopBar width={width} hourly={12345} long />
        <div className="catalog-wide-font">
          <TopBar width={width} hourly={12345} long />
        </div>
      </div>
    </>
  )
}

type TopBarProps = { width: number; hourly: number; long?: boolean; breakdown?: ReactNode }

// 앱의 위쪽 그대로: 앱 이름, 버전 단추, 이름 단추, 요약, 비용 단추. 넓으면 문서 · 요약 조각(SPEC-014), 좁으면 위 줄
function TopBar({ width, hourly, long = false, breakdown }: TopBarProps) {
  const doc = (
    <>
      <h1>bottleneck</h1>
      <VersionButton text="v0.3" name="새로운 기능, v0.3" onOpen={() => undefined} />
      <div className="doc-name-menu">
        <DocNameButton name={long ? '결제와 주문과 알림을 모두 담은 긴 이름의 아키텍처' : '큐로 나눈 비동기 작업'} expanded={false} onToggle={() => undefined} />
      </div>
    </>
  )
  const summary = (
    <>
      <SummaryView responseTime={long ? '3.0초' : '68ms'} errorRate={long ? '0.1% 미만' : '0%'} firstDown={long ? '외부 AI API' : null} outage={null} />
      <div className="cost-menu">
        <CostButton {...amounts(hourly)} expanded={breakdown !== undefined} onToggle={() => undefined} />
        {breakdown}
      </div>
    </>
  )
  if (width < WIDE_MIN_WIDTH) {
    return (
      <header className="app-top catalog-top" style={{ width }}>
        {doc}
        {summary}
      </header>
    )
  }
  return (
    <div className="catalog-wide-top" style={{ width }}>
      <header className="wide-top">
        <Piece place="doc">{doc}</Piece>
        <Piece place="summary">{summary}</Piece>
      </header>
    </div>
  )
}

function PanelSample({ title, product, text }: { title: string; product: string; text: string }) {
  return (
    <SettingsPanel head={<h3 className="panel-title">{title}</h3>}>
      <SelectField label="제품" value={product} options={[{ value: product, label: product }]} onChange={() => undefined} />
      <PanelNote>{text}</PanelNote>
    </SettingsPanel>
  )
}

const INSTANCES = [
  { value: 'm7g.large', label: withHourlyPrice('m7g.large · 2 vCPU · 8 GiB', 0.1003), hourly: 0.1003 },
  { value: 'm7g.2xlarge', label: withHourlyPrice('m7g.2xlarge · 8 vCPU · 32 GiB', 0.4012), hourly: 0.4012 },
] as const

function InstanceSample() {
  const [instance, setInstance] = useState<string>(INSTANCES[0].value)
  const hourly = INSTANCES.find(({ value }) => value === instance)?.hourly ?? 0
  return (
    <SettingsPanel head={<h3 className="panel-title">EKS 클러스터</h3>}>
      <SelectField label="인스턴스 종류" value={instance} options={INSTANCES} onChange={setInstance} />
      <PanelNote>{nodePriceText(hourly)}</PanelNote>
    </SettingsPanel>
  )
}
