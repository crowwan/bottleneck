import { Fragment, useState, type ReactNode } from 'react'
import { CanvasEmpty } from '../canvas/CanvasEmpty'
import { ConnectingLine, ConnectionArrow, ConnectionLine } from '../canvas/ConnectionEdge'
import { ServiceLabel } from '../canvas/ServiceLabel'
import { DotSample } from '../dots/ConnectionDots'
import { TimeControls } from '../controls/TimeControls'
import { TrafficControl } from '../controls/TrafficControl'
import { blocksOf } from '../display/blocks'
import { K8S_WORDS } from '../display/k8sWords'
import { tipOf, withBlockState, type Tip } from '../display/tips'
import { ElementBlock, type ElementBlockProps } from '../element/ElementBlock'
import { ConnectPoints } from '../element/ConnectPoints'
import { ConnectReason } from '../element/ConnectReason'
import { ConnectionTip } from '../element/ConnectionTip'
import { ElementTip } from '../element/ElementTip'
import { PlusButton } from '../element/PlusButton'
import { KindIcon } from '../element/KindIcon'
import { KIND_LABELS } from '../element/kinds'
import { clusterCountsText } from '../cluster/clusterText'
import { ArchitectureThumb } from '../doc/ArchitectureThumb'
import { DocMenu, ExampleRow, FileRow, KeptRow, MenuGroup } from '../doc/DocMenu'
import type { SaveState } from '../workspace/workspaceStore'
import { DocNameButton } from '../doc/DocNameButton'
import { NoticeLine } from '../notice/NoticeLine'
import { DragGhost } from '../palette/DragGhost'
import { KindPicker } from '../palette/KindPicker'
import { Palette } from '../palette/Palette'
import type { FieldText } from '../controls/useDraft'
import { FieldGroup, NumberField, PanelNote, SelectField, ShareNote, SliderField, SwitchField } from '../panel/fields'
import { ClusterPanel } from '../panel/ClusterPanel'
import { ClusterLink } from '../panel/ElementPanel'
import type { PanelActions } from '../panel/panelActions'
import { LearnGroup } from '../panel/LearnGroup'
import { MethodLearnButton } from '../panel/LearnOpener'
import { useGroupFolds } from '../panel/useGroupFolds'
import { ConnectionHead, ElementHead, SettingsPanel } from '../panel/SettingsPanel'
import type { Architecture, Kind, LoadShape } from '../sim/architecture'
import { createConnection, DEFAULT_DURATION, KINDS } from '../sim/architecture'
import { BLANK_ARCHITECTURE, EXAMPLES, exampleById } from '../sim/examples'
import { createElement, PRODUCTS, type ProductId, DEFAULT_CLUSTER } from '../sim/products'
import { readResult, type SimState } from '../sim/step'
import { compute, connect, HUNDRED, LARGE, loadBalancer, ONE_SECOND, queue, ROOMY_CLUSTER, run, source } from '../sim/testing'
import { StatusBadge } from '../element/StatusBadge'
import { SummaryView } from '../summary/Summary'
import { baselineAt } from '../test/architectures'
// 이름 단추 견본을 앱의 위 줄(.app-top) 안에 그대로 놓는다
import '../App.css'
import { ClusterSections } from './ClusterSections'
import { CostSections } from './CostSections'
import { FloatingSections } from './FloatingSections'
import { FrameSections } from './FrameSections'
import { LearnPanelSections } from './LearnPanelSections'
import { LearnSections } from './LearnSections'
import { LoadSections } from './LoadSections'
import { QuickSections } from './QuickSections'
import { ReleaseSections } from './ReleaseSections'
import { ScaleSections } from './ScaleSections'
import { Section } from './Section'
import { SizingSections } from './SizingSections'
import './Catalog.css'

// 색 토큰과 역할(docs/design.md "토큰 역할 > 색")
const COLORS: ReadonlyArray<readonly [string, string]> = [
  ['--color-canvas', '요소를 놓는 바닥'],
  ['--color-grid', '바닥의 점 격자'],
  ['--color-block', '블록, 올리면 뜨는 정보의 면'],
  ['--color-line', '평소 테두리, 구분선'],
  ['--color-ink', '그림, 숫자, 이름, 평소 게이지'],
  ['--color-ink-sub', '이름표, 보조 숫자, 설명'],
  ['--color-edge', '연결 선과 화살촉'],
  ['--color-track', '게이지 빈 자리, 빈 칸'],
  ['--color-warn', '아슬아슬 테두리·게이지'],
  ['--color-warn-fill', '주황 배지의 면'],
  ['--color-warn-ink', '주황 배지의 글자'],
  ['--color-down', '무너짐 테두리·게이지·그림, 원인 배지 면'],
  ['--color-down-soft', '따라 무너짐의 게이지'],
  ['--color-down-ink', '흰 면 위 빨간 글자'],
  ['--color-on-down', '빨간 면 위 글자'],
  ['--color-behind', '못 따라간 동안의 면'],
  ['--color-ring', '포커스 링'],
  ['--color-notice', '알림 한 줄의 바탕(먹)'],
  ['--color-on-notice', '알림 한 줄의 글자(흰색)'],
  ['--color-scrim', '뜬 창의 뒤 가림'],
]

// 글자 토큰: [크기 토큰, 두께 토큰, 쓰는 곳, 견본]
const TEXTS: ReadonlyArray<readonly [string, string, string, string]> = [
  ['--text-canvas-num', '--weight-bold', '블록 안 큰 숫자', '140% 초당 1,500'],
  ['--text-canvas-sub', '--weight-regular', '보조 숫자, 이름표, 배지', '쌓임 312 · API 서버'],
  ['--text-sm', '--weight-regular', '올리면 뜨는 정보, 조작 줄', '들어오는 양 초당 1,333'],
  ['--text-base', '--weight-bold', '본문, 올리면 뜨는 정보의 이름', 'API 서버'],
]

// 연결 선 견본: 방식과 이름. 넣기와 꺼내기는 같은 점선이라 하나로 보인다
const CONNECTION_SAMPLES = [
  ['call', '호출'],
  ['enqueue', '넣기·꺼내기'],
] as const

// 흐르는 점 견본: 방식(채운 점·빈 고리)과 가는 요소가 무너졌는지(빨갛고 큼). 점은 선 위 세 자리에 멈춰 둔다
const DOT_SAMPLES = [
  ['call', 'fill', false, '호출'],
  ['enqueue', 'ring', false, '넣기·꺼내기'],
  ['call', 'fill', true, '무너진 요소로 가는 호출'],
  ['enqueue', 'ring', true, '무너진 요소로 가는 넣기·꺼내기'],
] as const
const DOT_SAMPLE_POINTS = [
  [20, 6],
  [50, 6],
  [80, 6],
] as const

const STATES = ['ok', 'warn', 'down', 'follow'] as const
const STATE_CAPTIONS = { ok: '괜찮음', warn: '아슬아슬', down: '무너짐(원인)', follow: '따라 무너짐' } as const
// 상태마다 블록에 넣는 값. 무너짐은 사용률이 100% 를 넘어도 게이지가 꽉 찬 데서 멈추는 모습
const STATE_USAGE = { ok: 0.42, warn: 0.82, down: 1.4, follow: 1.1 } as const
const STATE_BADGE = { ok: undefined, warn: undefined, down: '먼저 무너짐', follow: undefined } as const

// 아키텍처를 seconds 초 돌린 뒤의 블록 값(계산 결과 → 블록, src/display/blocks.ts)
function blocksAfter(architecture: Architecture, seconds: number, from?: SimState): ElementBlockProps[] {
  return [...blocksOf(architecture, readResult(run(architecture, seconds * ONE_SECOND, from))).values()]
}

// 기준 예시를 초당 요청 수마다 돌린 모습. 배지 글자 대부분이 여기서 나온다
const BASELINE_ROWS: ReadonlyArray<readonly [string, ElementBlockProps[]]> = [
  ['초당 500 · 10초: 모두 괜찮음', blocksAfter(baselineAt(500), 10)],
  ['초당 1,000 · 60초: DB 아슬아슬, 큐 쌓이는 중, 작업 처리 밀림', blocksAfter(baselineAt(1000), 60)],
  ['초당 1,500 · 60초: DB 먼저 무너짐, API 서버 따라 무너짐', blocksAfter(baselineAt(1500), 60)],
  ['초당 1,000 · 200초: 작업 처리 먼저 무너짐, 큐 따라 무너짐', blocksAfter(baselineAt(1000), 200)],
]

// 아키텍처를 seconds 초 돌린 뒤 요소마다 올리면 뜨는 정보의 내용(src/display/tips.ts)
function tipsAfter(architecture: Architecture, seconds: number): Tip[] {
  const result = readResult(run(architecture, seconds * ONE_SECOND))
  const blocks = blocksOf(architecture, result)
  return architecture.elements.flatMap((element) => {
    const text = tipOf(architecture, result, element.id)
    const block = blocks.get(element.id)
    return text && block ? [withBlockState(text, block)] : []
  })
}

// 올리면 뜨는 정보: 종류 일곱 개(작업 처리는 컴퓨트 둘째). 무너진 것·따라 무너진 것(원인 줄)·쌓이는 큐가 나오는 초당 1,500 과,
// 큐가 따라 무너진(원인 작업 처리) 초당 1,000 · 200초
const TIP_ROWS: ReadonlyArray<readonly [string, Tip[]]> = [
  ['기준 예시 초당 1,500 · 60초', tipsAfter(baselineAt(1500), 60)],
  ['기준 예시 초당 1,000 · 200초: 큐가 작업 처리를 따라 무너짐', tipsAfter(baselineAt(1000), 200).filter((tip) => tip.name === '큐')],
  ['늘리는 중인 EKS: 파드 줄과 노드 줄(가장 긴 글자)', tipsAfter(growingApi(), 12).filter((tip) => tip.name === 'API 서버')],
]

// 1초마다 파드를 하나씩 만드는 EKS. 12초 뒤에는 빈자리 둘을 채운 파드가 뜨는 중이고 나머지는 노드를 기다린다
function growingApi(): Architecture {
  const autoscale = { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 2, max: 30, targetUtilization: 0.7, interval: 1, step: 'one' as const, startupTime: 30 }
  return {
    duration: 300,
    cluster: DEFAULT_CLUSTER,
    elements: [source('사용자', 5000), compute('API 서버', { count: 14, autoscale })],
    connections: [connect('사용자', 'API 서버')],
  }
}

// 기준 예시에 없는 경계를 작은 아키텍처로 만든 것
function boundaryBlocks(): ElementBlockProps[] {
  const pick = (blocks: ElementBlockProps[], name: string) => blocks.filter((block) => block.name === name)
  // 칸의 끝(24)과 그 다음(25 → 막대)
  const cells = blocksAfter(
    {
      duration: 300,
      cluster: ROOMY_CLUSTER,
      elements: [source('사용자', 1500), compute('파드 24', { ...HUNDRED, count: 24 }), compute('파드 25', { ...HUNDRED, count: 25 })],
      connections: [connect('사용자', '파드 24', { share: 0.5 }), connect('사용자', '파드 25', { share: 0.5 })],
    },
    5,
  )
  // 처리 한도가 없는 컴퓨트(자기 일 0, 나가는 호출 없음) → "—"
  const unlimited = blocksAfter(
    { duration: 300, cluster: ROOMY_CLUSTER, elements: [source('사용자', 100), compute('한도 없음', { count: 4, workTime: 0 })], connections: [connect('사용자', '한도 없음')] },
    1,
  )
  // 꺼내 가는 요소가 없는 큐 → 대기 시간 끝없음
  const stuck = blocksAfter(
    {
      duration: 300,
      cluster: ROOMY_CLUSTER,
      elements: [source('사용자', 100), compute('넣는 곳', LARGE), queue('빠지지 않는 큐')],
      connections: [connect('사용자', '넣는 곳'), connect('넣는 곳', '빠지지 않는 큐')],
    },
    3,
  )
  // 1,000 으로 쌓은 뒤 500 으로 내려 빠지는 중 → "밀려 있음"
  const draining = blocksAfter(baselineAt(500), 1, run(baselineAt(1000), 60 * ONE_SECOND))
  // 원인 둘이 같은 걸음에 무너짐 → 뒤의 것은 "먼저 무너짐", 앞의 것은 "무너짐"
  const twoCauses = blocksAfter(
    {
      duration: 300,
      cluster: DEFAULT_CLUSTER,
      elements: [source('가', 100), source('나', 100), loadBalancer('앞 로드 밸런서', 10), loadBalancer('뒤 로드 밸런서', 10)],
      connections: [connect('가', '앞 로드 밸런서'), connect('나', '뒤 로드 밸런서')],
    },
    1,
  )
  return [
    ...pick(cells, '파드 24'),
    ...pick(cells, '파드 25'),
    ...pick(unlimited, '한도 없음'),
    ...pick(stuck, '빠지지 않는 큐'),
    ...pick(draining, '큐'),
    ...pick(twoCauses, '앞 로드 밸런서'),
  ]
}

// 블록 폭(116px)에 들어가야 하는 가장 긴 글자 짝(src/display/format.ts 의 규칙에서 나올 수 있는 가장 긴 것)
const LONGEST: readonly ElementBlockProps[] = [
  { kind: 'compute', name: '긴 숫자: 컴퓨트', state: 'down', badge: '먼저 무너짐', usage: 9.99, cells: 24, primary: '999%', secondary: '쌓임 9,999' },
  { kind: 'compute', name: '긴 숫자: 응답', state: 'warn', usage: 1, primary: '100%', secondary: '999ms' },
  { kind: 'db', name: '긴 숫자: DB', state: 'follow', badge: '따라 무너짐', usage: 120, primary: '1.2만배', secondary: '쌓임 1.2만' },
  { kind: 'queue', name: '긴 숫자: 큐', state: 'warn', badge: '쌓이는 중', usage: 0.6, primary: '쌓임 9,999', secondary: '9.9분' },
  { kind: 'queue', name: '긴 숫자: 막힌 큐', state: 'down', badge: '먼저 무너짐', usage: 1, primary: '쌓임 9,999', secondary: '막힘' },
  { kind: 'loadBalancer', name: '긴 숫자: 로드 밸런서', state: 'down', badge: '무너짐', usage: 9.99, primary: '999%', secondary: '초당 9,999' },
  { kind: 'externalApi', name: '긴 숫자: 외부 API', state: 'down', badge: '무너짐', usage: 9.99, primary: '999%', secondary: '분당 1.2만' },
  { kind: 'source', name: '긴 숫자: 발생원', primary: '초당 9,999' },
]

// 디자인 카탈로그(/dev/catalog). 개발 모드에서만 열리고 프로덕션 빌드에는 들어가지 않는다(src/main.tsx)
export function Catalog() {
  return (
    <main className="catalog">
      <h1>디자인 카탈로그</h1>
      <p className="catalog-note">
        값은 <code>src/styles/tokens.css</code>, 역할은 <code>docs/design.md</code>. 블록은 Tab 으로 옮기면 포커스 링이 보인다.
      </p>

      <Section title="색">
        <ul className="catalog-swatches">
          {COLORS.map(([name, role]) => (
            <li key={name}>
              <span className="catalog-swatch" style={{ background: `var(${name})` }} />
              <code>{name}</code>
              <span className="catalog-caption">{role}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="글자">
        <ul className="catalog-texts">
          {TEXTS.map(([size, weight, role, sample]) => (
            <li key={size}>
              <span style={{ fontSize: `var(${size})`, fontWeight: `var(${weight})` }}>{sample}</span>
              <code>
                {size} · {weight}
              </code>
              <span className="catalog-caption">{role}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="종류 그림">
        <ul className="catalog-kinds">
          {KINDS.map((kind) => (
            <li key={kind}>
              <span className="catalog-kind-icon">
                <KindIcon kind={kind} />
              </span>
              <span>{KIND_LABELS[kind]}</span>
              <code>{kind}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="요소 블록">
        <p className="catalog-caption">막대(로드 밸런서)</p>
        <div className="catalog-floor">
          {STATES.map((state) => (
            <figure key={state}>
              <ElementBlock
                kind="loadBalancer"
                name="로드 밸런서"
                state={state}
                usage={STATE_USAGE[state]}
                badge={STATE_BADGE[state]}
                primary={`${Math.round(STATE_USAGE[state] * 100)}%`}
                secondary="초당 1,333"
              />
              <figcaption>{STATE_CAPTIONS[state]}</figcaption>
            </figure>
          ))}
        </div>
        <p className="catalog-caption">칸(API 서버, 파드 16)</p>
        <div className="catalog-floor">
          {STATES.map((state) => (
            <figure key={state}>
              <ElementBlock
                kind="compute"
                name="API 서버"
                state={state}
                usage={STATE_USAGE[state]}
                cells={16}
                badge={STATE_BADGE[state]}
                primary={`${Math.round(STATE_USAGE[state] * 100)}%`}
                secondary="쌓임 312"
              />
              <figcaption>{STATE_CAPTIONS[state]}</figcaption>
            </figure>
          ))}
        </div>
        <p className="catalog-caption">발생원(게이지 없이 숫자 하나, 늘 괜찮음)</p>
        <div className="catalog-floor">
          <figure>
            <ElementBlock kind="source" name="사용자" primary="초당 500" />
            <figcaption>괜찮음</figcaption>
          </figure>
        </div>
      </Section>

      <Section title="계산 결과로 채운 블록">
        <p className="catalog-note">
          계산(<code>src/sim</code>)을 실제로 돌린 결과를 <code>src/display/blocks.ts</code> 가 블록 값으로 바꾼 것. 숫자 표기는{' '}
          <code>src/display/format.ts</code>.
        </p>
        {BASELINE_ROWS.map(([caption, blocks]) => (
          <BlockRow key={caption} caption={`기준 예시 ${caption}`} blocks={blocks} />
        ))}
        <BlockRow caption="경계: 칸 24 · 칸 25(막대) · 처리 한도 없음(—) · 꺼내 가는 곳 없는 큐 · 빠지는 중인 큐(밀려 있음) · 다른 원인(무너짐)" blocks={boundaryBlocks()} />
        <BlockRow caption="가장 긴 글자(블록 폭 안에 들어가야 한다)" blocks={LONGEST} />
      </Section>

      <Section title="상태 배지">
        <div className="catalog-floor catalog-badges">
          <StatusBadge state="ok" label="쉬는 중" />
          <StatusBadge state="warn" label="아슬아슬" />
          <StatusBadge state="warn" label="밀림" />
          <StatusBadge state="warn" label="쌓이는 중" />
          <StatusBadge state="warn" label="밀려 있음" />
          <StatusBadge state="down" label="먼저 무너짐" />
          <StatusBadge state="down" label="무너짐" />
          <StatusBadge state="down" label="늘리는 중" />
          <StatusBadge state="follow" label="따라 무너짐" />
        </div>
      </Section>

      <Section title="올리면 뜨는 정보">
        <p className="catalog-note">
          계산 결과를 <code>src/display/tips.ts</code> 가 내용으로 바꾼 것(종류마다 "값 목록" 표의 줄). 앱에서는 요소에 포인터를 올리거나
          누르거나 포커스를 주면 뜬다.
        </p>
        {TIP_ROWS.map(([caption, tips]) => (
          <Fragment key={caption}>
            <p className="catalog-caption">{caption}</p>
            <div className="catalog-floor catalog-tips">
              {tips.map((tip) => (
                <ElementTip key={tip.name} {...tip} />
              ))}
            </div>
          </Fragment>
        ))}
      </Section>

      <Section title="위 줄과 조작 줄">
        <p className="catalog-caption">위 줄의 요약: 먼저 무너진 곳 없음 / 있음(빨간 글자)</p>
        <div className="catalog-floor catalog-controls">
          <SummaryView responseTime="68ms" errorRate="0%" firstDown={null} />
        </div>
        <div className="catalog-floor catalog-controls">
          <SummaryView responseTime="3.0초" errorRate="11%" firstDown="DB" />
        </div>
        <p className="catalog-caption">아래 조작 줄: 트래픽(슬라이더 + 숫자 칸 + 모양), 시험 길이, 멈춤/이어 가기, 처음부터, 빠르기. 셋째는 부하 테스트가 끝나 멈춘 것. 눌러 볼 수 있다</p>
        <ControlsSample />
        <ControlsSample name="멈춘 견본" paused />
        <ControlsSample name="끝난 견본" paused finished />
      </Section>

      <Section title="연결 선">
        <ConnectionArrow />
        <div className="catalog-floor catalog-edges">
          {CONNECTION_SAMPLES.map(([mode, caption]) => (
            <figure key={mode}>
              {/* 견본 그림의 좌표(가로 120). 화면 크기는 CSS 가 정한다 */}
              <svg className="catalog-edge" viewBox="0 0 120 12" aria-hidden="true">
                <ConnectionLine path="M4 6H112" mode={mode} />
              </svg>
              <figcaption>{caption}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="Service 이름표">
        <p className="catalog-caption">Deployment 로 들어오는 호출의 끝 곁에 붙는다(SPEC-010). Running 인 파드 수 / 파드 수. 오른쪽은 그 연결에 올리면 뜨는 정보</p>
        <div className="catalog-floor catalog-tips">
          <figure className="catalog-service">
            <svg className="catalog-edge" viewBox="0 0 120 12" aria-hidden="true">
              <ConnectionLine path="M4 6H112" mode="call" />
            </svg>
            {/* 견본 그림에서 선의 끝 자리 */}
            <ServiceLabel label="Service 5/8" place={{ side: 'left', x: 'before', y: 'above', row: 0, crowded: false }} x={112} y={6} />
          </figure>
          <ConnectionTip from="ALB" to="API 서버" mode="호출" line="Service — 파드 8개 가운데 Running 5개가 받는다" />
        </div>
      </Section>

      <Section title="흐르는 점">
        <p className="catalog-caption">연결 선 위를 같은 빠르기로 지나고, 흐르는 양은 점의 수로 보인다. 동작 줄이기에서는 그리지 않는다</p>
        <div className="catalog-floor catalog-edges">
          {DOT_SAMPLES.map(([mode, shape, hot, caption]) => (
            <figure key={caption}>
              <svg className="catalog-edge" viewBox="0 0 120 12" aria-hidden="true">
                <ConnectionLine path="M4 6H112" mode={mode} />
                <DotSample shape={shape} hot={hot} points={DOT_SAMPLE_POINTS} />
              </svg>
              <figcaption>{caption}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <EditSections />
      <SaveSections />
      <LoadSections />
      <ClusterSections />
      <ReleaseSections />
      <ScaleSections />
      <LearnPanelSections />
      <QuickSections />
      <FrameSections />
      <LearnSections />
      <SizingSections />
      <CostSections />
      <FloatingSections />
    </main>
  )
}

// 블록 한 줄. 배지(위)와 이름표(아래)가 블록 밖으로 나오므로 줄 사이를 띄운다
function BlockRow({ caption, blocks }: { caption: string; blocks: readonly ElementBlockProps[] }) {
  return (
    <>
      <p className="catalog-caption">{caption}</p>
      <div className="catalog-floor catalog-blocks">
        {blocks.map((block, index) => (
          <ElementBlock key={index} {...block} />
        ))}
      </div>
    </>
  )
}

// 조작 줄 견본. 값은 카탈로그 안에서만 바뀐다(계산은 돌지 않는다)
function ControlsSample({ name = '사용자', paused = false, finished = false }: { name?: string; paused?: boolean; finished?: boolean }) {
  const [traffic, setTraffic] = useState(paused ? 1500 : 500)
  const [running, setRunning] = useState(!paused)
  const [speed, setSpeed] = useState(paused ? 16 : 1)
  const [shape, setShape] = useState<LoadShape>(finished ? 'spike' : 'flat')
  const [duration, setDuration] = useState<number>(DEFAULT_DURATION)
  return (
    <div className="catalog-floor catalog-controls">
      <TrafficControl
        name={name}
        value={traffic}
        shape={shape}
        initialMax={2000}
        onChange={setTraffic}
        onSlide={setTraffic}
        onSettle={() => undefined}
        onShapeChange={setShape}
      />
      <TimeControls
        duration={duration}
        onDurationChange={setDuration}
        running={running}
        finished={finished}
        onRunningChange={setRunning}
        onReset={() => undefined}
        speed={speed}
        onSpeedChange={setSpeed}
      />
    </div>
  )
}

// 놓고 잇기(SPEC-003)의 부품. 모양만 있고 동작(끌기·잇기·고르기·되돌리기)은 앱 화면에 붙일 때 들어간다.
// 올림·눌림·포커스는 견본에 포인터를 올리거나 누르거나 Tab 으로 옮겨 본다
function EditSections() {
  return (
    <>
      <Section title="놓기 줄">
        <p className="catalog-caption">평소(되돌릴 것 없음) · 컴퓨트를 끄는 중(되돌릴 것 있음) · 끄는 동안 포인터를 따라다니는 요소. 종류에 올리면 바닥 면, 누르면 트랙 면</p>
        <div className="catalog-floor catalog-edit">
          <div className="catalog-rail">
            <Palette onPick={() => undefined} canUndo={false} canRedo={false} onUndo={() => undefined} onRedo={() => undefined} />
          </div>
          <div className="catalog-rail">
            <Palette dragging="compute" onPick={() => undefined} canUndo canRedo={false} onUndo={() => undefined} onRedo={() => undefined} />
          </div>
          <figure>
            <DragGhost kind="compute" name="EKS" />
            <figcaption>끄는 동안의 요소</figcaption>
          </figure>
        </div>
      </Section>

      <Section title="설정 패널">
        <p className="catalog-caption">고른 것 없음 · 머리만(이름 읽기 전용, 지우기 없음 — 이름 고치기·줄은 #61) · 요소(발생원, Deployment — replicas·minReplicas·maxReplicas 에 올리거나 칸에 포커스가 가면 설명, 묶음 "파드 확장"을 펼침·접힘, 그 아래 "클러스터 설정" 단추, Lambda, 캐시, DB) · 클러스터("노드 확장"뿐, 지우기 없음) · 연결(호출, 넣기, 꺼내기). 칸에 치고 슬라이더·켬/끔을 만져 볼 수 있다(계산은 돌지 않는다)</p>
        <div className="catalog-floor catalog-edit">
          <PanelFrame>
            <SettingsPanel />
          </PanelFrame>
          <PanelFrame>
            {/* 앱의 #57~#60 화면: 머리만, 이름은 읽기 전용, 지우기 없음 */}
            <SettingsPanel head={<ElementHead kindLabel="Deployment" name={fixedText('API 서버')} readOnly />} />
          </PanelFrame>
          <PanelFrame>
            <SettingsPanel head={<ElementHead kindLabel="발생원" name={fixedText('사용자')} />} onDelete={() => undefined}>
              <SelectField label="제품" value="user" options={[{ value: 'user', label: '사용자' }]} onChange={() => undefined} />
              <PanelNote>초당 요청 수와 모양은 아래 조작 줄에서 바꿉니다</PanelNote>
            </SettingsPanel>
          </PanelFrame>
          <ComputePanelSample name="API 서버" open />
          <ComputePanelSample name="작업 처리" open={false} />
          <ClusterPanelSample />
          <PanelFrame>
            <SettingsPanel head={<ElementHead kindLabel="컴퓨트" name={fixedText('주문 함수')} />} onDelete={() => undefined}>
              <SelectField label="제품" value="lambda" options={COMPUTE_PRODUCTS} onChange={() => undefined} />
              <SliderSample label="개수" value={10} max={40} />
              <NumberField label="하나당 동시 처리 수" {...fixedText('1')} />
              <NumberField label="자기 일 시간" unit="ms" {...fixedText('60')} />
            </SettingsPanel>
          </PanelFrame>
          <PanelFrame>
            <SettingsPanel head={<ElementHead kindLabel="캐시" name={fixedText('캐시')} />} onDelete={() => undefined}>
              <SelectField label="제품" value="elasticache" options={[{ value: 'elasticache', label: 'ElastiCache' }]} onChange={() => undefined} />
              <NumberField label="초당 한도" {...fixedText('20000')} />
              <NumberField label="자기 일 시간" unit="ms" {...fixedText('1')} />
              <SliderSample label="적중률" unit="%" value={70} max={100} />
            </SettingsPanel>
          </PanelFrame>
          <PanelFrame>
            <SettingsPanel head={<ElementHead kindLabel="DB" name={fixedText('DB')} />} onDelete={() => undefined}>
              <SelectField label="제품" value="rds-small" options={DB_PRODUCTS} onChange={() => undefined} />
              <NumberField label="동시 처리 수" {...fixedText('8')} />
              <NumberField label="자기 일 시간" unit="ms" {...fixedText('20')} />
            </SettingsPanel>
          </PanelFrame>
          <PanelFrame>
            <SettingsPanel head={<ConnectionHead from="ALB" to="API 서버" modeLabel="호출" />} onDelete={() => undefined}>
              <SliderSample label="비율" unit="%" value={33} max={100} />
              <ShareNote count={3} share={1 / 3} />
              <NumberField label="타임아웃" unit="초" {...fixedText('3')} />
              <NumberField label="재시도" unit="번" {...fixedText('7')} alert="0~5 사이의 정수만 받습니다" />
            </SettingsPanel>
          </PanelFrame>
          <PanelFrame>
            <SettingsPanel head={<ConnectionHead from="API 서버" to="큐" modeLabel="넣기" />} onDelete={() => undefined}>
              <SliderSample label="비율" unit="%" value={2} max={100} />
              <PanelNote>넣기에는 타임아웃·재시도가 없습니다</PanelNote>
            </SettingsPanel>
          </PanelFrame>
          <PanelFrame>
            <SettingsPanel head={<ConnectionHead from="큐" to="작업 처리" modeLabel="꺼내기" />} onDelete={() => undefined}>
              <PanelNote>꺼내는 쪽이 자기 처리 한도만큼 가져갑니다</PanelNote>
            </SettingsPanel>
          </PanelFrame>
        </div>
      </Section>

      <Section title="고른 상태">
        <p className="catalog-caption">고른 블록은 상태 테두리 바깥에 먹색 링(상태 색은 안쪽에 그대로). Tab 으로 옮기면 파란 포커스 링이 그 바깥에 더 생긴다. 고른 연결 선은 굵은 먹색</p>
        <div className="catalog-floor">
          {STATES.map((state) => (
            <figure key={state}>
              <ElementBlock
                kind="loadBalancer"
                name="로드 밸런서"
                state={state}
                usage={STATE_USAGE[state]}
                badge={STATE_BADGE[state]}
                primary={`${Math.round(STATE_USAGE[state] * 100)}%`}
                secondary="초당 1,333"
                selected
              />
              <figcaption>{STATE_CAPTIONS[state]} · 고름</figcaption>
            </figure>
          ))}
        </div>
        <div className="catalog-floor catalog-edges">
          {CONNECTION_SAMPLES.map(([mode, caption]) => (
            <figure key={mode}>
              <svg className="catalog-edge" viewBox="0 0 120 12" aria-hidden="true">
                <ConnectionLine path="M4 6H112" mode={mode} selected />
              </svg>
              <figcaption>{caption} · 고름</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="잇기">
        <p className="catalog-caption">붙는 자리: 숨김(평소) · 보임(블록에 올리거나 고름). 점에 포인터를 올리면 커지고 채워진다. 잇는 중의 선, 이을 수 없어 흐려진 블록과 포인터 옆 이유 문장</p>
        <div className="catalog-floor catalog-edit">
          <figure>
            <span className="catalog-block-frame">
              <ElementBlock kind="compute" name="API 서버" state="ok" usage={0.42} cells={16} primary="42%" secondary="68ms" />
              <ConnectPoints shown={false} />
            </span>
            <figcaption>붙는 자리 숨김</figcaption>
          </figure>
          <figure>
            <span className="catalog-block-frame">
              <ElementBlock kind="compute" name="API 서버" state="ok" usage={0.42} cells={16} primary="42%" secondary="68ms" />
              <ConnectPoints shown />
            </span>
            <figcaption>붙는 자리 보임</figcaption>
          </figure>
          <figure>
            {/* 견본 그림의 좌표(가로 120). 화면 크기는 CSS 가 정한다 */}
            <svg className="catalog-edge" viewBox="0 0 120 40" aria-hidden="true">
              <ConnectingLine path="M4 34L112 6" />
            </svg>
            <figcaption>잇는 중의 선</figcaption>
          </figure>
          <figure>
            <span className="catalog-block-frame">
              <ElementBlock kind="source" name="사용자" primary="초당 500" dimmed />
            </span>
            <figcaption>이을 수 없어 흐려진 블록</figcaption>
          </figure>
          <div className="catalog-reasons">
            <ConnectReason text="이 종류로는 이을 수 없습니다" />
            <ConnectReason text="이미 이어져 있습니다" />
            <ConnectReason text="되돌아오는 길이 생깁니다" />
          </div>
        </div>
      </Section>

      <Section title="＋와 종류 판">
        <p className="catalog-caption">고른 블록 오른쪽 아래의 ＋(접힘 · 펼침과 이을 수 있는 종류만 담은 판). 뒤에 이을 종류가 없는 DB·외부 API 에는 ＋가 없다</p>
        <div className="catalog-floor catalog-edit">
          <figure>
            <span className="catalog-block-frame">
              <ElementBlock kind="compute" name="API 서버" state="ok" usage={0.42} cells={16} primary="42%" secondary="68ms" selected />
              <PlusButton expanded={false} controls="catalog-picker" onClick={() => undefined} />
            </span>
            <figcaption>＋ 접힘</figcaption>
          </figure>
          <figure>
            <span className="catalog-block-frame">
              <ElementBlock kind="compute" name="API 서버" state="ok" usage={0.42} cells={16} primary="42%" secondary="68ms" selected />
              <PlusButton expanded controls="catalog-picker" onClick={() => undefined} />
            </span>
            <KindPicker id="catalog-picker" kinds={PICKER_KINDS} onPick={() => undefined} />
            <figcaption>＋ 펼침: 종류 판</figcaption>
          </figure>
          <figure>
            <span className="catalog-block-frame">
              <ElementBlock kind="db" name="DB" state="warn" usage={0.82} primary="82%" secondary="초당 300" selected />
            </span>
            <figcaption>DB: ＋ 없음</figcaption>
          </figure>
        </div>
      </Section>

      <Section title="빈 캔버스">
        <div className="catalog-floor catalog-empty-canvas">
          <CanvasEmpty editable />
        </div>
        <div className="catalog-floor catalog-empty-canvas">
          <CanvasEmpty editable={false} />
        </div>
      </Section>
    </>
  )
}

// 컴퓨트 뒤에 이을 수 있는 종류(SPEC-001 의 짝 표에서 발생원만 빠진다)
const PICKER_KINDS: readonly Kind[] = KINDS.filter((kind) => kind !== 'source')
const COMPUTE_PRODUCTS = [
  { value: 'eks', label: 'EKS' },
  { value: 'lambda', label: 'Lambda' },
] as const
const POD_METHODS = [
  { value: 'utilization', label: '사용률 기준 (HPA)' },
  { value: 'queue', label: '큐에 쌓인 것 기준 (KEDA)' },
] as const
const SCALE_STEPS = [
  { value: 'one', label: '하나씩' },
  { value: 'double', label: '두 배까지' },
] as const
const DB_PRODUCTS = [
  { value: 'rds-small', label: 'RDS 작게' },
  { value: 'rds-medium', label: 'RDS 보통' },
  { value: 'rds-large', label: 'RDS 크게' },
] as const

// 패널을 앱의 높이처럼 잘라 보이는 틀. 내용이 길면 패널만 세로로 스크롤한다
function PanelFrame({ children }: { children: ReactNode }) {
  return <div className="catalog-panel-frame">{children}</div>
}

// 견본 칸: 치는 글자만 카탈로그 안에서 바뀐다(Enter·떠날 때 반영은 앱 화면에 붙일 때)
function fixedText(initial: string): FieldText {
  return { text: initial, onTextChange: () => undefined, onCommit: () => undefined }
}

function useSampleText(initial: string): FieldText {
  const [text, setText] = useState(initial)
  return { text, onTextChange: setText, onCommit: () => undefined }
}

// 슬라이더 + 숫자 칸 견본: 슬라이더를 움직이면 숫자 칸도 따라 바뀐다
function SliderSample({ label, hint, unit, value, max }: { label: string; hint?: string; unit?: string; value: number; max: number }) {
  const [current, setCurrent] = useState(value)
  const suffix = unit ?? '개'
  return (
    <SliderField
      label={label}
      hint={hint}
      unit={unit}
      text={String(current)}
      onTextChange={() => undefined}
      onCommit={() => undefined}
      slider={{ value: current, max, valueText: `${current}${suffix}`, onChange: setCurrent }}
    />
  )
}

// 컴퓨트(EKS) 견본: "파드 확장"이 접힌 것 / 펼친 것, 그 아래 노드 한 줄과 "클러스터 설정"(SPEC-010)(펼친 패널은 틀보다 길어 패널만 스크롤한다). 눌러 접고 펼치고, 자동 확장을 끄면 켬/끔 줄만 남는다
function ComputePanelSample({ name, open }: { name: string; open: boolean }) {
  const [autoscale, setAutoscale] = useState(true)
  const [podsOpen, setPodsOpen] = useState(open)
  const folds = useGroupFolds(null)
  const nameField = useSampleText(name)
  return (
    <PanelFrame>
      <SettingsPanel head={<ElementHead kindLabel={K8S_WORDS.deployment.word} kindHint={K8S_WORDS.deployment.hint} name={nameField} />} onDelete={() => undefined}>
        <SelectField label="제품" value="eks" options={COMPUTE_PRODUCTS} onChange={() => undefined} />
        <SliderSample label={K8S_WORDS.replicas.word} hint={K8S_WORDS.replicas.hint} value={16} max={64} />
        <NumberField label="하나당 동시 처리 수" {...fixedText('8')} />
        <NumberField label="자기 일 시간" unit="ms" {...fixedText('60')} />
        <FieldGroup
          title="파드 확장"
          fold={{ summary: autoscale ? '사용률 70% · 15초마다' : '꺼짐', open: podsOpen, onToggle: () => setPodsOpen(!podsOpen) }}
        >
          <SwitchField label="자동 확장" checked={autoscale} onChange={setAutoscale} />
          {autoscale && (
            <>
              <SelectField label="방식" aside={<MethodLearnButton entryId="hpa" onLearn={() => undefined} />} value="utilization" options={POD_METHODS} onChange={() => undefined} />
              <NumberField label={K8S_WORDS.minReplicas.word} hint={K8S_WORDS.minReplicas.hint} {...fixedText('2')} />
              <NumberField label={K8S_WORDS.maxReplicas.word} hint={K8S_WORDS.maxReplicas.hint} {...fixedText('30')} />
              <NumberField label="기준 사용률" unit="%" {...fixedText('70')} />
              <NumberField label="확인 주기" unit="초" {...fixedText('15')} />
              <SelectField label="한 번에 늘리기" value="double" options={SCALE_STEPS} onChange={() => undefined} />
              <NumberField label="줄이기 전 기다림" unit="초" {...fixedText('300')} />
              <NumberField label="파드가 뜨는 시간" unit="초" {...fixedText('30')} />
            </>
          )}
        </FieldGroup>
        <ClusterLink onPickCluster={() => undefined} />
        <LearnGroup entryId="deployment" folds={folds} onLearn={() => undefined} />
      </SettingsPanel>
    </PanelFrame>
  )
}

// 클러스터를 고른 패널의 견본(SPEC-010). 접고 펼칠 수 있고 값은 바뀌지 않는다
const FIXED_ACTIONS: PanelActions = { edit: () => ({ ok: true }), slide: () => undefined, settle: () => undefined }

function ClusterPanelSample() {
  const folds = useGroupFolds(null)
  return (
    <PanelFrame>
      <ClusterPanel counts={clusterCountsText(2, 12)} nodes={DEFAULT_CLUSTER.nodes} actions={FIXED_ACTIONS} folds={folds} onLearn={() => undefined} />
    </PanelFrame>
  )
}

// 저장과 예시(SPEC-004) 견본의 아키텍처. 예시 일곱은 src/sim/examples 그대로, 작은 그림의 경계(하나·세로로만)는 여기서 놓는다
function rowOf(products: readonly ProductId[]): Architecture {
  const elements = products.map((product, index) => createElement(product, { id: `e${index}`, name: product, x: index * 200, y: 0 }))
  const connections = elements.slice(1).map((element, index) => createConnection(`c${index}`, elements[index].id, element.id))
  return { duration: 300, cluster: DEFAULT_CLUSTER, elements, connections }
}
const LONG_NAME = '결제 서버와 주문 처리와 알림 발송과 정산 배치와 검색 색인과 추천 계산을 모두 담은 아주 긴 이름의 아키텍처'

// 저장과 예시(SPEC-004): 이름 단추(위 줄 안에서), 이름 메뉴, 예시 작은 그림, 알림 한 줄. 모양만이라 누르면 단추만 바뀐다
function SaveSections() {
  return (
    <>
      <Section title="이름 단추">
        <p className="catalog-caption">위 줄의 아키텍처 이름(평소 · 펼침 · 긴 이름은 위 줄 폭의 반에서 말줄임). 누르면 펼침이 바뀐다. Tab 으로 포커스 링</p>
        <TopBarSample name="큐로 나눈 비동기 작업" />
        <TopBarSample name="API 서버 + DB" expanded />
        <TopBarSample name={LONG_NAME} />
      </Section>

      <Section title="이름 메뉴">
        <p className="catalog-caption">
          저절로 저장 중 · 방금 것이 있고 지금 열린 예시에 ✓ / 저장하지 못하고 있음 · 방금 것 없음. 폭은 --doc-menu-w, 좁은 화면에서는 화면 폭에 맞춰 줄어든다
        </p>
        <div className="catalog-floor catalog-edit">
          <MenuSample saveState="saved" kept current="큐로 나눈 비동기 작업" />
          <MenuSample saveState="failing" />
        </div>
      </Section>

      <Section title="예시 작은 그림">
        <p className="catalog-caption">요소 자리만 줄인 네모와 선(종류 그림 없음). 요소 없음 · 하나 · 세로로만 · 예시 일곱</p>
        <div className="catalog-floor catalog-thumbs">
          <ArchitectureThumb architecture={BLANK_ARCHITECTURE} />
          <ArchitectureThumb architecture={rowOf(['eks'])} />
          <ArchitectureThumb architecture={COLUMN_SAMPLE} />
          {EXAMPLES.map((example) => (
            <ArchitectureThumb key={example.id} architecture={example.architecture} />
          ))}
        </div>
      </Section>

      <Section title="알림 한 줄">
        <p className="catalog-caption">캔버스 아래 가운데, 전체 보기 단추 줄 위. 닫기 없음(4초 뒤 사라짐) / 닫기 있음(열지 못한 알림) / 단추와 닫기(새 버전 알림)</p>
        <div className="catalog-floor catalog-notice">
          <NoticeLine text="API 서버 + DB 열림 · 방금 것은 메뉴에 남았습니다" />
        </div>
        <div className="catalog-floor catalog-notice">
          <NoticeLine text="파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다" onClose={() => undefined} />
        </div>
        <div className="catalog-floor catalog-notice">
          <NoticeLine text="v0.2 에 새 기능이 있습니다" action={{ label: '보기', run: () => undefined }} onClose={() => undefined} />
        </div>
      </Section>
    </>
  )
}

// 방금 것 견본: "API 서버 + DB" 에 요소 하나를 더 놓은 것
const API_DB = exampleById('apiDb').architecture
const KEPT_SAMPLE: Architecture = {
  ...API_DB,
  elements: [...API_DB.elements, createElement('eks', { id: 'added', name: '컴퓨트 2', x: 400, y: 180 })],
}

const COLUMN_SAMPLE: Architecture = {
  duration: 300,
  cluster: DEFAULT_CLUSTER,
  elements: [0, 1, 2].map((index) => createElement('eks', { id: `e${index}`, name: `컴퓨트 ${index + 1}`, x: 0, y: index * 180 })),
  connections: [createConnection('c0', 'e0', 'e1'), createConnection('c1', 'e1', 'e2')],
}

// 앱의 위 줄 그대로: 앱 이름, 이름 단추, 요약
function TopBarSample({ name, expanded: initial = false }: { name: string; expanded?: boolean }) {
  const [expanded, setExpanded] = useState(initial)
  return (
    <header className="app-top catalog-top">
      <h1>bottleneck</h1>
      <div className="doc-name-menu">
        <DocNameButton name={name} expanded={expanded} onToggle={() => setExpanded(!expanded)} />
      </div>
      <SummaryView responseTime="68ms" errorRate="0%" firstDown={null} />
    </header>
  )
}

// 이름 메뉴 견본: 이름 칸은 치는 글자만 바뀐다
function MenuSample({ saveState, kept = false, current }: { saveState: SaveState; kept?: boolean; current?: string }) {
  const name = useSampleText(current ?? '고치던 아키텍처')
  return (
    <DocMenu name={name} saveState={saveState}>
      {kept && <KeptRow name="API 서버 + DB" architecture={KEPT_SAMPLE} onSelect={() => undefined} />}
      <MenuGroup title="예시">
        {EXAMPLES.map((example) => (
          <ExampleRow
            key={example.id}
            name={example.name}
            description={example.description}
            architecture={example.architecture}
            current={example.name === current}
            onSelect={() => undefined}
          />
        ))}
        <ExampleRow name="빈 캔버스" description="처음부터 놓는다" architecture={BLANK_ARCHITECTURE} onSelect={() => undefined} />
      </MenuGroup>
      <MenuGroup title="파일">
        <FileRow title="파일로 내보내기" description="지금 아키텍처를 .json 으로" onSelect={() => undefined} />
        <FileRow title="파일 불러오기" onSelect={() => undefined} />
      </MenuGroup>
    </DocMenu>
  )
}
