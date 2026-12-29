// @vitest-environment node
// 화면 없이 파일만 읽는 테스트라 jsdom 대신 Node 에서 돈다 (import.meta.url 이 파일 주소가 된다)
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BADGE_SPACE, FRAME_HEAD_H, FRAME_PAD, LABEL_TEXT } from '../frames/frameRect'
import { ROAD_LABEL_SIZE } from '../canvas/overflowPlace'
import { THIN_WIDTH } from '../canvas/RoadTrace'
import { EDGE_GAP, EDGE_PORT_SHIFT } from '../frames/connectionLine'
import { SERVICE_ARROW, SERVICE_GAP, SERVICE_RISE, SERVICE_SIZE } from '../frames/servicePlace'
import { ZONE_EDGE, ZONE_GAP, ZONE_NODE, ZONE_NODE_GAP } from '../canvas/zoneNodes'
import { MAX_ROAD_WIDTH } from '../display/road'
import { BLOCK_SIZE } from '../edit/footprint'
import { TIDY_ASIDE, TIDY_COLUMN, TIDY_GAP, TIDY_OUTSIDE_GAP, TIDY_REGION_GAP, TIDY_ROW } from '../edit/tidy'
import { BAR_H, PENDING_LIFT, PLATE_H, PLATE_LOW_H, POD } from '../inside/insideSize'
import { contrast } from '../test/contrast'
import { parseTokens, tokenValue, withoutComments } from '../test/tokens'

// Vitest 는 CSS import 를 빈 글자로 바꾸므로 토큰 파일을 그대로 읽는다
const sheet = parseTokens(readFileSync(new URL('./tokens.css', import.meta.url), 'utf8'))
// 새로운 기능 창(SPEC-007)의 스타일. 실제로 쓴 색을 읽어 대비를 잰다
const releaseStyles = withoutComments(
  ['Release.css', 'TitledDialog.css'].map((name) => readFileSync(new URL(`../release/${name}`, import.meta.url), 'utf8')).join('\n'),
)
// 확장 방식(SPEC-008)의 "쉬는 중" 배지와 앞 시험의 선. 실제로 쓴 토큰을 읽어 잰다
const badgeStyles = withoutComments(readFileSync(new URL('../element/StatusBadge.css', import.meta.url), 'utf8'))
const graphStyles = withoutComments(readFileSync(new URL('../graph/Graph.css', import.meta.url), 'utf8'))
// 빠르게 고치기(SPEC-009)의 숫자, 단축키 목록, 고르는 네모. 실제로 쓴 토큰을 읽어 잰다
const paletteStyles = withoutComments(readFileSync(new URL('../palette/Palette.css', import.meta.url), 'utf8'))
const shortcutStyles = withoutComments(readFileSync(new URL('../controls/ShortcutList.css', import.meta.url), 'utf8'))
const canvasStyles = withoutComments(readFileSync(new URL('../canvas/Canvas.css', import.meta.url), 'utf8'))
// 클러스터 틀(SPEC-010). 실제로 쓴 토큰을 읽어 잰다
const frameStyles = withoutComments(readFileSync(new URL('../canvas/ClusterFrame.css', import.meta.url), 'utf8'))
// 바꾼 흔적(SPEC-015). 실제로 쓴 토큰을 읽어 잰다
const traceStyles = withoutComments(readFileSync(new URL('../canvas/RoadTrace.css', import.meta.url), 'utf8'))
// 구성도 틀과 길(SPEC-016). 실제로 쓴 토큰을 읽어 잰다
const diagramStyles = withoutComments(readFileSync(new URL('../canvas/DiagramFrames.css', import.meta.url), 'utf8'))
const frameWordStyles = withoutComments(readFileSync(new URL('../canvas/FrameWord.css', import.meta.url), 'utf8'))
// 클러스터 칸의 파드(SPEC-010). 실제로 쓴 토큰을 읽어 잰다
const clusterStyles = withoutComments(readFileSync(new URL('../cluster/Cluster.css', import.meta.url), 'utf8'))
// 비용 보기(SPEC-013). 실제로 쓴 토큰을 읽어 잰다
const costStyles = withoutComments(readFileSync(new URL('../cost/Cost.css', import.meta.url), 'utf8'))
// 알아보기 창(SPEC-011). 실제로 쓴 토큰을 읽어 잰다
const learnStyles = withoutComments(readFileSync(new URL('../learn/Learn.css', import.meta.url), 'utf8'))
// 뜬 화면 틀(SPEC-014). 실제로 쓴 토큰을 읽어 잰다
const floatingStyles = withoutComments(readFileSync(new URL('../layout/Floating.css', import.meta.url), 'utf8'))
const designDoc = readFileSync(new URL('../../docs/design.md', import.meta.url), 'utf8')

// 글자(4.5:1)가 놓이는 면과 그 위의 글자색. 면마다 실제로 올라가는 글자만 적는다
const TEXT_ON_SURFACE: ReadonlyArray<readonly [string, readonly string[]]> = [
  // 블록·올리면 뜨는 정보: 숫자·이름(먹), 이름표·설명(보조), 따라 무너짐 배지 글자(흰 면 위 빨강)
  // 클러스터 칸(SPEC-006 AC-27)의 머리(먹·보조), 상자의 글자·범례(보조), "자리 없음 N"(진한 주황)
  ['--color-block', ['--color-ink', '--color-ink-sub', '--color-down-ink', '--color-warn-ink']],
  // 바닥: 블록 아래 이름표(보조), 카탈로그 글자
  // 넘치는 길의 이름표(진한 빨강, SPEC-015)
  ['--color-canvas', ['--color-ink', '--color-ink-sub', '--color-down-ink']],
  // 주황 배지: 옅은 주황 면 위 진한 주황 글자
  ['--color-warn-fill', ['--color-warn-ink']],
  // 원인 배지: 빨간 면 위 흰 글자
  ['--color-down', ['--color-on-down']],
  // 눌린 놓기 줄 칸(SPEC-003): 트랙 면 위 먹 글자
  ['--color-track', ['--color-ink']],
  // 고른 빠르기 칸, 펼친 ＋(SPEC-003): 먹 면 위 흰 글자·그림
  // 새로운 기능의 "새로" 표시(SPEC-007): 먹 면 위 흰 글자
  ['--color-ink', ['--color-block']],
  // 알림 한 줄(SPEC-004): 먹 바탕 위 흰 글자·닫기(×)
  ['--color-notice', ['--color-on-notice']],
]
const TEXT_PAIRS = TEXT_ON_SURFACE.flatMap(([surface, texts]) => texts.map((text) => [text, surface] as const))

// 그림 요소(3:1)와 그것이 맞닿는 색. 상태를 나르는 테두리, 게이지 채움, 연결 선, 포커스 링
const GRAPHIC_PAIRS: ReadonlyArray<readonly [string, string]> = [
  // 아슬아슬·무너짐·따라 무너짐의 블록 테두리: 안쪽은 블록, 바깥은 바닥
  ['--color-warn', '--color-block'],
  ['--color-warn', '--color-canvas'],
  ['--color-down', '--color-block'],
  ['--color-down', '--color-canvas'],
  // 게이지 채움: 빈 자리(트랙)와 블록에 맞닿는다. 평소는 먹, 아슬아슬은 주황, 무너짐은 빨강, 따라 무너짐은 옅은 빨강
  ['--color-ink', '--color-track'],
  ['--color-ink', '--color-block'],
  ['--color-warn', '--color-track'],
  ['--color-down', '--color-track'],
  ['--color-down-soft', '--color-track'],
  ['--color-down-soft', '--color-block'],
  // 연결 선과 화살촉: 바닥 위
  ['--color-edge', '--color-canvas'],
  // 흐르는 점(채운 점과 빈 고리의 테두리): 바닥 위. 평소는 먹(무너진 요소로 가는 빨강은 위 테두리 쌍과 같다)
  ['--color-ink', '--color-canvas'],
  // 길(SPEC-015) 위의 흐르는 점과 화살촉: 평소는 먹, 무너진 요소로 가는 점과 넘침의 빨간 줄은 빨강
  ['--color-ink', '--color-road'],
  ['--color-down', '--color-road'],
  // 포커스 링: 블록 둘레 바깥(바닥)과 블록
  ['--color-ring', '--color-canvas'],
  ['--color-ring', '--color-block'],
  // 고른 것과 잇기(SPEC-003): 블록 바깥 링(바닥), 고른 연결 선·잇는 중의 선(바닥), 붙는 자리·＋ 테두리(블록·바닥)
  ['--color-selected', '--color-canvas'],
  ['--color-selected', '--color-block'],
  // 끼울 수 있는 연결(SPEC-015): 바닥 위의 파란 길
  ['--color-insert', '--color-canvas'],
  // 켬/끔의 꺼진 테두리와 손잡이(SPEC-003): 설정 패널(흰 면) 위
  ['--color-edge', '--color-block'],
  // 알림 한 줄의 닫기(SPEC-004): 포커스면 흰 칸 안쪽에 링
  ['--color-ring', '--color-on-notice'],
  // 시간 그래프(SPEC-005 AC-30): 못 따라간 동안의 면과 맞닿는 선. 면의 테두리(빨강)와 들어오는 양의 선(먹).
  // 흰 띠 위의 선(먹·회색·빨강)은 위의 --color-block 쌍과 같다
  ['--color-down', '--color-behind'],
  ['--color-ink', '--color-behind'],
  // 그래프의 노드가 뜬 시각(SPEC-006 AC-27): 흰 띠(위의 --color-edge 쌍)와 못 따라간 동안의 면 위의 점선
  ['--color-edge', '--color-behind'],
  // 클러스터 칸(SPEC-006 AC-27): 자리 없음 칸의 주황 점선과 그 안의 옅은 주황 면. 노드 상자의 테두리(--color-edge),
  // 도는 중·빗금(먹), 무너진 동안(빨강), 주황 점선의 바깥은 흰 띠 위라 위의 --color-block 쌍과 같다
  ['--color-warn', '--color-warn-fill'],
]
// 3:1 을 재지 않는 색과 이유는 docs/design.md "접근성 > 대비" 에 있다:
// 평소 테두리(--color-line), 게이지 빈 자리(--color-track), 바닥 점(--color-grid), 면끼리(바닥·블록)

function ratio(foreground: string, background: string): number {
  return contrast(tokenValue(sheet, foreground), tokenValue(sheet, background))
}

function pixels(name: string): number {
  const value = tokenValue(sheet, name)
  const match = /^(\d+(?:\.\d+)?)(px|rem)$/.exec(value)
  if (!match) throw new Error(`${name} 는 px 이나 rem 값이어야 한다: ${value}`)
  // 브라우저 기본 글자 크기 16px 에서 1rem = 16px
  return Number(match[1]) * (match[2] === 'rem' ? 16 : 1)
}

// 주석을 뺀 CSS 의 규칙마다 고르는 것과 선언
function rules(css: string): Array<{ selector: string; body: Map<string, string> }> {
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    body: new Map([...body.matchAll(/([\w-]+)\s*:\s*([^;]+);/g)].map(([, property, value]) => [property, value.trim()])),
  }))
}

function tokensIn(value = ''): string[] {
  return [...value.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name)
}

// 막(rgba 토큰)을 어떤 색 위에 깐 결과
function veiled(veil: string, name: string): string {
  const [r, g, b, alpha] = (tokenValue(sheet, veil).match(/[\d.]+/g) ?? []).map(Number)
  const base = tokenValue(sheet, name)
  const mixed = [r, g, b].map((channel, index) => {
    const below = Number.parseInt(base.slice(1 + index * 2, 3 + index * 2), 16)
    return Math.round(channel * alpha + below * (1 - alpha))
  })
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

// src 아래 CSS 파일 중 토큰 파일이 아닌 것
const styleFiles = readdirSync(new URL('..', import.meta.url), { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.css') && !path.endsWith('tokens.css'))

describe('디자인 토큰', () => {
  it.each(TEXT_PAIRS)('글자 %s 는 %s 위에서 4.5:1 을 넘는다', (text, surface) => {
    expect(ratio(text, surface)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(GRAPHIC_PAIRS)('그림 요소 %s 는 %s 와 맞닿아 3:1 을 넘는다', (graphic, next) => {
    expect(ratio(graphic, next)).toBeGreaterThanOrEqual(3)
  })

  it.each(['--text-sm', '--text-base'])('캔버스 밖 글자 크기 %s 는 14px 이상이다', (name) => {
    expect(pixels(name)).toBeGreaterThanOrEqual(14)
  })

  it('SPEC-003 꺼진 단추의 그림(--color-ink-disabled)은 흰 면 위에서 보이되(2:1 이상) 켜진 그림(먹)보다 흐리다', () => {
    expect(ratio('--color-ink-disabled', '--color-block')).toBeGreaterThanOrEqual(2)
    expect(ratio('--color-ink-disabled', '--color-block')).toBeLessThan(ratio('--color-ink', '--color-block'))
  })

  it('SPEC-005 고른 요소의 선·무너진 동안의 선(--graph-line-w-strong)은 다른 선(--graph-line-w)보다 굵다', () => {
    expect(pixels('--graph-line-w')).toBeLessThan(pixels('--graph-line-w-strong'))
  })

  it('SPEC-006 뜨는 중인 칸의 빗금은 칠이 되풀이 간격보다 좁아 틈이 보이고, 칸 안에서 되풀이된다', () => {
    expect(pixels('--pod-hatch-w')).toBeLessThan(pixels('--pod-hatch-step'))
    expect(pixels('--pod-hatch-step') * 2).toBeLessThan(pixels('--pod-size'))
  })

  it('SPEC-004 알림 한 줄의 바탕은 요소의 무너짐 빨강이 아니다(앱의 알림에는 빨강을 쓰지 않는다)', () => {
    const notice = tokenValue(sheet, '--color-notice')
    for (const red of ['--color-down', '--color-down-ink', '--color-down-soft']) expect(notice).not.toBe(tokenValue(sheet, red))
  })

  it('SPEC-004 이름 메뉴 폭은 392px 이다. 시안의 296 에서 늘려 예시 열째의 설명이 한 줄에 든다(좁은 화면에서는 화면 폭에 맞춰 줄인다)', () => {
    expect(pixels('--doc-menu-w')).toBe(392)
  })

  describe('SPEC-007 새로운 기능 창', () => {
    it('AC-27 창의 글자색은 모두 창의 면(흰색)과 올린 면(바닥)에서 4.5:1 을 넘는다', () => {
      const onSurface = rules(releaseStyles).filter(({ body }) => !body.has('background') || body.get('background') === 'none')
      const colors = [...new Set(onSurface.flatMap(({ body }) => tokensIn(body.get('color'))))]

      // 제목·기능 이름·소개(먹)와 날짜·설명·덧붙이는 말(보조)
      expect(colors.sort()).toEqual(['--color-ink', '--color-ink-sub'])
      for (const color of colors) {
        expect(ratio(color, '--color-block')).toBeGreaterThanOrEqual(4.5)
        expect(ratio(color, '--color-canvas')).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('AC-27 "새로" 표시는 먹색 면이고 글자가 4.5:1 을 넘는다(색은 문제에만)', () => {
      const mark = rules(releaseStyles).find(({ selector }) => selector === '.release-note-fresh')
      const [text] = tokensIn(mark?.body.get('color'))
      const [surface] = tokensIn(mark?.body.get('background'))

      expect(surface).toBe('--color-ink')
      expect(ratio(text, surface)).toBeGreaterThanOrEqual(4.5)
    })

    it('AC-12 창의 폭은 460px, 화면 끝에서 남기는 거리는 16px 이다', () => {
      expect(pixels('--dialog-w')).toBe(460)
      expect(pixels('--dialog-edge')).toBe(16)
    })
  })

  describe('SPEC-008 확장 방식', () => {
    it('AC-8 "쉬는 중" 배지의 글자는 제 면에서 4.5:1, 회색 테두리는 블록과 바닥에서 3:1 을 넘는다', () => {
      const badge = rules(badgeStyles).find(({ selector }) => selector === ".status-badge[data-tone='ok']")
      const [border] = tokensIn(badge?.body.get('border-color'))
      const [surface] = tokensIn(badge?.body.get('background'))
      const [text] = tokensIn(badge?.body.get('color'))

      expect(ratio(text, surface)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(border, '--color-block')).toBeGreaterThanOrEqual(3)
      expect(ratio(border, '--color-canvas')).toBeGreaterThanOrEqual(3)
    })

    it('AC-23 앞 시험의 점선은 흰 띠와 못 따라간 동안의 면에서 3:1 을 넘고, 올 모양의 점선보다 성기다', () => {
      const line = rules(graphStyles).find(({ selector }) => selector === "[data-line='previous']")
      const [stroke] = tokensIn(line?.body.get('stroke'))
      const [dash] = tokensIn(line?.body.get('stroke-dasharray'))
      const inked = (name: string) => {
        const [on, off] = tokenValue(sheet, name).split(' ').map(Number.parseFloat)
        return on / (on + off)
      }

      expect(ratio(stroke, '--color-block')).toBeGreaterThanOrEqual(3)
      expect(ratio(stroke, '--color-behind')).toBeGreaterThanOrEqual(3)
      expect(inked(dash)).toBeLessThan(inked('--graph-dash'))
    })
  })

  describe('SPEC-020 그래프의 장애', () => {
    const styleOf = (name: string) => rules(graphStyles).find(({ selector }) => selector === name)?.body
    const band = styleOf('.graph-outage')
    const surfaces = tokensIn(band?.get('background')).filter((name) => name.startsWith('--color-'))

    it('AC-14 구간의 위 끝의 선과 그 위를 지나는 선들은 면과 빗금에서 3:1, 글자는 4.5:1 을 넘는다', () => {
      const edge = tokensIn(band?.get('border-top')).find((name) => name.startsWith('--color-')) ?? ''
      const mark = tokensIn(styleOf('.outage-mark::before')?.get('border-left')).find((name) => name.startsWith('--color-')) ?? ''
      const [word] = tokensIn(styleOf('.graph-outage-word')?.get('color'))

      expect(new Set(surfaces)).toEqual(new Set(['--color-behind', '--color-outage']))
      expect(ratio(edge, '--color-block')).toBeGreaterThanOrEqual(3)
      for (const surface of surfaces) {
        // 트래픽 · 응답 시간(먹), 올 모양 · 포인터 선(회색), 무너진 동안(빨강), 세로선
        for (const line of [edge, mark, '--color-ink', '--color-edge', '--color-down']) expect(ratio(line, surface)).toBeGreaterThanOrEqual(3)
        expect(ratio(word, surface)).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('SPEC-024 AC-17 배포의 구간은 위 끝의 선이 흰 면과, 그 위의 선들과 적어 둔 시작이 3:1, 글자가 4.5:1 을 넘고 장애의 빨강을 쓰지 않는다', () => {
      const rollout = styleOf('.graph-rollout')
      expect(rollout?.get('background')).toBe('var(--color-rollout)')
      const edge = tokensIn(rollout?.get('border-top')).find((name) => name.startsWith('--color-')) ?? ''
      const start = tokensIn(styleOf('.graph-rollout-start')?.get('border-left')).find((name) => name.startsWith('--color-')) ?? ''
      const [word] = tokensIn(styleOf('.graph-rollout-word')?.get('color'))
      expect(edge).not.toBe('--color-down')
      for (const surface of ['--color-block', '--color-rollout']) for (const line of [edge, start, '--color-ink', '--color-edge', '--color-down']) expect(ratio(line, surface)).toBeGreaterThanOrEqual(3)
      expect(ratio(word, '--color-rollout')).toBeGreaterThanOrEqual(4.5)
    })

    it('AC-21 못 따라간 동안의 면(고른 단색)과 달리 틈이 보이는 빗금이라 회색조에서도 갈린다', () => {
      expect(band?.get('background')).toContain('repeating-linear-gradient')
      expect(styleOf("[data-line='behind']")?.get('fill')).toBe('var(--color-behind)')
      expect(pixels('--outage-hatch-w')).toBeLessThan(pixels('--outage-hatch-step'))
    })
  })

  describe('SPEC-010 AC-26 고른 워크로드와 다른 워크로드의 파드', () => {
    const podStyle = (state: string, other = false) => {
      const selector = `.pod${other ? '[data-other]' : ''}[data-pod='${state}']`
      return rules(clusterStyles).find((rule) => rule.selector === selector)?.body
    }

    it('다른 것도 상태마다 채움·빗금·점선이 그대로이고, 색은 옅은 회색 하나다', () => {
      const faint = rules(clusterStyles).find(({ selector }) => selector === '.pod[data-other]')?.body
      expect(faint?.get('border-color')).toBe('var(--color-pod-other)')
      expect(podStyle('running', true)?.get('background')).toBe('var(--color-pod-other)')
      // 빗금은 고른 것과 색만 다르다
      expect(podStyle('starting', true)?.get('background')).toBe(podStyle('starting')?.get('background')?.replace('--color-ink', '--color-pod-other'))
      // 점선은 자리 없음의 것을 그대로 받고(테두리 모양을 다시 정하지 않는다) 면만 비운다
      expect(podStyle('waiting')?.get('border')).toContain('dashed')
      expect(podStyle('waiting', true)?.get('background')).toBe('none')
      expect(faint?.has('border-style')).toBe(false)
    })

    it('SPEC-022 AC-11 다섯 상태가 색 말고 모양으로 갈린다: 채움 · 빗금 · 빈 실선 · 흰 바탕의 점선 · 회색 면의 점선', () => {
      expect(podStyle('running')?.get('background')).toBe('var(--color-ink)')
      expect(podStyle('starting')?.get('background')).toContain('repeating-linear-gradient')
      expect([podStyle('notReady')?.get('background'), podStyle('notReady')?.has('border')]).toEqual(['var(--color-block)', false]) // 테두리는 .pod 의 실선 그대로
      expect(podStyle('terminating')?.get('border')).toContain('dashed')
      expect(podStyle('terminating')?.get('background')).toBe('var(--color-pod-gone)')
      expect(ratio('--color-pod-gone-line', '--color-pod-gone')).toBeGreaterThanOrEqual(3)
      expect(ratio('--color-pod-gone', '--color-warn-fill')).toBeGreaterThanOrEqual(1.4) // 둘 다 점선이라 회색조에서는 면이 가른다
    })

    it('색을 못 봐도 진하기로 갈린다: 다른 것은 흰 면에서 보이되 고른 것의 먹·빨강·주황보다 옅고 노드 상자의 테두리보다도 옅다', () => {
      const faint = ratio('--color-pod-other', '--color-block')
      expect(faint).toBeGreaterThanOrEqual(2.5)
      for (const strong of ['--color-ink', '--color-down', '--color-warn', '--color-edge']) expect(ratio(strong, '--color-pod-other')).toBeGreaterThanOrEqual(1.5)
      expect(ratio('--color-ink', '--color-pod-other')).toBeGreaterThanOrEqual(3)
      expect(faint).toBeLessThan(ratio('--color-edge', '--color-block'))
    })
  })

  describe('SPEC-012 노드의 막대와 가용 영역 묶음', () => {
    const styleOf = (name: string) => rules(clusterStyles).find(({ selector }) => selector === name)?.body

    it('막대의 채움은 빈 자리와 상자 양쪽에서 3:1 을 넘는다', () => {
      const [fill] = tokensIn(styleOf('.node-usage-fill')?.get('background'))
      const [track] = tokensIn(styleOf('.node-usage-track')?.get('background'))
      const [box] = tokensIn(styleOf('.cluster-box')?.get('background'))
      expect(ratio(fill, track)).toBeGreaterThanOrEqual(3)
      expect(ratio(fill, box)).toBeGreaterThanOrEqual(3)
    })

    it('묶음의 면 위에서 이름표(보조)는 4.5:1, 노드 상자의 선은 3:1 을 넘는다', () => {
      const [zone] = tokensIn(styleOf('.cluster-zone')?.get('background'))
      const [text] = tokensIn(styleOf('.cluster')?.get('color'))
      const line = tokensIn(styleOf('.cluster-box')?.get('border')).find((name) => name.startsWith('--color-')) ?? ''
      expect(ratio(text, zone)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(line, zone)).toBeGreaterThanOrEqual(3)
    })
  })

  describe('SPEC-009 빠르게 고치기', () => {
    it('AC-6 종류 단추의 숫자는 캔버스 밖 글자 크기이고, 색을 따로 정하지 않아 단추의 상태마다 4.5:1 을 넘는다', () => {
      const digit = rules(paletteStyles).find(({ selector }) => selector === '.kind-button-digit')
      expect(tokensIn(digit?.body.get('font-size'))).toEqual(['--text-sm'])
      expect(digit?.body.has('color')).toBe(false)

      // 꺼진 단추는 대비를 재지 않는다(되돌리기·다시 하기와 같다)
      const states = rules(paletteStyles).filter(({ selector, body }) => /^\.kind-button(:(?!disabled)|\[|$)/.test(selector) && body.has('color'))
      expect(states.map(({ selector }) => selector)).toEqual(['.kind-button', '.kind-button:hover', '.kind-button:active', ".kind-button[data-dragging='true']"])
      for (const { body } of states) {
        const [text] = tokensIn(body.get('color'))
        const [surface = '--color-block'] = tokensIn(body.get('background'))
        expect(ratio(text, surface)).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('AC-28 단축키 목록의 글자는 창의 면에서 4.5:1, 키의 테두리는 3:1 을 넘는다', () => {
      const colors = [...new Set(rules(shortcutStyles).flatMap(({ body }) => tokensIn(body.get('color'))))]
      const key = rules(shortcutStyles).find(({ selector }) => selector === '.shortcut-key')
      const border = tokensIn(key?.body.get('border')).find((name) => name.startsWith('--color-')) ?? ''

      expect(colors.sort()).toEqual(['--color-ink', '--color-ink-sub'])
      for (const color of colors) expect(ratio(color, '--color-block')).toBeGreaterThanOrEqual(4.5)
      expect(ratio(border, '--color-block')).toBeGreaterThanOrEqual(3)
    })

    describe('AC-9 고르는 네모', () => {
      const box = rules(canvasStyles).find(({ selector }) => selector === '.react-flow__selection')
      const line = tokensIn(box?.body.get('border')).find((name) => name.startsWith('--color-')) ?? ''
      const [fill] = tokensIn(box?.body.get('background'))

      const under = (name: string) => veiled(fill, name)

      it.each(['--color-canvas', '--color-block'])('선은 %s 과 그 위에 막을 깐 면 양쪽에서 3:1 을 넘는다', (surface) => {
        expect(ratio(line, surface)).toBeGreaterThanOrEqual(3)
        expect(contrast(tokenValue(sheet, line), under(surface))).toBeGreaterThanOrEqual(3)
      })

      it.each([
        ['--color-ink-sub', '--color-canvas'],
        ['--color-ink-sub', '--color-block'],
        ['--color-ink', '--color-block'],
      ])('막에 덮인 글자 %s 는 %s 위에서 여전히 4.5:1 을 넘는다', (text, surface) => {
        expect(contrast(under(text), under(surface))).toBeGreaterThanOrEqual(4.5)
      })

      it('React Flow 가 그리는 고른 무리의 상자는 숨긴다(같이 옮기기는 우리 명령으로)', () => {
        const group = rules(canvasStyles).find(({ selector }) => selector === '.react-flow__nodesselection')
        expect(group?.body.get('display')).toBe('none')
      })
    })
  })

  describe('SPEC-011 알아보기 창', () => {
    it('글자는 놓이는 면(흰 면·올린 면·고른 항목의 먹 면)에서 4.5:1 을 넘는다', () => {
      const inked = rules(learnStyles).filter(({ body }) => body.has('color'))
      expect([...new Set(inked.flatMap(({ body }) => tokensIn(body.get('color'))))].sort()).toEqual(['--color-block', '--color-ink', '--color-ink-sub'])
      for (const { body } of inked) {
        const [text] = tokensIn(body.get('color'))
        const [surface = '--color-block'] = tokensIn(body.get('background'))
        expect(ratio(text, surface)).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('"이 앱에서는" 칸은 면뿐 아니라 3:1 을 넘는 왼쪽 선으로 갈린다', () => {
      const here = rules(learnStyles).find(({ selector }) => selector === ".learn-entry [data-field='here']")
      const line = tokensIn(here?.body.get('border-left')).find((name) => name.startsWith('--color-')) ?? ''
      const [surface] = tokensIn(here?.body.get('background'))
      expect(ratio(line, surface)).toBeGreaterThanOrEqual(3)
      expect(ratio(line, '--color-block')).toBeGreaterThanOrEqual(3)
    })
  })

  describe('SPEC-013 비용 보기', () => {
    it('단추와 내역의 글자는 흰 면에서 4.5:1, 몫의 막대는 빈 자리와 3:1 을 넘는다', () => {
      const colors = [...new Set(rules(costStyles).flatMap(({ body }) => tokensIn(body.get('color'))))]
      expect(colors.sort()).toEqual(['--color-ink', '--color-ink-sub'])
      for (const color of colors) expect(ratio(color, '--color-block')).toBeGreaterThanOrEqual(4.5)

      const surfaceOf = (selector: string) => tokensIn(rules(costStyles).find((rule) => rule.selector === selector)?.body.get('background'))[0]
      expect(ratio(surfaceOf('.cost-share-fill'), surfaceOf('.cost-share'))).toBeGreaterThanOrEqual(3)
    })
  })

  describe('SPEC-014 뜬 화면 틀', () => {
    it('안쪽 영역을 구하는 값은 모두 px 이다(JS 가 토큰에서 바로 읽는다)', () => {
      for (const name of ['--piece-edge', '--piece-gap', '--piece-h', '--rail-w', '--card-w', '--sheet-graph-h']) expect(tokenValue(sheet, name)).toMatch(/^\d+px$/)
      expect(pixels('--piece-edge')).toBe(16)
      expect(pixels('--card-w')).toBe(288)
    })

    it('가로 조각에는 누르는 곳(--touch-min)이, 그래프 판에는 그래프(--graph-h)와 여백이 든다', () => {
      const border = pixels('--border-w-thin') * 2
      expect(pixels('--piece-h') - border).toBeGreaterThanOrEqual(pixels('--touch-min'))
      expect(pixels('--sheet-graph-h')).toBe(pixels('--graph-h') + pixels('--space-gutter') * 2 + border)
    })

    it('조각 · 카드 · 판의 면 · 테두리 · 모서리 · 그림자는 하나이고 떠 있는 것의 토큰이다', () => {
      const surface = rules(floatingStyles).filter(({ body }) => body.has('box-shadow'))
      expect(surface.map(({ selector }) => selector.split(/,\s*/))).toEqual([['.piece', '.card', '.sheet']])
      const [{ body }] = surface
      expect(['background', 'border', 'border-radius', 'box-shadow'].map((property) => body.get(property))).toEqual([
        'var(--color-block)',
        'var(--border-w-thin) solid var(--color-line)',
        'var(--radius-md)',
        'var(--shadow-float)',
      ])
    })
  })

  describe('SPEC-017 안쪽 그림', () => {
    const facesOf = (name: string) => ['top', 'left', 'right'].map((face) => `--color-${name}-${face}`)
    const brightness = (name: string) => ratio(name, '--color-ink')

    it('높이를 정하는 값(src/inside/insideSize)은 토큰과 같다', () => {
      expect([pixels('--inside-plate-h'), pixels('--inside-pod-h'), pixels('--inside-pending-lift'), pixels('--inside-bar-h')]).toEqual([PLATE_H, POD.h, PENDING_LIFT, BAR_H])
      expect(Number(tokenValue(sheet, '--inside-plate-low'))).toBe(PLATE_LOW_H / PLATE_H)
    })

    it.each(['plate', 'pod', 'pod-other', 'pod-down'])('%s 의 면 셋은 윗면 · 왼쪽 · 오른쪽 차례로 어두워지고, 이웃한 면이 밝기로 갈린다', (name) => {
      const [top, left, right] = facesOf(name)
      for (const [bright, dark] of [[top, left], [left, right]]) {
        expect(brightness(bright)).toBeGreaterThan(brightness(dark))
        expect(ratio(bright, dark)).toBeGreaterThanOrEqual(1.2)
      }
    })

    it('진한 파드는 판과 옅은 파드의 윗면에서 3:1 을 넘어, 색을 못 봐도 어느 것이 고른 것인지 갈린다', () => {
      for (const face of facesOf('pod')) {
        expect(ratio(face, '--color-plate-top')).toBeGreaterThanOrEqual(3)
        expect(ratio(face, '--color-pod-other-top')).toBeGreaterThanOrEqual(3)
      }
    })

    it('SPEC-022 AC-11 지워지는 파드의 면은 회색조에서도 빈 흰 상자와 1.4:1 넘게 다르고, 점선 윤곽은 진한 것이 그 면과 판에서, 옅은 것이 판에서 3:1 을 넘는다', () => {
      expect(ratio('--color-pod-gone', '--color-plate-top')).toBeGreaterThanOrEqual(1.4)
      for (const [line, face] of [['--color-pod-gone-line', '--color-pod-gone'], ['--color-pod-gone-line', '--color-plate-top'], ['--color-edge', '--color-plate-top']]) expect(ratio(line, face)).toBeGreaterThanOrEqual(3)
      const css = withoutComments(readFileSync(new URL('../inside/Inside.css', import.meta.url), 'utf8'))
      expect(css).toMatch(/\[data-pod='terminating'\]\) path \{\s*stroke-dasharray: var\(--inside-dash\)/)
    })

    it('AC-12 AC-15 떠 있는 상자의 빨간 윤곽과 무너진 파드의 면 셋은 판과 바닥에서 3:1 을 넘고, 옆면 막대의 찬 것은 빈 자리와 3:1 로 갈린다', () => {
      for (const red of ['--color-down', '--color-pod-down-line', ...facesOf('pod-down')]) {
        expect(ratio(red, '--color-plate-top')).toBeGreaterThanOrEqual(3)
        expect(ratio(red, '--color-canvas')).toBeGreaterThanOrEqual(3)
      }
      expect(ratio('--color-ink', '--color-plate-bar')).toBeGreaterThanOrEqual(3)
    })

    it('AC-18 움직임의 시간은 토큰 둘뿐이고(찬 높이 150ms, 내려앉음 · 차오름 200ms), 동작 줄이기를 켜면 모두 0 이다', () => {
      const css = withoutComments(readFileSync(new URL('../inside/Inside.css', import.meta.url), 'utf8'))
      const times = [...css.matchAll(/(?:animation|transition)[\w-]*:([^;]+);/g)].map(([, value]) => value).filter((value) => /\d|var/.test(value))
      expect(times.length).toBeGreaterThan(0)
      for (const time of times) expect(time).toMatch(/var\(--motion-(fill|settle)\)/)
      expect(css).not.toMatch(/\d+m?s\b/)
      expect(['--motion-fill', '--motion-settle'].map((name) => [sheet.base.get(name), sheet.reducedMotion.get(name)])).toEqual([['150ms', '0ms'], ['200ms', '0ms']])
    })

    it('AC-6 층이 바뀌는 시간은 300ms 이고 동작 줄이기를 켜면 0 이다', () => {
      expect([sheet.base.get('--motion-layer'), sheet.reducedMotion.get('--motion-layer')]).toEqual(['300ms', '0ms'])
    })

    it('찬 높이의 전환은 맨 바깥 하나에만 건다: 파드의 면마다 걸면 프레임을 놓친다', () => {
      const css = withoutComments(readFileSync(new URL('../inside/Inside.css', import.meta.url), 'utf8'))
      const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => body.includes('transition')).map(([, selector]) => selector.trim())
      expect(rules).toEqual(['.inside'])
    })

    it('윤곽(먹 · 회색)은 판과 바닥에서 3:1, 옆면의 노드 이름은 4.5:1 을 넘는다', () => {
      for (const line of ['--color-ink', '--color-edge']) {
        expect(ratio(line, '--color-plate-top')).toBeGreaterThanOrEqual(3)
        expect(ratio(line, '--color-inside-band')).toBeGreaterThanOrEqual(3)
      }
      expect(ratio('--color-ink', '--color-plate-left')).toBeGreaterThanOrEqual(4.5)
      expect(ratio('--color-ink', '--color-inside-band')).toBeGreaterThanOrEqual(4.5)
    })
  })

  it('SPEC-016 정리의 띄움(src/edit/tidy)은 토큰과 같다', () => {
    const tokens = ['--tidy-gap-x', '--tidy-gap-y', '--tidy-row', '--tidy-column', '--tidy-aside', '--tidy-region-gap', '--tidy-outside-gap'].map(pixels)
    expect(tokens).toEqual([TIDY_GAP.x, TIDY_GAP.y, TIDY_ROW, TIDY_COLUMN, TIDY_ASIDE, TIDY_REGION_GAP, TIDY_OUTSIDE_GAP])
  })

  describe('SPEC-010 클러스터 틀', () => {
    it('네모를 구하는 값(src/frames/frameRect)은 토큰과 같고, 배지의 자리는 배지와 띄움이 든다', () => {
      expect([pixels('--frame-pad'), pixels('--frame-head-h'), pixels('--text-canvas-sub')]).toEqual([FRAME_PAD, FRAME_HEAD_H, LABEL_TEXT])
      expect(BADGE_SPACE).toBeGreaterThanOrEqual(pixels('--badge-h') + pixels('--space-stack-tight'))
    })

    it('영역 띠에 드는 네모를 세는 값(src/canvas/zoneNodes)은 토큰과 같다(SPEC-016)', () => {
      expect(['--zone-node', '--gauge-cell-gap', '--space-stack'].map(pixels)).toEqual([ZONE_NODE, ZONE_NODE_GAP, ZONE_GAP])
      expect(pixels('--space-stack') + pixels('--space-stack-tight')).toBe(ZONE_EDGE)
    })

    it('Service 이름표의 상자를 구하는 값(src/frames/connectionLine · servicePlace)은 토큰과 같고, 높이는 글자 두 줄이다', () => {
      const tokens = ['--edge-gap', '--edge-port-shift', '--service-gap', '--service-rise', '--service-arrow'].map(pixels)
      expect(tokens).toEqual([EDGE_GAP, EDGE_PORT_SHIFT, SERVICE_GAP, SERVICE_RISE, SERVICE_ARROW])
      expect(SERVICE_SIZE.height).toBeCloseTo(2 * pixels('--text-canvas-note') * Number(tokenValue(sheet, '--leading-tight')))
    })

    it('넘침 이름표의 상자(src/canvas/overflowPlace)는 글자 두 줄 높이다(SPEC-015)', () => {
      expect(ROAD_LABEL_SIZE.height).toBeCloseTo(2 * pixels('--text-canvas-note') * Number(tokenValue(sheet, '--leading-tight')))
    })

    it('Service 이름표는 가장 굵은 길과 그것을 고른 테두리를 덮지 않는다(SPEC-015)', () => {
      expect(pixels('--service-gap')).toBeGreaterThanOrEqual(MAX_ROAD_WIDTH / 2 + pixels('--select-ring-w'))
    })

    it('AC-14 평소와 고른 틀의 선은 바닥과 틀의 안에서 3:1, 머리의 글자는 틀의 안에서 4.5:1 을 넘는다', () => {
      const inside = veiled('--color-frame', '--color-canvas')
      const lines = rules(frameStyles).filter(({ selector }) => selector.startsWith('.cluster-frame') && !selector.includes('head'))
      const colors = lines.flatMap(({ body }) => tokensIn(body.get('border'))).filter((name) => name.startsWith('--color-'))
      expect(colors).toEqual(['--color-edge', '--color-selected'])
      for (const color of colors) {
        expect(ratio(color, '--color-canvas')).toBeGreaterThanOrEqual(3)
        expect(contrast(tokenValue(sheet, color), inside)).toBeGreaterThanOrEqual(3)
      }

      const texts = [...new Set(rules(frameStyles).flatMap(({ body }) => tokensIn(body.get('color'))))]
      expect(texts.sort()).toEqual(['--color-ink', '--color-ink-sub'])
      for (const text of texts) expect(contrast(tokenValue(sheet, text), inside)).toBeGreaterThanOrEqual(4.5)
    })

    it('AC-17 고른 틀의 선은 고른 블록의 링과 같은 굵기의 실선이라 색을 못 봐도 갈린다', () => {
      const selected = rules(frameStyles).find(({ selector }) => selector === ".cluster-frame[data-selected='true']::before")
      expect(selected?.body.get('border')).toBe('var(--select-ring-w) solid var(--color-selected)')
    })
  })

  describe('SPEC-016 구성도 틀', () => {
    const subnet = () => veiled('--color-subnet', '--color-canvas')

    it('선은 바닥과 서브넷의 면에서 3:1, 이름표는 두 면에서 4.5:1 을 넘는다', () => {
      const used = (styles: string, property: string) => [...new Set(rules(styles).flatMap(({ body }) => tokensIn(body.get(property))))]
      expect(used(diagramStyles, 'stroke')).toEqual(['--color-edge', '--color-selected', '--color-down', '--color-home']) // 고른 리전(SPEC-018), 장애 중인 리전(SPEC-020), 끄는 동안 들 틀
      expect(used(frameWordStyles, 'color')).toEqual(['--color-ink-sub', '--color-ink']) // 올리면 먹
      for (const ground of [tokenValue(sheet, '--color-canvas'), subnet()]) {
        expect(contrast(tokenValue(sheet, '--color-edge'), ground)).toBeGreaterThanOrEqual(3)
        expect(contrast(tokenValue(sheet, '--color-selected'), ground)).toBeGreaterThanOrEqual(3)
        expect(contrast(tokenValue(sheet, '--color-home'), ground)).toBeGreaterThanOrEqual(3)
        expect(contrast(tokenValue(sheet, '--color-ink-sub'), ground)).toBeGreaterThanOrEqual(4.5)
      }
      expect(used(diagramStyles, 'color')).toEqual(['--color-down-ink']) // 장애 중인 리전의 이름표. 서브넷의 면은 지나지 않는다
      expect(ratio('--color-down', '--color-canvas')).toBeGreaterThanOrEqual(3)
      expect(ratio('--color-down-ink', '--color-canvas')).toBeGreaterThanOrEqual(4.5)
    })

    it('서브넷의 면 위에서 길이 바닥 위에서보다 묻히지 않는다', () => {
      const road = tokenValue(sheet, '--color-road')
      expect(contrast(road, subnet())).toBeGreaterThan(contrast(road, tokenValue(sheet, '--color-canvas')))
    })

    it('SPEC-015 바꾼 흔적의 점선 테두리는 바닥 · 서브넷의 면 · 길 위에서 모두 3:1 을 넘고, 이름표는 바닥 위에서 4.5:1 을 넘는다', () => {
      const used = (property: string) => [...new Set(rules(traceStyles).flatMap(({ body }) => tokensIn(body.get(property))))]
      expect(used('stroke')).toEqual(['--color-trace'])
      for (const ground of [tokenValue(sheet, '--color-canvas'), subnet(), tokenValue(sheet, '--color-road')]) {
        expect(contrast(tokenValue(sheet, '--color-trace'), ground)).toBeGreaterThanOrEqual(3)
      }
      expect(used('color')).toEqual(['--color-ink'])
      expect(ratio('--color-ink', '--color-canvas')).toBeGreaterThanOrEqual(4.5)
    })

    it('색을 쓰지 않는다: 리전의 긴 점선만 끊기고(고르면 실선, SPEC-018), 서브넷만 면이 있다', () => {
      const having = (property: string) => rules(diagramStyles).filter(({ body }) => body.has(property)).map(({ selector }) => selector)
      expect(having('stroke-dasharray')).toEqual([".diagram-frame[data-kind='region'] .diagram-frame-line rect", '.diagram-frame[data-selected] .diagram-frame-line rect'])
      expect(having('background')).toEqual([".diagram-frame:is([data-kind='public'], [data-kind='private'], [data-kind='data'])"])
    })
  })

  it('SPEC-015 흐르지 않던 길의 전의 굵기(src/canvas/RoadTrace)는 가는 선의 굵기다', () => {
    expect(THIN_WIDTH).toBe(pixels('--edge-w'))
  })

  it('SPEC-003 화면 틀: 놓기 줄 폭 64px', () => {
    expect(pixels('--rail-w')).toBe(64)
  })

  it('SPEC-003 겹침을 재는 블록 크기(src/edit 의 값)는 토큰 --block-w·--block-h 와 같다', () => {
    expect({ width: pixels('--block-w'), height: pixels('--block-h') }).toEqual(BLOCK_SIZE)
  })

  it('SPEC-003 흐려진 블록의 투명도는 0 과 1 사이다', () => {
    const dimmed = Number(tokenValue(sheet, '--opacity-dimmed'))
    expect(dimmed).toBeGreaterThan(0)
    expect(dimmed).toBeLessThan(1)
  })

  it('SPEC-015 AC-5 누르는 자리는 가장 가는 선에서도 폭 16px 이상이고, AC-6 동작 줄이기에서는 굵기가 바로 바뀐다', () => {
    expect(pixels('--edge-w') + 2 * pixels('--road-reach')).toBeGreaterThanOrEqual(16)
    expect(tokenValue(sheet, '--motion-road')).toBe('150ms')
    expect(sheet.reducedMotion.get('--motion-road')).toBe('0ms')
  })

  it('SPEC-003 붙는 자리는 올리면(--connect-point-hot) 평소(--connect-point)보다 크다', () => {
    expect(pixels('--connect-point')).toBeLessThan(pixels('--connect-point-hot'))
  })

  it('상태 테두리는 평소 < 아슬아슬·따라 무너짐 < 원인 순서로 굵어진다', () => {
    expect(pixels('--border-w-thin')).toBeLessThan(pixels('--border-w-warn'))
    expect(pixels('--border-w-warn')).toBeLessThan(pixels('--border-w-down'))
  })

  it('SPEC-002 AC-11 무너진 요소로 가는 점(--dot-r-hot)은 평소 점(--dot-r)보다 크다', () => {
    expect(pixels('--dot-r')).toBeLessThan(pixels('--dot-r-hot'))
  })

  it('조작 줄의 단추·슬라이더 높이(--control-h)는 손가락 하나(--touch-min, 44px) 이상이다', () => {
    expect(pixels('--touch-min')).toBeGreaterThanOrEqual(44)
    expect(pixels('--control-h')).toBeGreaterThanOrEqual(pixels('--touch-min'))
  })

  it('동작 줄이기를 켜면 올리면 뜨는 정보가 바로 나타나고 사라진다(--motion-fast 0)', () => {
    expect(sheet.reducedMotion.get('--motion-fast')).toBe('0ms')
  })

  it('docs/design.md 에 적힌 이 앱의 토큰이 tokens.css 에 모두 있다', () => {
    // 개인 디자인 시스템의 이름(--ds-)과 시안의 이름(--c-)은 이 앱 토큰이 아니다
    const documented = [...new Set([...designDoc.matchAll(/`(--[a-z][\w-]*)`/g)].map(([, name]) => name))].filter(
      (name) => !name.startsWith('--ds-') && !name.startsWith('--c-'),
    )

    expect(documented.length).toBeGreaterThan(0)
    expect(documented.filter((name) => !sheet.base.has(name))).toEqual([])
  })

  describe('값은 토큰 파일에만 있다', () => {
    it('src 아래에 토큰 파일 말고 CSS 가 있다(이 검사가 빈 검사가 아니다)', () => {
      expect(styleFiles.length).toBeGreaterThan(0)
    })

    it.each(styleFiles)('%s 에 색·길이·글자 두께 값을 직접 쓰지 않는다', (path) => {
      const code = withoutComments(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
      const literals = [
        ...code.matchAll(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\b\d+(?:\.\d+)?(?:px|rem|em|ms|s)\b|font-weight:\s*\d/gi),
      ].map(([found]) => found)

      expect(literals).toEqual([])
    })
  })
})
