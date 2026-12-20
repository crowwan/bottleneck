import { Fragment, useId, useState, type ReactNode } from 'react'
import { ConnectionArrow, ConnectionLine } from '../canvas/ConnectionEdge'
import { DotSample } from '../dots/ConnectionDots'
import { TimeControls } from '../controls/TimeControls'
import { TrafficControl } from '../controls/TrafficControl'
import { blocksOf } from '../display/blocks'
import { tipOf, withBlockState, type Tip } from '../display/tips'
import { ElementBlock, type ElementBlockProps } from '../element/ElementBlock'
import { ElementTip } from '../element/ElementTip'
import { KindIcon } from '../element/KindIcon'
import { KIND_LABELS } from '../element/kinds'
import type { Architecture } from '../sim/architecture'
import { KINDS } from '../sim/architecture'
import { readResult, type SimState } from '../sim/step'
import { compute, connect, HUNDRED, LARGE, loadBalancer, ONE_SECOND, queue, run, source } from '../sim/testing'
import { StatusBadge } from '../element/StatusBadge'
import { SummaryView } from '../summary/Summary'
import { baselineAt } from '../test/architectures'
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
  ['--color-ring', '포커스 링'],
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
]

// 기준 예시에 없는 경계를 작은 아키텍처로 만든 것
function boundaryBlocks(): ElementBlockProps[] {
  const pick = (blocks: ElementBlockProps[], name: string) => blocks.filter((block) => block.name === name)
  // 칸의 끝(24)과 그 다음(25 → 막대)
  const cells = blocksAfter(
    {
      elements: [source('사용자', 1500), compute('파드 24', { ...HUNDRED, count: 24 }), compute('파드 25', { ...HUNDRED, count: 25 })],
      connections: [connect('사용자', '파드 24', { share: 0.5 }), connect('사용자', '파드 25', { share: 0.5 })],
    },
    5,
  )
  // 처리 한도가 없는 컴퓨트(자기 일 0, 나가는 호출 없음) → "—"
  const unlimited = blocksAfter(
    { elements: [source('사용자', 100), compute('한도 없음', { count: 4, workTime: 0 })], connections: [connect('사용자', '한도 없음')] },
    1,
  )
  // 꺼내 가는 요소가 없는 큐 → 대기 시간 끝없음
  const stuck = blocksAfter(
    {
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className="catalog-section" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}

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
          <StatusBadge state="warn" label="아슬아슬" />
          <StatusBadge state="warn" label="밀림" />
          <StatusBadge state="warn" label="쌓이는 중" />
          <StatusBadge state="warn" label="밀려 있음" />
          <StatusBadge state="down" label="먼저 무너짐" />
          <StatusBadge state="down" label="무너짐" />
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
        <p className="catalog-caption">아래 조작 줄: 트래픽(슬라이더 + 숫자 칸), 멈춤/이어 가기, 처음부터, 빠르기. 눌러 볼 수 있다</p>
        <ControlsSample />
        <ControlsSample paused />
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
function ControlsSample({ paused = false }: { paused?: boolean }) {
  const [traffic, setTraffic] = useState(paused ? 1500 : 500)
  const [running, setRunning] = useState(!paused)
  const [speed, setSpeed] = useState(paused ? 16 : 1)
  return (
    <div className="catalog-floor catalog-controls">
      <TrafficControl name={paused ? '멈춘 견본' : '사용자'} value={traffic} initialMax={2000} onChange={setTraffic} />
      <TimeControls running={running} onRunningChange={setRunning} onReset={() => undefined} speed={speed} onSpeedChange={setSpeed} />
    </div>
  )
}
