import { useId, type ReactNode } from 'react'
import { ConnectionArrow, ConnectionLine } from '../canvas/ConnectionEdge'
import { ElementBlock } from '../element/ElementBlock'
import { ElementTip } from '../element/ElementTip'
import { KindIcon } from '../element/KindIcon'
import { KIND_LABELS } from '../element/kinds'
import { KINDS } from '../sim/architecture'
import { StatusBadge } from '../element/StatusBadge'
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

const STATES = ['ok', 'warn', 'down', 'follow'] as const
const STATE_CAPTIONS = { ok: '괜찮음', warn: '아슬아슬', down: '무너짐(원인)', follow: '따라 무너짐' } as const
// 상태마다 블록에 넣는 값. 무너짐은 사용률이 100% 를 넘어도 게이지가 꽉 찬 데서 멈추는 모습
const STATE_USAGE = { ok: 0.42, warn: 0.82, down: 1.4, follow: 1.1 } as const
const STATE_BADGE = { ok: undefined, warn: undefined, down: '먼저 무너짐', follow: undefined } as const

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

      <Section title="상태 배지">
        <div className="catalog-floor catalog-badges">
          <StatusBadge state="warn" label="아슬아슬" />
          <StatusBadge state="warn" label="밀림" />
          <StatusBadge state="warn" label="쌓이는 중" />
          <StatusBadge state="down" label="먼저 무너짐" />
          <StatusBadge state="down" label="무너짐" />
          <StatusBadge state="follow" label="따라 무너짐" />
        </div>
      </Section>

      <Section title="올리면 뜨는 정보">
        <div className="catalog-floor catalog-tips">
          <ElementTip
            name="DB"
            state="down"
            badge="먼저 무너짐"
            description="DB · RDS · 작게"
            rows={[
              ['들어오는 양', '초당 1,120'],
              ['처리 한도', '초당 800'],
              ['사용률', '140%'],
              ['쌓임', '312건'],
              ['응답 시간', '0.45초'],
            ]}
          />
          <ElementTip
            name="큐"
            state="warn"
            badge="쌓이는 중"
            description="큐 · SQS"
            rows={[
              ['들어오는 양', '초당 20'],
              ['꺼내 가는 양', '초당 15'],
              ['쌓임', '124건'],
              ['대기 시간', '8.3초'],
              ['기다려도 되는 시간', '60초'],
            ]}
          />
          <ElementTip
            name="API 서버"
            state="follow"
            description="컴퓨트 · EKS · 파드 16"
            rows={[
              ['들어오는 양', '초당 1,500'],
              ['처리 한도', '초당 1,333'],
              ['사용률', '113%'],
              ['타임아웃', '초당 167'],
              ['원인', 'DB'],
            ]}
          />
        </div>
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
    </main>
  )
}
