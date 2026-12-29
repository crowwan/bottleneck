import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { SEEN_VERSION_KEY } from './release/seen'
import { APP_VERSION, releaseVersionOf } from './release/version'
import { overlaps } from './edit/footprint'
import type { Architecture } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { EXAMPLES, exampleById } from './sim/examples'
import { createElement, PRODUCTS, seoulOnly } from './sim/products'
import { OLD_LIFECYCLE, compute, connect, HUNDRED, source } from './sim/testing'
import { createNoticeStore, NOTICE_MS, type NoticeStore } from './notice/noticeStore'
import type { Timer } from './timer'
import {
  manualFrames,
  manualPageHide,
  manualScreenWidth,
  manualTimer,
  manualVisibility,
  type ManualFrames,
  type ManualPageHide,
  type ManualScreenWidth,
  type ManualVisibility,
} from './test/frames'
import { graphButton, noticeRegion, openGraph, openGroup, openTraffic, queryCard } from './test/frame'
import { failingStorage, memoryStorage } from './test/storage'
import { SAVE_DELAY_MS } from './workspace/deferredSaver'
import { documentFromExample } from './workspace/document'
import { CURRENT_KEY, KEPT_KEY, loadWorkspace, type KeyValueStorage } from './workspace/storage'

// 처음 방문에 열리는 문서(손대지 않은 "큐로 나눈 비동기 작업")
const FIRST_VISIT = documentFromExample(exampleById('asyncQueue'))

// 지금 버전을 이미 본 브라우저. 저장된 것만 넣으면 v0.1 을 쓰던 사람으로 쳐 새 버전 알림이 뜬다(SPEC-007)
const SEEN_CURRENT = { [SEEN_VERSION_KEY]: releaseVersionOf(APP_VERSION) }

type RenderOptions = {
  // 처음 문서의 아키텍처(이름은 기준 예시의 이름). 넘기면 저장소를 읽지 않고 이것으로 연다
  architecture?: Architecture
  visibility?: ManualVisibility
  screenWidth?: ManualScreenWidth
  notices?: NoticeStore
  // 브라우저 저장소. 없으면 테스트마다 빈 메모리 저장소(실제 localStorage 에 쓰지 않는다)
  storage?: KeyValueStorage | null
  timer?: Timer
  pageHide?: ManualPageHide
}

// 앱을 넣어 주는 프레임으로 연다. 첫 프레임은 시작 시각만 잡는다. 화면은 넓은 화면(760 이상)이 기본이다
function renderApp(props: RenderOptions = {}): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={props.architecture && { ...FIRST_VISIT, architecture: props.architecture }}
      frames={frames}
      visibility={props.visibility ?? manualVisibility()}
      screenWidth={props.screenWidth ?? manualScreenWidth(true)}
      notices={props.notices}
      storage={props.storage === undefined ? memoryStorage() : props.storage}
      timer={props.timer ?? manualTimer()}
      pageHide={props.pageHide ?? manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return frames
}

// 계산의 시각으로 seconds 초가 지나도록 프레임을 넣는다. 한 프레임은 걸음 상한 안쪽(16배에서 37.5ms = 12걸음)
function runFor(frames: ManualFrames, seconds: number, speed: number): void {
  const frameMs = 37.5
  const count = Math.ceil((seconds * 1000) / speed / frameMs)
  act(() => {
    for (let frame = 0; frame < count; frame += 1) frames.advance(frameMs)
  })
}

function elapsed(): HTMLElement {
  return screen.getByRole('timer', { name: '지난 시간' })
}

function slider(): HTMLElement {
  return screen.getByRole('slider', { name: '사용자 트래픽' })
}

function trafficInput(): HTMLElement {
  return screen.getByRole('textbox', { name: '사용자 초당 요청 수' })
}

// 슬라이더를 끌어 값을 바꾼다(브라우저의 input 이벤트와 같다)
function slideTo(value: number): void {
  fireEvent.change(slider(), { target: { value: String(value) } })
}

// 숫자 칸에 글자를 넣는다. Enter 를 누르거나 칸을 떠나야 반영된다
function typeTraffic(text: string): void {
  fireEvent.change(trafficInput(), { target: { value: text } })
}

function chooseSpeed(label: '1배' | '4배' | '16배'): void {
  fireEvent.click(screen.getByRole('radio', { name: label }))
}

// 위 줄의 요약 한 칸(이름 + 값)
function summaryItem(label: string): HTMLElement {
  const item = within(screen.getByRole('banner')).getByText(label).parentElement
  if (!item) throw new Error(`위 줄에 ${label} 칸이 없다`)
  return item
}

// 요약 조각의 답(SPEC-014): 먼저 무너진 곳, 없으면 "모두 버팀"
function answer(): HTMLElement {
  return within(screen.getByRole('banner')).getByRole('status')
}

// 올리면 뜨는 정보의 "쌓임"(블록에는 얼마나 찼나 하나만 있다, SPEC-016)
function piled(name: string): number {
  const target = screen.getByRole('group', { name: new RegExp(`^${name},`) })
  fireEvent.pointerEnter(target)
  const value = within(screen.getByRole('tooltip')).getByText('쌓임').nextElementSibling?.textContent ?? ''
  fireEvent.pointerLeave(target)
  return Number(value.replace(/[건,]/g, ''))
}

function blockNames(): Array<string | null> {
  const canvas = screen.getByRole('region', { name: '캔버스' })
  return within(canvas)
    .getAllByRole('group')
    .map((block) => block.getAttribute('aria-label'))
}

// 기준 예시에서 연결 하나의 뒤를 없는 요소로, 다른 하나를 자기 자신으로 바꾼 고장 난 아키텍처
const BROKEN: Architecture = {
  duration: 300,
  regions: seoulOnly(),
  elements: BASELINE_ARCHITECTURE.elements,
  connections: BASELINE_ARCHITECTURE.connections.map((connection) => {
    if (connection.id === 'c1') return { ...connection, to: 'nowhere' }
    if (connection.id === 'c4') return { ...connection, to: connection.from }
    return connection
  }),
}

describe('SPEC-002 흐름 보기 — 첫 화면', () => {
  it('위 줄에 앱 이름 "bottleneck" 과 아키텍처 이름(처음 방문은 "큐로 나눈 비동기 작업")이 보인다', () => {
    renderApp()
    const top = screen.getByRole('banner')

    expect(within(top).getByRole('heading', { level: 1, name: 'bottleneck' })).toBeInTheDocument()
    expect(within(top).getByText('큐로 나눈 비동기 작업')).toBeInTheDocument()
  })

  it('AC-1 앱을 열면 기준 예시의 요소 여덟 개가 이름표와 함께 보인다', () => {
    renderApp()
    const canvas = screen.getByRole('region', { name: '캔버스' })

    expect(within(canvas).getAllByRole('group')).toHaveLength(8)
    for (const name of ['사용자', 'ALB', 'API 서버', '캐시', 'DB', '큐', '작업 처리', '외부 AI API']) {
      expect(within(canvas).getByText(name)).toHaveClass('element-block-name')
    }
  })

  it('AC-1 아래 조작 줄의 지난 시간은 0:00 에서 시작해, 누르지 않아도 프레임이 지나면 올라간다', () => {
    const frames = renderApp()
    const elapsed = screen.getByRole('timer', { name: '지난 시간' })
    expect(elapsed).toHaveTextContent('0:00')

    // 초당 60프레임으로 실제 시간 1초
    act(() => {
      for (let frame = 0; frame < 60; frame += 1) frames.advance(1000 / 60)
    })

    expect(elapsed).toHaveTextContent('0:01')
    expect(within(screen.getByRole('contentinfo')).getByRole('timer', { name: '지난 시간' })).toBe(elapsed)
  })

  it('AC-5 계산이 돌면 블록의 숫자가 계산 결과로 바뀐다(초당 500, 모두 괜찮음)', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)

    expect(blockNames()).toEqual([
      '사용자, 괜찮음, 초당 500',
      'ALB, 괜찮음, 사용률 10%',
      'API 서버, 괜찮음, 사용률 27%',
      '캐시, 괜찮음, 사용률 3%',
      'DB, 괜찮음, 사용률 38%',
      '큐, 괜찮음, 대기 0%',
      '작업 처리, 괜찮음, 사용률 67%',
      '외부 AI API, 괜찮음, 사용률 33%',
    ])
    const alb = screen.getByRole('group', { name: /^ALB,/ })
    expect(within(alb).getByText('10%')).toBeVisible()
  })

  it('AC-2 연결 일곱 개가 그려지고, 호출은 실선·넣기와 꺼내기는 점선 모양으로 갈린다', () => {
    renderApp()
    const canvas = screen.getByRole('region', { name: '캔버스' })

    expect(within(canvas).getAllByRole('img', { name: /^(호출|넣기|꺼내기):/ }).map((edge) => edge.getAttribute('aria-label'))).toEqual([
      '호출: 사용자에서 ALB까지',
      '호출: ALB에서 API 서버까지',
      '호출: API 서버에서 캐시까지',
      '호출: 캐시에서 DB까지',
      '넣기: API 서버에서 큐까지',
      '꺼내기: 큐에서 작업 처리까지',
      '호출: 작업 처리에서 외부 AI API까지',
    ])
    // 선 모양(실선·점선)을 정하는 방식 표시는 글자로 드러나지 않는 상태라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외).
    // 실제 점선으로 그려지는지는 e2e/canvas.spec.ts 가 브라우저에서 본다
    const lines = within(canvas).getAllByTestId('connection')

    expect(lines.map((line) => line.dataset.mode)).toEqual(['call', 'call', 'call', 'call', 'enqueue', 'dequeue', 'call'])
    for (const line of lines) expect(line).toHaveAttribute('marker-end', 'url(#connection-arrow)')
  })

  it('AC-3 "전체 보기" 단추가 있다', () => {
    renderApp()

    expect(screen.getByRole('button', { name: '전체 보기' })).toBeInTheDocument()
  })

  it('AC-4 요소 블록만 포커스를 받고, 캔버스가 블록을 감싸며 포커스를 한 번 더 받지 않는다', () => {
    renderApp()
    const canvas = screen.getByRole('region', { name: '캔버스' })

    for (const block of within(canvas).getAllByRole('group')) {
      expect(block).toHaveAttribute('tabindex', '0')
      // 캔버스 자신은 tabindex -1(지운 뒤 포커스를 받는 자리, SPEC-003 #62)이라 탭 순서에 들지 않는다
      expect(block.parentElement?.closest('[tabindex]:not([tabindex="-1"])')).toBeNull()
    }
    expect(canvas).toHaveAttribute('tabindex', '-1')
  })
})

describe('SPEC-002 흐름 보기 — 위 줄', () => {
  it('AC-13 위 줄 오른쪽에 응답 시간, 오류율, 먼저 무너진 곳이 계산 결과대로 보인다(초당 500: 68ms, 0%, 모두 버팀)', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)

    expect(summaryItem('응답 시간')).toHaveTextContent('응답 시간 68ms')
    expect(summaryItem('오류율')).toHaveTextContent('오류율 0%')
    expect(answer()).toHaveTextContent('모두 버팀')
  })

  it('AC-8 슬라이더로 초당 1,500 으로 올리고 기다리면 DB 에 "먼저 무너짐", API 서버에 "따라 무너짐", 위 줄의 먼저 무너진 곳이 빨간 "DB" 가 된다', () => {
    const frames = renderApp()
    slideTo(1500)
    chooseSpeed('16배')
    runFor(frames, 60, 16)

    expect(screen.getByRole('group', { name: /^DB, 먼저 무너짐,/ })).toHaveAttribute('data-state', 'down')
    expect(screen.getByRole('group', { name: /^API 서버, 따라 무너짐,/ })).toHaveAttribute('data-state', 'follow')
    expect(answer()).toHaveTextContent('먼저 무너진 곳 DB')
    expect(answer()).toHaveAttribute('data-down', 'true')
    expect(summaryItem('응답 시간')).toHaveTextContent('응답 시간 3.0초')
    expect(summaryItem('오류율')).toHaveTextContent('오류율 11%')
  })

  it('AC-9 슬라이더로 초당 1,000 으로 올리고 기다리면 큐에 "쌓이는 중", 작업 처리에 "밀림" 이 붙고 요약은 "모두 버팀" 이다', () => {
    const frames = renderApp()
    slideTo(1000)
    chooseSpeed('16배')
    runFor(frames, 60, 16)

    expect(screen.getByRole('group', { name: /^큐, 쌓이는 중,/ })).toHaveAttribute('data-state', 'warn')
    expect(screen.getByRole('group', { name: /^작업 처리, 밀림,/ })).toHaveAttribute('data-state', 'warn')
    expect(screen.queryByText(/무너짐/)).not.toBeInTheDocument()
    expect(answer()).toHaveTextContent('모두 버팀')
    expect(answer()).toHaveAttribute('data-down', 'false')
  })

  it('AC-13 스크린 리더는 먼저 무너진 곳만 읽는다: 알림 영역(status)에는 먼저 무너진 곳만 있고, 숫자가 바뀌어도 그 영역은 바뀌지 않는다', () => {
    const frames = renderApp()
    // 캔버스에는 알림 한 줄의 알림 영역이 따로 있다(SPEC-004)
    const status = answer()
    expect(status).toHaveTextContent(/^모두 버팀$/)
    expect(status).not.toContainElement(within(screen.getByRole('banner')).getByText('응답 시간'))
    expect(status).not.toContainElement(within(screen.getByRole('banner')).getByText('오류율'))
    // 위 줄에서 바뀌면 읽히는 영역은 이것 하나다(알림 영역은 역할이 아니라 속성이기도 해서 속성으로 찾는다)
    const live = screen.getByRole('banner').querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"], [role="timer"]')
    expect([...live]).toEqual([status])

    // 먼저 무너진 곳이 바뀌면 영역의 글자가 바뀐다(읽는다)
    slideTo(1500)
    chooseSpeed('16배')
    runFor(frames, 1, 16)
    expect(status).toHaveTextContent('먼저 무너진 곳 DB')
    const responseBefore = summaryItem('응답 시간').textContent

    // 그 뒤 응답 시간·오류율이 계속 바뀌는 동안 알림 영역의 DOM 은 한 번도 바뀌지 않는다(다시 읽지 않는다)
    const observer = new MutationObserver(() => undefined)
    observer.observe(status, { subtree: true, childList: true, characterData: true, attributes: true })
    runFor(frames, 30, 16)
    const mutations = observer.takeRecords()
    observer.disconnect()

    expect(summaryItem('응답 시간').textContent).not.toBe(responseBefore)
    expect(mutations).toEqual([])
  })
})

describe('SPEC-006 클러스터 펼쳐 보기 — 늘리는 동안의 표시', () => {
  it('AC-13 늘리는 중인 컴퓨트는 굵은 빨강 그대로이고 위 줄의 먼저 무너진 곳이다. 파드 최대에 걸려 배지가 바뀌어도 알림 영역은 다시 읽지 않는다', () => {
    // 1초마다 확인하고 3초 만에 뜬다. 1초에 파드 최대 2 가 되고, 4초에 둘 다 돌아 더 늘 것이 없다
    const api = compute('API 서버', {
      ...HUNDRED,
      autoscale: { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 2, targetUtilization: 0.7, interval: 1, startupTime: 3 },
    })
    const architecture: Architecture = { duration: 300, regions: seoulOnly(), elements: [source('사용자', 1000), api], connections: [connect('사용자', 'API 서버')] }
    const frames = renderApp({ architecture })
    runFor(frames, 2, 1)

    expect(screen.getByRole('group', { name: /^API 서버, 늘리는 중,/ })).toHaveAttribute('data-state', 'down')
    const status = within(screen.getByRole('banner')).getByRole('status')
    expect(status).toHaveTextContent('먼저 무너진 곳 API 서버')

    const observer = new MutationObserver(() => undefined)
    observer.observe(status, { subtree: true, childList: true, characterData: true, attributes: true })
    runFor(frames, 3, 1)
    const mutations = observer.takeRecords()
    observer.disconnect()

    expect(screen.getByRole('group', { name: /^API 서버, 먼저 무너짐,/ })).toHaveAttribute('data-state', 'down')
    expect(mutations).toEqual([])
  })
})

describe('SPEC-002 흐름 보기 — 아래 조작 줄의 트래픽', () => {
  it('AC-15 발생원마다 슬라이더가 있고 0 부터 처음 값의 4배(2,000)까지다. 눈금은 1 이라 숫자 칸의 어떤 정수도 그 자리에 그린다', () => {
    renderApp()
    const footer = screen.getByRole('contentinfo')

    expect(within(footer).getByRole('slider', { name: '사용자 트래픽' })).toBe(slider())
    expect(slider()).toHaveAttribute('min', '0')
    expect(slider()).toHaveAttribute('max', '2000')
    expect(slider()).toHaveAttribute('step', '1')
    expect(slider()).toHaveValue('500')
    expect(slider()).toHaveAttribute('aria-valuetext', '초당 500')
    expect(within(footer).getByRole('textbox', { name: '사용자 초당 요청 수' })).toHaveValue('500')
    expect(trafficInput()).toHaveAttribute('inputmode', 'numeric')
  })

  it('AC-15 슬라이더에서 화살표 키를 누르면 10 씩 움직이고 숫자 칸이 따라 바뀐다', () => {
    renderApp()

    fireEvent.keyDown(slider(), { key: 'ArrowRight' })
    expect(slider()).toHaveValue('510')
    expect(trafficInput()).toHaveValue('510')

    fireEvent.keyDown(slider(), { key: 'ArrowDown' })
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' })
    expect(slider()).toHaveValue('490')
  })

  it('슬라이더 길의 채운 쪽은 값 ÷ 끝이다(표준 모양을 끄고 그리므로 직접 넣는다)', () => {
    renderApp()
    expect(slider().style.getPropertyValue('--slider-fill')).toBe('0.25')

    slideTo(2000)
    expect(slider().style.getPropertyValue('--slider-fill')).toBe('1')
  })

  it('AC-15 숫자 칸에 10 의 배수가 아닌 값(1505)을 넣어도 슬라이더 값이 그대로 1505 다', () => {
    renderApp()
    typeTraffic('1505')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })

    expect(slider()).toHaveValue('1505')
    expect(slider()).toHaveAttribute('aria-valuetext', '초당 1,505')
  })

  it('AC-14 슬라이더를 움직이면 숫자 칸이 따라 바뀌고, 다음 걸음부터 새 값으로 계산되며 지난 시간은 이어진다', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)
    expect(elapsed()).toHaveTextContent('0:01')

    slideTo(1500)
    expect(trafficInput()).toHaveValue('1500')
    // 바꾼 순간에는 계산 결과(블록)가 아직 그대로다
    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 500')
    act(() => frames.advance(50))

    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 1,500')
    expect(elapsed()).toHaveTextContent('0:01')
  })

  it('SPEC-005 조작 줄의 값은 꼭대기이고, 바꿔도 발생원의 모양은 그대로다(블록은 그 시각의 양)', () => {
    const spike: Architecture = {
      ...BASELINE_ARCHITECTURE,
      elements: BASE_ELEMENTS.map((element) =>
        element.kind === 'source' ? { ...element, settings: { ...element.settings, shape: 'spike' } } : element,
      ),
    }
    const frames = renderApp({ architecture: spike })
    expect(slider()).toHaveValue('500')

    slideTo(1000)
    act(() => frames.advance(50))
    act(() => frames.advance(50))

    expect(trafficInput()).toHaveValue('1000')
    // 갑자기의 처음은 바닥(꼭대기의 25%)
    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 250')
  })

  it('AC-14 값을 바꿔도 대기열은 비지 않고 이어진다(초당 1,500 으로 쌓은 뒤 1,000 으로 내림)', () => {
    const frames = renderApp()
    slideTo(1500)
    chooseSpeed('16배')
    runFor(frames, 10, 16)
    const before = piled('API 서버')
    expect(before).toBeGreaterThan(1000)

    slideTo(1000)
    act(() => frames.advance(50))

    // 처음 상태(0)로 돌아가지 않고 쌓인 것에서 빠지기 시작한다
    expect(piled('API 서버')).toBeGreaterThan(1000)
    expect(piled('API 서버')).toBeLessThan(before)
    expect(elapsed()).toHaveTextContent('0:10')
  })

  it('AC-14 숫자 칸에 값을 넣고 Enter 를 누르면 슬라이더와 계산이 그 값으로 바뀐다', () => {
    const frames = renderApp()
    typeTraffic('1200')
    // Enter 전에는 계산에 넘기지 않는다(1, 12, 120 처럼 치는 중의 값이 계산에 들어가지 않게)
    expect(slider()).toHaveValue('500')

    fireEvent.keyDown(trafficInput(), { key: 'Enter' })
    expect(slider()).toHaveValue('1200')
    runFor(frames, 0.1, 1)

    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 1,200')
  })

  it('AC-14 숫자 칸을 떠나도(blur) 넣은 값이 반영된다', () => {
    renderApp()
    typeTraffic('800')
    fireEvent.blur(trafficInput())

    expect(slider()).toHaveValue('800')
    expect(trafficInput()).toHaveValue('800')
  })

  it('AC-15 숫자 칸에 처음 끝보다 큰 값을 넣으면 슬라이더의 끝이 그 값으로 늘고, 슬라이더를 내려도 늘어난 끝은 그대로다', () => {
    const frames = renderApp()
    typeTraffic('3000')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })

    expect(slider()).toHaveAttribute('max', '3000')
    expect(slider()).toHaveValue('3000')
    runFor(frames, 0.1, 1)
    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 3,000')

    slideTo(100)
    expect(slider()).toHaveAttribute('max', '3000')
  })

  it.each(['-5', 'abc', '1.5', '1,500'])('AC-15 숫자 칸은 "%s"(음수·숫자 아닌 값)를 받지 않는다: 칸과 계산이 그대로다', (text) => {
    const frames = renderApp()
    typeTraffic(text)
    // 칸에 들어가지 않는다
    expect(trafficInput()).toHaveValue('500')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })
    runFor(frames, 0.1, 1)

    expect(trafficInput()).toHaveValue('500')
    expect(slider()).toHaveValue('500')
    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 500')
  })

  it('AC-15 숫자 칸을 비우고 떠나면 앞 값으로 돌아간다', () => {
    renderApp()
    typeTraffic('')
    expect(trafficInput()).toHaveValue('')
    fireEvent.blur(trafficInput())

    expect(trafficInput()).toHaveValue('500')
    expect(slider()).toHaveValue('500')
  })
})

describe('SPEC-002 흐름 보기 — 아래 조작 줄의 시간', () => {
  it('AC-16 멈춤을 누르면 지난 시간과 블록 값이 멈추고, 단추가 "이어 가기"가 된다', () => {
    const frames = renderApp()
    slideTo(1500)
    runFor(frames, 1, 1)
    const blocks = blockNames()

    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    act(() => {
      for (let frame = 0; frame < 300; frame += 1) frames.advance(1000 / 60)
    })

    expect(elapsed()).toHaveTextContent('0:01')
    expect(blockNames()).toEqual(blocks)
    expect(screen.getByRole('button', { name: '이어 가기' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '멈춤' })).not.toBeInTheDocument()
  })

  it('AC-16 이어 가기를 누르면 멈춘 데서 이어지고, 멈춘 동안의 시간을 건너뛰지 않는다', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    act(() => frames.advance(60_000))

    fireEvent.click(screen.getByRole('button', { name: '이어 가기' }))
    // 이어 간 첫 프레임은 시각만 잡는다
    act(() => frames.advance(60_000))
    expect(elapsed()).toHaveTextContent('0:01')
    runFor(frames, 1, 1)

    expect(elapsed()).toHaveTextContent('0:02')
    expect(screen.getByRole('button', { name: '멈춤' })).toBeInTheDocument()
  })

  it('AC-16 멈춘 동안 트래픽을 바꾸면 슬라이더·숫자 칸은 바로 바뀌고, 블록은 이어 가기 뒤 다음 걸음부터 바뀐다', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))

    slideTo(1500)
    act(() => frames.advance(1000))
    expect(slider()).toHaveValue('1500')
    expect(trafficInput()).toHaveValue('1500')
    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 500')

    fireEvent.click(screen.getByRole('button', { name: '이어 가기' }))
    act(() => frames.advance(0))
    act(() => frames.advance(50))
    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 1,500')
  })

  it('AC-17 처음부터를 누르면 지난 시간이 0 이 되고 대기열이 비며, 트래픽 값은 그대로다', () => {
    const frames = renderApp()
    slideTo(1500)
    chooseSpeed('16배')
    runFor(frames, 10, 16)
    expect(piled('API 서버')).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: '처음부터' }))

    expect(elapsed()).toHaveTextContent('0:00')
    expect(piled('API 서버')).toBe(0)
    expect(screen.getByRole('group', { name: /^큐,/ })).toHaveAccessibleName('큐, 괜찮음, 대기 0%')
    expect(slider()).toHaveValue('1500')
    expect(trafficInput()).toHaveValue('1500')
    expect(screen.getByRole('radio', { name: '16배' })).toBeChecked()
    act(() => frames.advance(50))
    expect(screen.getByRole('group', { name: /^사용자,/ })).toHaveAccessibleName('사용자, 괜찮음, 초당 1,500')
  })

  it('AC-18 빠르기는 1배·4배·16배 가운데 하나만 고르고(처음 1배), 4배로 하면 같은 실제 시간에 계산의 시각이 4배 간다', () => {
    const frames = renderApp()
    expect(screen.getByRole('radiogroup', { name: '빠르기' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label') ?? radio.closest('label')?.textContent)).toEqual([
      '1배',
      '4배',
      '16배',
    ])
    expect(screen.getByRole('radio', { name: '1배' })).toBeChecked()
    runFor(frames, 1, 1)
    expect(elapsed()).toHaveTextContent('0:01')

    chooseSpeed('4배')
    expect(screen.getByRole('radio', { name: '4배' })).toBeChecked()
    expect(screen.getByRole('radio', { name: '1배' })).not.toBeChecked()
    // 실제 시간 1초(60프레임)
    act(() => {
      for (let frame = 0; frame < 60; frame += 1) frames.advance(1000 / 60)
    })

    expect(elapsed()).toHaveTextContent('0:05')
  })

  it('AC-19 탭이 가려졌다 돌아오면 가려진 동안의 시간만큼 건너뛰지 않는다', () => {
    const visibility = manualVisibility()
    const frames = renderApp({ visibility })
    runFor(frames, 1, 1)

    act(() => visibility.set(true))
    act(() => frames.advance(60_000))
    act(() => visibility.set(false))
    // 돌아온 첫 프레임은 시각만 다시 잡는다
    act(() => frames.advance(60_000))
    expect(elapsed()).toHaveTextContent('0:01')
    runFor(frames, 1, 1)

    expect(elapsed()).toHaveTextContent('0:02')
  })
})

// 기준 예시의 발생원을 "갑자기"로 바꾼 것(5분에 끝난다)
const SPIKE: Architecture = {
  ...BASELINE_ARCHITECTURE,
  elements: BASELINE_ARCHITECTURE.elements.map((element) =>
    element.kind === 'source' ? { ...element, settings: { ...element.settings, shape: 'spike' as const } } : element,
  ),
}

describe('SPEC-005 부하 테스트 — 시험 전체의 그래프(넓은 화면은 그래프 판, SPEC-014)', () => {
  function graph(): HTMLElement {
    return within(screen.getByRole('region', { name: '그래프' })).getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })
  }

  // 선에는 역할도 글자도 없어 어느 선인지(data-line)로 찾는다. 그린 것이 없으면 빈 글자
  function line(name: 'traffic' | 'upcoming' | 'response' | 'response-down'): string {
    return graph().querySelector(`.graph-lane [data-line="${name}"]`)?.getAttribute('d') ?? ''
  }

  // 지금 선과 이름표의 층(역할 없는 그림)
  function nowMarker(): HTMLElement {
    const marker = graph().querySelector<HTMLElement>('[data-marker="now"]')
    if (!marker) throw new Error('지금 선이 없다')
    return marker
  }

  it('AC-15 넓은 화면에서 처음에 접혀 있고(SPEC-014), 펼치면 조작 조각 다음에 그래프 판이 있다', () => {
    renderApp()

    expect(graphButton()).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(graphButton())
    expect(graph()).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '그래프' }).previousElementSibling).toBe(screen.getByRole('region', { name: '조작' }))
  })

  it('AC-16 접으면 판이 없고, 다른 것을 열어도 접힌 채다. 접힌 동안의 점도 다시 펼치면 보인다', () => {
    const frames = renderApp({ architecture: SPIKE })
    openGraph()
    fireEvent.click(graphButton())
    expect(graphButton()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('region', { name: '그래프' })).not.toBeInTheDocument()

    fireEvent.click(within(screen.getByRole('banner')).getAllByRole('button')[1])
    fireEvent.click(screen.getByRole('button', { name: 'API 서버 + DB' }))
    expect(graphButton()).toHaveAttribute('aria-expanded', 'false')

    act(() => frames.advance(0))
    runFor(frames, 5.1, 1)
    fireEvent.click(graphButton())
    expect(line('traffic').match(/[ML]/g)).toHaveLength(5)
  })

  it('AC-17 지금 선의 자리가 지난 시간 ÷ 시험 길이다', () => {
    const frames = renderApp({ architecture: SPIKE })
    openGraph()
    chooseSpeed('16배')
    runFor(frames, 75, 16)

    expect(elapsed()).toHaveTextContent('1:15')
    expect(within(nowMarker()).getByText('1:15')).toBeInTheDocument()
    expect(Number(/translateX\(([\d.]+)%\)/.exec(nowMarker().style.transform)?.[1])).toBeCloseTo(25, 0)
    expect(within(graph()).getByText('5:00')).toBeInTheDocument()
  })

  it('AC-18 위 칸의 선이 트래픽·올 모양뿐이고, 멈춘 동안 꼭대기를 두 배로 올리면 눈금이 바로 늘어 지난 선이 낮아진다', () => {
    const frames = renderApp({ architecture: SPIKE })
    openGraph()
    runFor(frames, 3, 1)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))

    expect([...graph().querySelectorAll('[data-lane="rate"] [data-line]')].map((path) => path.getAttribute('data-line'))).toEqual(['upcoming', 'traffic'])
    // 올 모양은 눈금과 같이 두 배가 되어 그려진 자리가 같다
    const upcoming = line('upcoming')
    const traffic = line('traffic')
    slideTo(1000)
    expect(line('upcoming')).toBe(upcoming)
    expect(line('traffic')).not.toBe(traffic)
  })

  it('AC-23 이름표의 응답 시간·오류율이 위 줄 요약과 같고, 무너진 동안의 선이 덧그려진다', () => {
    const frames = renderApp({ architecture: exampleById('autoscaleApi').architecture })
    openGraph()
    chooseSpeed('16배')
    runFor(frames, 40, 16)
    expect(line('response')).not.toBe('')
    expect(line('response-down')).toBe('')

    runFor(frames, 50, 16)
    const valueOf = (label: string) => summaryItem(label).textContent?.replace(label, '').trim()
    expect(within(nowMarker()).getByText(`응답 ${valueOf('응답 시간')} · 오류 ${valueOf('오류율')}`)).toHaveAttribute('data-down', 'true')
    expect(line('response-down')).not.toBe('')
  })

  it('AC-26 처음부터를 누르거나 다른 것을 열면 그래프가 빈다', () => {
    const frames = renderApp({ architecture: SPIKE })
    openGraph()
    runFor(frames, 5, 1)
    expect(line('traffic')).not.toBe('')
    fireEvent.click(screen.getByRole('button', { name: '처음부터' }))
    expect([line('traffic'), line('response')]).toEqual(['', ''])

    runFor(frames, 5, 1)
    expect(line('traffic')).not.toBe('')
    fireEvent.click(within(screen.getByRole('banner')).getAllByRole('button')[1])
    fireEvent.click(screen.getByRole('button', { name: 'API 서버 + DB' }))
    expect([line('traffic'), line('response')]).toEqual(['', ''])
  })

  it('AC-10 시험 길이를 10분으로 바꾸면 지난 선이 비고 축의 끝이 10:00 이다', () => {
    const frames = renderApp({ architecture: SPIKE })
    openGraph()
    runFor(frames, 5, 1)
    expect(line('traffic')).not.toBe('')
    fireEvent.change(within(openTraffic()).getByRole('combobox', { name: '시험 길이' }), { target: { value: '600' } })

    expect([line('traffic'), line('response')]).toEqual(['', ''])
    expect(within(graph()).getByText('10:00')).toBeInTheDocument()
  })

  it('AC-28 시험 길이를 넘어 돌면 축이 밀려 지금 선이 오른쪽 끝이고 눈금이 이어진다', () => {
    const frames = renderApp()
    openGraph()
    chooseSpeed('16배')
    runFor(frames, 380.4, 16)

    expect(nowMarker()).toHaveStyle({ transform: 'translateX(100%)' })
    expect(nowMarker()).toHaveAttribute('data-side', 'left')
    expect(within(graph()).getByText('6:00')).toBeInTheDocument()
    expect(within(graph()).queryByText('0:00')).not.toBeInTheDocument()
  })

  it('AC-29 좁은 화면에서는 접힌 채 시작하고, 펼치면 트래픽과 올 모양이 보인다', () => {
    const frames = renderApp({ screenWidth: manualScreenWidth(false) })
    expect(graphButton()).toHaveAttribute('aria-expanded', 'false')

    runFor(frames, 3, 1)
    fireEvent.click(graphButton())
    expect(line('traffic')).not.toBe('')
    expect(line('upcoming')).not.toBe('')
  })

  it('문제 목록 화면에는 그래프 판도 작은 그래프도 없다', () => {
    renderApp({ architecture: BROKEN })

    expect(screen.queryByRole('region', { name: '그래프' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '그래프' })).not.toBeInTheDocument()
  })
})

describe('SPEC-002 흐름 보기 — 기준 예시가 검사를 통과하지 못할 때', () => {
  it('AC-25 캔버스 대신 문제 목록이 글자로 보인다', () => {
    renderApp({ architecture: BROKEN })
    const problems = screen.getByRole('region', { name: '기준 예시를 그릴 수 없다' })

    expect(within(problems).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '연결 c1 의 to: 없는 요소를 가리킨다',
      '연결 c4: 자기 자신으로 간다',
    ])
    expect(screen.queryByRole('region', { name: '캔버스' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /^DB,/ })).not.toBeInTheDocument()
  })

  it('AC-25 문제가 있어도 위 줄의 앱 이름은 남는다(빈 화면이 되지 않는다)', () => {
    renderApp({ architecture: BROKEN })

    expect(screen.getByRole('heading', { level: 1, name: 'bottleneck' })).toBeInTheDocument()
  })

  it('AC-25 문제 목록 화면에는 계산이 돌지 않으므로 멈춤이 없고 트래픽도 없다. 요약에는 값이 없다', () => {
    renderApp({ architecture: BROKEN })

    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '멈춤' })).not.toBeInTheDocument()
    expect(summaryItem('응답 시간')).toHaveTextContent('—')
    expect(summaryItem('오류율')).toHaveTextContent('—')
  })
})

// 캔버스의 요소 블록 하나(이름으로)
function block(name: string): HTMLElement {
  return within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: new RegExp(`^${name},`) })
}

// 고른 블록·연결 선의 이름들(이름 끝이 ", 고름")
function selectedNames(): string[] {
  const canvas = screen.getByRole('region', { name: '캔버스' })
  return [...within(canvas).queryAllByRole('group'), ...within(canvas).queryAllByRole('img')]
    .map((element) => element.getAttribute('aria-label') ?? '')
    .filter((name) => name.endsWith(', 고름'))
}

function connection(name: string): HTMLElement {
  return within(screen.getByRole('region', { name: '캔버스' })).getByRole('img', { name: new RegExp(`^${name}`) })
}

function panel(): HTMLElement {
  return screen.getByRole('region', { name: '고른 것' })
}

// 블록이 캔버스에 놓인 자리(React Flow 가 요소를 감싼 곳의 transform). 자리는 글자·역할로 드러나지 않아 구조로 찾는다.
// jsdom 은 translate(800px, 0px) 를 translate(800px) 로 줄여 적어 y 가 없으면 0 이다
function placed(name: string): { x: number; y: number } {
  const wrapper = block(name).closest<HTMLElement>('.react-flow__node')
  const match = /translate\((-?[\d.]+)px(?:,\s*(-?[\d.]+)px)?\)/.exec(wrapper?.style.transform ?? '')
  if (!match) throw new Error(`${name} 블록의 자리를 읽지 못했다`)
  return { x: Number(match[1]), y: Number(match[2] ?? 0) }
}

function press(key: string): void {
  fireEvent.keyDown(document.activeElement ?? document.body, { key })
}

const BASE_ELEMENTS = BASELINE_ARCHITECTURE.elements

describe('SPEC-003 놓고 잇기 — 화면 틀', () => {
  it('AC-1 넓은 화면에 종류 여덟 개의 놓기 줄이 보이고, 고르면 카드가 캔버스 뒤에 온다(SPEC-014 로 바뀜)', () => {
    renderApp()
    const palette = screen.getByRole('group', { name: '요소 놓기' })

    // 단추의 글자에는 장식인 숫자(SPEC-009)도 있어 이름으로 본다
    const names = ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API', '나누는 곳']
    const buttons = within(palette).getAllByRole('button')
    expect(buttons).toHaveLength(names.length)
    buttons.forEach((button, index) => expect(button).toHaveAccessibleName(names[index]))
    expect(queryCard()).not.toBeInTheDocument()
    fireEvent.click(block('DB'))
    // 놓기 줄 · 캔버스 · 카드 순서로 놓인다
    const canvas = screen.getByRole('region', { name: '캔버스' })
    expect(palette.compareDocumentPosition(canvas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(canvas.compareDocumentPosition(panel()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('AC-26 처음에는 되돌릴 것·다시 할 것이 없어 되돌리기·다시 하기 단추가 꺼져 있다', () => {
    renderApp()

    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '다시 하기' })).toBeDisabled()
  })

  it('AC-3 화면 폭 760 미만에서는 놓기 줄과 카드가 없고, 블록을 눌러도 고른 상태가 되지 않는다', () => {
    renderApp({ screenWidth: manualScreenWidth(false) })

    expect(screen.queryByRole('group', { name: '요소 놓기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '고른 것' })).not.toBeInTheDocument()
    fireEvent.click(block('DB'))
    expect(selectedNames()).toEqual([])
  })

  it('AC-3 고른 채로 화면이 760 미만으로 좁아지면 놓기 줄·패널이 사라지고 고른 표시도 없어진다', () => {
    const screenWidth = manualScreenWidth(true)
    renderApp({ screenWidth })
    fireEvent.click(block('DB'))
    expect(selectedNames()).toEqual(['DB, 괜찮음, 사용률 0%, 고름'])

    act(() => screenWidth.set(false))

    expect(screen.queryByRole('region', { name: '고른 것' })).not.toBeInTheDocument()
    expect(selectedNames()).toEqual([])
    // 다시 넓혀도 고른 것은 풀린 채다(보이지 않는 동안 고른 상태가 남지 않는다)
    act(() => screenWidth.set(true))
    expect(selectedNames()).toEqual([])
    expect(queryCard()).not.toBeInTheDocument()
  })
})

describe('SPEC-003 놓고 잇기 — 고르기', () => {
  it('AC-9 블록을 누르면 고른 상태가 되고, 패널에 그 요소의 이름과 종류가 보인다', () => {
    renderApp()

    fireEvent.click(block('API 서버'))

    expect(selectedNames()).toEqual(['API 서버, 괜찮음, 사용률 0%, 고름'])
    expect(block('API 서버')).toHaveAttribute('data-selected', 'true')
    expect(within(panel()).getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
    expect(within(panel()).getByText('Deployment')).toBeVisible()
  })

  it('AC-9 다른 블록을 누르면 앞의 것은 풀리고 하나만 고른 상태다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))

    fireEvent.click(block('DB'))

    expect(selectedNames()).toEqual(['DB, 괜찮음, 사용률 0%, 고름'])
    expect(within(panel()).getByRole('textbox', { name: '이름' })).toHaveValue('DB')
  })

  it('AC-9 연결 선을 누르면 그 선만 고른 상태(둘레의 먹색 테두리)가 되고, 패널에 "앞 → 뒤"와 방식이 보인다', () => {
    renderApp()
    fireEvent.click(block('DB'))

    fireEvent.click(connection('호출: ALB에서 API 서버까지'))

    expect(selectedNames()).toEqual(['호출: ALB에서 API 서버까지, 고름'])
    // 선의 테두리를 정하는 고른 표시는 글자로 드러나지 않는 상태라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
    const lines = within(screen.getByRole('region', { name: '캔버스' })).getAllByTestId('connection')
    expect(lines.filter((line) => line.dataset.selected === 'true')).toHaveLength(1)
    expect(within(panel()).getByRole('heading', { name: 'ALB에서 API 서버까지' })).toHaveTextContent('ALB → API 서버')
    expect(within(panel()).getByText('호출', { selector: '.panel-kind' })).toBeVisible()
  })

  it('AC-9 Esc 를 누르면 고른 상태가 풀리고 패널이 안내 한 줄로 돌아간다', () => {
    renderApp()
    fireEvent.click(block('DB'))

    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(selectedNames()).toEqual([])
    expect(queryCard()).not.toBeInTheDocument()
  })

  it('AC-9 키보드: 블록에 포커스를 두고 Enter 를 누르면 고른 상태가 된다', () => {
    renderApp()
    block('캐시').focus()

    press('Enter')

    expect(selectedNames()).toEqual(['캐시, 괜찮음, 사용률 0%, 고름'])
  })
})

describe('SPEC-003 놓고 잇기 — 옮기기', () => {
  it('AC-8 고른 블록은 화살표 키로 20px 씩 옮겨진다', () => {
    renderApp()
    const db = BASE_ELEMENTS.find((element) => element.id === 'db')
    if (!db) throw new Error('기준 예시에 DB 가 없다')
    expect(placed('DB')).toEqual({ x: db.x, y: db.y })
    fireEvent.click(block('DB'))
    block('DB').focus()

    press('ArrowRight')
    press('ArrowRight')
    press('ArrowDown')

    expect(placed('DB')).toEqual({ x: db.x + 40, y: db.y + 20 })
    press('ArrowLeft')
    press('ArrowUp')
    expect(placed('DB')).toEqual({ x: db.x + 20, y: db.y })
  })

  it('AC-8 고르지 않은 블록은 화살표 키로 옮겨지지 않는다', () => {
    renderApp()
    const before = placed('DB')
    block('DB').focus()

    press('ArrowRight')

    expect(placed('DB')).toEqual(before)
  })

  it('AC-3 좁은 화면에서는 블록에서 Enter·화살표 키를 눌러도 고르거나 옮겨지지 않는다', () => {
    renderApp({ screenWidth: manualScreenWidth(false) })
    const before = placed('DB')
    block('DB').focus()

    press('Enter')
    press('ArrowRight')

    expect(selectedNames()).toEqual([])
    expect(placed('DB')).toEqual(before)
  })
})

describe('SPEC-003 놓고 잇기 — 붙는 자리', () => {
  // 붙는 자리는 글자·역할이 없는 끌기 손잡이(장식)라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외). 끌어 잇기는 e2e/edit.spec.ts
  function connectPoints(name: string): HTMLElement[] {
    const node = block(name).closest<HTMLElement>('.react-flow__node')
    if (!node) throw new Error(`${name} 블록을 감싼 곳이 없다`)
    return within(node).getAllByTestId('connect-point')
  }

  function shownSides(name: string): Array<string | undefined> {
    return connectPoints(name)
      .filter((point) => point.dataset.shown === 'true')
      .map((point) => point.dataset.side)
  }

  it('AC-10 블록에 포인터를 올리면 네 면 가운데에 붙는 자리가 보이고, 벗어나면 숨는다', () => {
    renderApp()
    expect(shownSides('API 서버')).toEqual([])

    fireEvent.pointerEnter(block('API 서버'))
    expect(shownSides('API 서버')).toEqual(['top', 'right', 'bottom', 'left'])
    expect(shownSides('DB')).toEqual([])

    fireEvent.pointerLeave(block('API 서버'))
    expect(shownSides('API 서버')).toEqual([])
  })

  it('AC-10 블록을 고르면 포인터가 없어도 붙는 자리가 보인다', () => {
    renderApp()

    fireEvent.click(block('캐시'))

    expect(shownSides('캐시')).toEqual(['top', 'right', 'bottom', 'left'])
  })

  it('AC-10 붙는 자리는 장식이라 보조 기술에서 숨기고 탭 순서에 들지 않는다', () => {
    renderApp()

    for (const point of connectPoints('ALB')) {
      expect(point).toHaveAttribute('aria-hidden', 'true')
      expect(point).not.toHaveAttribute('tabindex')
    }
  })

  it('AC-3 좁은 화면에서는 블록에 올려도 붙는 자리가 보이지 않는다', () => {
    renderApp({ screenWidth: manualScreenWidth(false) })

    fireEvent.pointerEnter(block('API 서버'))

    expect(shownSides('API 서버')).toEqual([])
  })
})

describe('SPEC-003 놓고 잇기 — 예외와 경계 상황', () => {
  it('AC-29 발생원이 없으면 위 줄의 응답 시간·오류율이 "—"이고, 아래 조작 줄에 트래픽 줄이 없다', () => {
    const noSource: Architecture = {
      duration: 300,
      regions: seoulOnly(),
      elements: BASE_ELEMENTS.filter((element) => element.kind !== 'source'),
      connections: BASELINE_ARCHITECTURE.connections.filter((connection) => connection.from !== 'user'),
    }
    const frames = renderApp({ architecture: noSource })
    runFor(frames, 1, 1)

    expect(summaryItem('응답 시간')).toHaveTextContent('응답 시간 —')
    expect(summaryItem('오류율')).toHaveTextContent('오류율 —')
    expect(within(screen.getByRole('contentinfo')).queryByRole('slider')).not.toBeInTheDocument()
    expect(within(screen.getByRole('contentinfo')).getByRole('button', { name: '멈춤' })).toBeInTheDocument()
  })

  it('AC-29 요소가 하나도 없으면 캔버스에 "오른쪽 줄에서 요소를 끌어다 놓으세요" 한 줄이 보인다', () => {
    renderApp({ architecture: { duration: 300, regions: seoulOnly(), elements: [], connections: [] } })
    const canvas = screen.getByRole('region', { name: '캔버스' })

    expect(within(canvas).getByText('오른쪽 줄에서 요소를 끌어다 놓으세요')).toBeInTheDocument()
    expect(within(canvas).queryAllByRole('group')).toEqual([])
  })

  it('AC-29 좁은 화면(760 미만)에서는 요소가 하나도 없어도 놓기 줄을 말하지 않는다(보기만 하는 화면)', () => {
    renderApp({ architecture: { duration: 300, regions: seoulOnly(), elements: [], connections: [] }, screenWidth: manualScreenWidth(false) })
    const canvas = screen.getByRole('region', { name: '캔버스' })

    expect(within(canvas).getByText('요소가 없습니다. 넓은 화면에서 놓을 수 있습니다')).toBeInTheDocument()
    expect(screen.queryByText('오른쪽 줄에서 요소를 끌어다 놓으세요')).not.toBeInTheDocument()
  })

  it('요소가 있으면 빈 캔버스 안내는 없다', () => {
    renderApp()

    expect(screen.queryByText('오른쪽 줄에서 요소를 끌어다 놓으세요')).not.toBeInTheDocument()
  })
})

// 놓기 줄의 종류 단추(이름으로)
function paletteButton(name: string): HTMLElement {
  return within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name })
}

// 캔버스가 화면의 이 자리에 있는 것으로 한다. jsdom 에는 배치가 없어 캔버스의 화면 자리가 늘 0 이다
function canvasAt(left: number, top: number, width: number, height: number): void {
  vi.spyOn(screen.getByRole('region', { name: '캔버스' }), 'getBoundingClientRect').mockReturnValue(new DOMRect(left, top, width, height))
}

// 놓기 줄의 종류를 포인터로 눌러 to 까지 끌고 놓는다(포인터 이벤트, 놓은 뒤 브라우저가 보내는 click 까지)
function dragFromPalette(name: string, to: { x: number; y: number }): void {
  const button = paletteButton(name)
  fireEvent.pointerDown(button, { pointerId: 1, button: 0, clientX: 30, clientY: 100 })
  fireEvent.pointerMove(button, { pointerId: 1, clientX: (30 + to.x) / 2, clientY: (100 + to.y) / 2 })
  fireEvent.pointerMove(button, { pointerId: 1, clientX: to.x, clientY: to.y })
  fireEvent.pointerUp(button, { pointerId: 1, clientX: to.x, clientY: to.y })
  fireEvent.click(button)
}

describe('SPEC-003 놓고 잇기 — 놓기 줄에서 놓기', () => {
  // 새 블록은 계산의 다음 걸음 전까지 처음 값(들어오는 것 없음: "사용률 없음", 발생원 "초당 0")이다(#57)
  it('AC-5 놓기 줄의 종류를 누르면 그 종류의 첫 제품으로 요소가 생기고 고른 상태가 된다(패널에 이름·종류)', () => {
    renderApp()

    fireEvent.click(paletteButton('컴퓨트'))

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
    expect(selectedNames()).toEqual(['EKS, 괜찮음, 사용률 없음, 고름'])
    expect(within(panel()).getByRole('textbox', { name: '이름' })).toHaveValue('EKS')
    expect(within(panel()).getByText('Deployment')).toBeVisible()
  })

  it('AC-6 같은 종류를 두 번 누르면 이름에 번호가 붙고(EKS, EKS 2), 두 번째는 첫 번째와 겹치지 않는 Deployment 의 곁에 놓인다(SPEC-016 으로 바뀜)', () => {
    renderApp()

    fireEvent.click(paletteButton('컴퓨트'))
    fireEvent.click(paletteButton('컴퓨트'))

    const first = placed('EKS')
    const second = placed('EKS 2')
    expect(overlaps(first, second)).toBe(false)
    expect(second.x).toBe(first.x)
    expect(selectedNames()).toEqual(['EKS 2, 괜찮음, 사용률 없음, 고름'])
  })

  it('AC-6 이미 있는 제품 이름이면 번호가 붙는다(기준 예시의 발생원 "사용자" → "사용자 2")', () => {
    renderApp()

    fireEvent.click(paletteButton('발생원'))

    expect(selectedNames()).toEqual(['사용자 2, 괜찮음, 초당 0, 고름'])
  })

  it('AC-7 발생원을 놓으면 트래픽 판에 그 발생원의 트래픽 줄이 생기고(줄이 둘), 슬라이더의 끝은 그 값의 4배다', () => {
    renderApp()
    const controls = within(openTraffic())
    expect(controls.getAllByRole('slider')).toHaveLength(1)

    fireEvent.click(paletteButton('발생원'))

    expect(controls.getAllByRole('slider').map((slider) => slider.getAttribute('aria-label'))).toEqual([
      '사용자 트래픽',
      '사용자 2 트래픽',
    ])
    expect(controls.getByRole('slider', { name: '사용자 2 트래픽' })).toHaveAttribute('max', '2000')
    expect(controls.getByRole('textbox', { name: '사용자 2 초당 요청 수' })).toHaveValue('500')
  })

  it('놓는 동안에도 계산은 계속 돌고(지난 시간이 올라간다), 이어지기 전의 새 요소는 게이지가 비어 있다', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)
    expect(elapsed()).toHaveTextContent('0:01')

    fireEvent.click(paletteButton('DB'))
    runFor(frames, 1, 1)

    expect(elapsed()).toHaveTextContent('0:02')
    expect(block('RDS 작게')).toHaveAccessibleName('RDS 작게, 괜찮음, 사용률 0%, 고름')
  })

  it('AC-4 놓기 줄의 종류를 캔버스 위로 끌어다 놓으면 요소가 하나 생기고 고른 상태가 된다(놓은 뒤의 click 으로 가운데에 하나 더 생기지 않는다)', () => {
    renderApp()
    canvasAt(64, 60, 800, 500)

    dragFromPalette('캐시', { x: 400, y: 300 })

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
    expect(selectedNames()).toEqual(['ElastiCache, 괜찮음, 사용률 없음, 고름'])
  })

  it('끄는 동안 포인터를 따라다니는 요소에 놓일 이름이 보이고, 놓으면 사라진다', () => {
    renderApp()
    canvasAt(64, 60, 800, 500)
    const button = paletteButton('발생원')

    fireEvent.pointerDown(button, { pointerId: 1, button: 0, clientX: 30, clientY: 100 })
    fireEvent.pointerMove(button, { pointerId: 1, clientX: 300, clientY: 200 })

    // 끄는 동안의 요소는 장식(aria-hidden)이라 역할로 찾지 않고 글자로 찾는다
    expect(screen.getByText('사용자 2', { selector: '.drag-ghost span' })).toBeInTheDocument()
    expect(button).toHaveAttribute('data-dragging', 'true')

    fireEvent.pointerUp(button, { pointerId: 1, clientX: 300, clientY: 200 })

    expect(screen.queryByText('사용자 2', { selector: '.drag-ghost span' })).not.toBeInTheDocument()
    expect(button).not.toHaveAttribute('data-dragging')
  })

  it('캔버스 밖에서 놓으면 아무것도 생기지 않는다', () => {
    renderApp()
    canvasAt(64, 60, 800, 500)

    dragFromPalette('캐시', { x: 900, y: 300 })

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    expect(selectedNames()).toEqual([])
  })

  it('끄는 중 Esc 를 누르면 그만두고 아무것도 생기지 않으며, 고른 것도 그대로다', () => {
    renderApp()
    canvasAt(64, 60, 800, 500)
    fireEvent.click(block('DB'))
    const button = paletteButton('큐')

    fireEvent.pointerDown(button, { pointerId: 1, button: 0, clientX: 30, clientY: 100 })
    fireEvent.pointerMove(button, { pointerId: 1, clientX: 400, clientY: 300 })
    fireEvent.keyDown(button, { key: 'Escape' })
    fireEvent.pointerUp(button, { pointerId: 1, clientX: 400, clientY: 300 })
    fireEvent.click(button)

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    expect(screen.queryByText('SQS', { selector: '.drag-ghost span' })).not.toBeInTheDocument()
    expect(selectedNames()).toEqual(['DB, 괜찮음, 사용률 0%, 고름'])
  })

  it('조금(문턱 아래) 움직이고 놓은 것은 누르기다: 보이는 곳의 가운데에 생긴다', () => {
    renderApp()
    canvasAt(64, 60, 800, 500)
    const button = paletteButton('외부 API')

    fireEvent.pointerDown(button, { pointerId: 1, button: 0, clientX: 30, clientY: 100 })
    fireEvent.pointerMove(button, { pointerId: 1, clientX: 32, clientY: 101 })
    fireEvent.pointerUp(button, { pointerId: 1, clientX: 32, clientY: 101 })
    fireEvent.click(button)

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
    expect(selectedNames()).toEqual(['외부 AI API 2, 괜찮음, 사용률 없음, 고름'])
  })
})

// 접는 묶음 "처리"(SPEC-014) 안의 칸이면 묶음을 먼저 펼친다
const WORK_FIELDS = ['동시 처리 수', '자기 일 시간']

function panelField(name: string): HTMLElement {
  if (WORK_FIELDS.includes(name)) openGroup('처리')
  return within(panel()).getByRole('textbox', { name })
}

function commitPanelField(name: string, text: string): void {
  fireEvent.change(panelField(name), { target: { value: text } })
  fireEvent.keyDown(panelField(name), { key: 'Enter' })
}

describe('SPEC-003 놓고 잇기 — 설정 패널: 요소', () => {
  it('AC-16 숫자 칸의 값은 Enter 에 반영되고 다음 걸음부터 블록의 값이 달라진다. 지난 시간은 이어진다', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)
    fireEvent.click(block('API 서버'))
    expect(block('API 서버')).toHaveAccessibleName('API 서버, 괜찮음, 사용률 27%, 고름')

    // 자기 일 시간 60ms → 120ms: 한 건에 걸리는 시간(자기 일 + 캐시 호출)이 늘어 사용률이 오른다
    commitPanelField('자기 일 시간', '120')
    expect(block('API 서버')).toHaveAccessibleName('API 서버, 괜찮음, 사용률 27%, 고름')
    act(() => frames.advance(50))

    expect(block('API 서버')).toHaveAccessibleName('API 서버, 괜찮음, 사용률 50%, 고름')
    expect(elapsed()).toHaveTextContent('0:01')
  })

  it('AC-16 설정을 바꿔도 대기열은 처음으로 돌아가지 않고 이어진다', () => {
    const frames = renderApp()
    slideTo(1500)
    chooseSpeed('16배')
    runFor(frames, 10, 16)
    const before = piled('API 서버')
    expect(before).toBeGreaterThan(1000)

    fireEvent.click(block('API 서버'))
    commitPanelField('replicas', '32')
    act(() => frames.advance(50))

    expect(piled('API 서버')).toBeGreaterThan(0)
    expect(piled('API 서버')).toBeLessThan(before)
    expect(elapsed()).toHaveTextContent('0:10')
  })

  it('AC-18 replicas 슬라이더를 움직이면 움직이는 동안 블록의 값이 따라 바뀐다', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)
    fireEvent.click(block('API 서버'))
    const countSlider = within(panel()).getByRole('slider', { name: 'replicas' })

    fireEvent.change(countSlider, { target: { value: '8' } })
    act(() => frames.advance(50))
    expect(block('API 서버')).toHaveAccessibleName('API 서버, 괜찮음, 사용률 53%, 고름')

    fireEvent.change(countSlider, { target: { value: '32' } })
    act(() => frames.advance(50))
    expect(block('API 서버')).toHaveAccessibleName('API 서버, 괜찮음, 사용률 13%, 고름')
  })

  it('AC-18 캐시의 적중률 슬라이더를 움직이면 DB 로 가는 양이 따라 바뀐다', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)
    expect(block('DB')).toHaveAccessibleName('DB, 괜찮음, 사용률 38%')
    fireEvent.click(block('캐시'))

    // 적중률 70% → 85%: 놓친 것이 30% → 15%
    fireEvent.change(within(panel()).getByRole('slider', { name: '적중률' }), { target: { value: '85' } })
    runFor(frames, 0.2, 1)

    expect(block('DB')).toHaveAccessibleName('DB, 괜찮음, 사용률 19%')
  })

  it('AC-20 제품을 바꿔도 연결과 자리는 그대로다', () => {
    renderApp()
    const before = placed('API 서버')
    fireEvent.click(block('API 서버'))

    fireEvent.change(within(panel()).getByRole('combobox', { name: '제품' }), { target: { value: 'lambda' } })

    expect(placed('API 서버')).toEqual(before)
    expect(connection('호출: ALB에서 API 서버까지')).toBeInTheDocument()
    expect(connection('호출: API 서버에서 캐시까지')).toBeInTheDocument()
    expect(panelField('개수')).toHaveValue('1000')
  })

  it('칸에서 Esc 를 누르면 친 값만 버리고 고른 것은 그대로다. 칸 밖의 Esc 는 고른 것을 푼다', () => {
    renderApp()
    fireEvent.click(block('DB'))
    fireEvent.change(panelField('동시 처리 수'), { target: { value: '99' } })

    fireEvent.keyDown(panelField('동시 처리 수'), { key: 'Escape' })

    expect(panelField('동시 처리 수')).toHaveValue('8')
    expect(selectedNames()).toEqual(['DB, 괜찮음, 사용률 0%, 고름'])
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(selectedNames()).toEqual([])
  })
})


describe('SPEC-003 놓고 잇기 — 놓으면서 잇는 ＋', () => {
  // 발생원 "사용자" 하나만 있는 아키텍처. 오른쪽 자리가 비어 있다
  const ONLY_USER: Architecture = { duration: 300, regions: seoulOnly(), elements: [BASE_ELEMENTS[0]], connections: [] }

  function plusButton(): HTMLElement {
    return within(screen.getByRole('region', { name: '캔버스' })).getByRole('button', { name: '이어 놓기' })
  }

  function queryPlusButton(): HTMLElement | null {
    return within(screen.getByRole('region', { name: '캔버스' })).queryByRole('button', { name: '이어 놓기' })
  }

  function picker(): HTMLElement {
    return screen.getByRole('group', { name: '이어 놓을 종류' })
  }

  function pickerKinds(): string[] {
    return within(picker())
      .getAllByRole('button')
      .map((button) => button.textContent ?? '')
  }

  it('AC-13 고른 블록에만 ＋ 단추가 있다', () => {
    renderApp()
    expect(queryPlusButton()).not.toBeInTheDocument()

    fireEvent.click(block('API 서버'))

    expect(plusButton()).toBeInTheDocument()
    expect(within(block('API 서버').closest<HTMLElement>('.react-flow__node') ?? document.body).getByRole('button', { name: '이어 놓기' })).toBe(
      plusButton(),
    )
  })

  it('AC-13 ＋를 누르면 그 요소 뒤에 이을 수 있는 종류만 담은 판이 뜬다(캐시 → DB 하나, 사용자 → 로드 밸런서·컴퓨트·나누는 곳)', () => {
    renderApp()

    fireEvent.click(block('캐시'))
    fireEvent.click(plusButton())
    expect(plusButton()).toHaveAttribute('aria-expanded', 'true')
    expect(pickerKinds()).toEqual(['DB'])

    fireEvent.click(block('사용자'))
    fireEvent.click(plusButton())
    expect(pickerKinds()).toEqual(['로드 밸런서', '컴퓨트', '나누는 곳'])
  })

  it('AC-13 종류를 고르면 오른쪽 한 칸(200px)에 새 요소가 연결과 함께 생기고, 새 요소가 고른 상태가 된다', () => {
    renderApp({ architecture: ONLY_USER })
    fireEvent.click(block('사용자'))
    fireEvent.click(plusButton())

    fireEvent.click(within(picker()).getByRole('button', { name: '로드 밸런서' }))

    expect(placed('ALB')).toEqual({ x: 200, y: 0 })
    expect(connection('호출: 사용자에서 ALB까지')).toBeInTheDocument()
    expect(selectedNames()).toEqual([expect.stringMatching(/^ALB, .*, 고름$/)])
    expect(screen.queryByRole('group', { name: '이어 놓을 종류' })).not.toBeInTheDocument()
  })

  it('AC-13 ＋를 이어 누르면 왼쪽에서 오른쪽으로 한 줄이 만들어진다', () => {
    renderApp({ architecture: ONLY_USER })
    fireEvent.click(block('사용자'))

    fireEvent.click(plusButton())
    fireEvent.click(within(picker()).getByRole('button', { name: '로드 밸런서' }))
    fireEvent.click(plusButton())
    fireEvent.click(within(picker()).getByRole('button', { name: '컴퓨트' }))

    expect(placed('EKS')).toEqual({ x: 460, y: 0 }) // 한 칸(400)은 퍼블릭 서브넷과 겹쳐 그 곁으로(SPEC-016)
    expect(connection('호출: ALB에서 EKS까지')).toBeInTheDocument()
    expect(selectedNames()).toEqual([expect.stringMatching(/^EKS, .*, 고름$/)])
  })

  it('AC-13 오른쪽 자리가 차 있으면 아래 줄(180px)로 내려간다', () => {
    const taken = createElement('eks', { id: 'taken', name: '정산 서버', x: 200, y: 0 })
    renderApp({ architecture: { ...ONLY_USER, elements: [createElement('eks', { id: 'api', name: 'API 서버', x: 0, y: 0 }), taken] } })
    fireEvent.click(block('API 서버'))
    fireEvent.click(plusButton())

    fireEvent.click(within(picker()).getByRole('button', { name: '컴퓨트' }))

    expect(placed('EKS')).toEqual({ x: 200, y: 180 })
    expect(connection('호출: API 서버에서 EKS까지')).toBeInTheDocument()
  })

  it('AC-14 뒤에 이을 종류가 없는 DB·외부 API 를 고르면 ＋ 가 없다(캐시에는 있다)', () => {
    renderApp()
    fireEvent.click(block('캐시'))
    expect(plusButton()).toBeInTheDocument()

    fireEvent.click(block('DB'))
    expect(queryPlusButton()).not.toBeInTheDocument()

    fireEvent.click(block('외부 AI API'))
    expect(queryPlusButton()).not.toBeInTheDocument()
  })

  it('판을 열면 첫 종류에 포커스가 가고, 판 안은 화살표로 옮겨 다닌다(Enter 는 단추 그대로, e2e/plus.spec.ts)', () => {
    renderApp({ architecture: ONLY_USER })
    fireEvent.click(block('사용자'))
    fireEvent.click(plusButton())
    expect(document.activeElement).toBe(within(picker()).getByRole('button', { name: '로드 밸런서' }))

    press('ArrowRight')
    expect(document.activeElement).toBe(within(picker()).getByRole('button', { name: '컴퓨트' }))
    press('ArrowRight')
    press('ArrowRight')
    expect(document.activeElement).toBe(within(picker()).getByRole('button', { name: '나누는 곳' }))
    press('ArrowLeft')
    expect(document.activeElement).toBe(within(picker()).getByRole('button', { name: '컴퓨트' }))

    // 화살표는 판 안에서 끝난다: 고른 블록이 옮겨지지 않는다
    expect(placed('사용자')).toEqual({ x: 0, y: 0 })
  })

  it('판에서 키보드(Enter)로 고르면 포커스가 새 요소의 블록으로 간다. 포인터로 고르면 옮기지 않는다', () => {
    renderApp({ architecture: ONLY_USER })
    fireEvent.click(block('사용자'))
    fireEvent.click(plusButton())
    const balancer = within(picker()).getByRole('button', { name: '로드 밸런서' })

    // 단추의 Enter 는 브라우저가 click 으로 바꾼다
    fireEvent.keyDown(balancer, { key: 'Enter' })
    fireEvent.click(balancer)
    expect(document.activeElement).toBe(block('ALB'))

    fireEvent.click(plusButton())
    const compute = within(picker()).getByRole('button', { name: '컴퓨트' })
    fireEvent.pointerDown(compute)
    fireEvent.click(compute)
    expect(document.activeElement).not.toBe(block('EKS'))
  })

  it('판의 Esc 는 판만 닫고 고른 것은 그대로이며, 포커스가 ＋로 돌아온다', () => {
    renderApp()
    fireEvent.click(block('캐시'))
    fireEvent.click(plusButton())

    press('Escape')

    expect(screen.queryByRole('group', { name: '이어 놓을 종류' })).not.toBeInTheDocument()
    expect(plusButton()).toHaveAttribute('aria-expanded', 'false')
    expect(document.activeElement).toBe(plusButton())
    expect(selectedNames()).toEqual([expect.stringMatching(/^캐시, .*, 고름$/)])
  })

  it('판 밖을 누르면 판이 닫힌다', () => {
    renderApp()
    fireEvent.click(block('캐시'))
    fireEvent.click(plusButton())

    fireEvent.pointerDown(block('캐시'))

    expect(screen.queryByRole('group', { name: '이어 놓을 종류' })).not.toBeInTheDocument()
  })

  it('＋ 에서 Enter·화살표 키는 ＋ 의 것이다: 블록을 다시 고르거나 옮기지 않는다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    plusButton().focus()

    press('ArrowRight')
    // Enter 를 막지 않아야(preventDefault 없음) 브라우저가 단추를 누른다
    const notPrevented = fireEvent.keyDown(plusButton(), { key: 'Enter' })

    expect(placed('API 서버')).toEqual({ x: 480, y: 0 })
    expect(notPrevented).toBe(true)
  })

  it('＋ 와 판 위에서는 올리면 뜨는 정보가 뜨지 않는다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    fireEvent.pointerLeave(block('API 서버'))
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    fireEvent.pointerEnter(plusButton(), { pointerType: 'mouse', clientX: 10, clientY: 10 })
    fireEvent.pointerMove(plusButton(), { pointerType: 'mouse', clientX: 11, clientY: 10 })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    fireEvent.click(plusButton())
    const kind = within(picker()).getByRole('button', { name: '캐시' })
    fireEvent.pointerMove(kind, { pointerType: 'mouse', clientX: 30, clientY: 40 })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(within(picker()).getAllByRole('button')).not.toHaveLength(0)
  })

  it('＋ 에 포커스가 가도 올리면 뜨는 정보가 뜨지 않는다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))

    fireEvent.focus(plusButton())

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })
})

function connectionNames(): string[] {
  return within(screen.getByRole('region', { name: '캔버스' }))
    .queryAllByRole('img', { name: /^(호출|넣기|꺼내기): / })
    .map((line) => line.getAttribute('aria-label') ?? '')
}

function deleteButton(): HTMLElement {
  return within(panel()).getByRole('button', { name: '지우기' })
}

describe('SPEC-003 놓고 잇기 — 지우기', () => {
  it('AC-23 요소를 고르고 "지우기"를 누르면 그 요소와 닿은 연결이 함께 지워진다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))

    fireEvent.click(deleteButton())

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length - 1)
    expect(screen.queryByRole('group', { name: /^API 서버,/ })).not.toBeInTheDocument()
    // API 서버에 닿은 c2·c3·c5 가 없어지고 c1·c4·c6·c7 이 남는다
    expect(connectionNames()).toEqual([
      '호출: 사용자에서 ALB까지',
      '호출: 캐시에서 DB까지',
      '꺼내기: 큐에서 작업 처리까지',
      '호출: 작업 처리에서 외부 AI API까지',
    ])
  })

  it('AC-23 연결을 고르고 "지우기"를 누르면 그 연결만 지워진다', () => {
    renderApp()
    fireEvent.click(connection('넣기: API 서버에서 큐까지'))

    fireEvent.click(deleteButton())

    expect(connectionNames()).toHaveLength(BASELINE_ARCHITECTURE.connections.length - 1)
    expect(connectionNames()).not.toContain('넣기: API 서버에서 큐까지')
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
  })

  it('AC-23 지운 뒤 고른 것이 풀리고 패널은 안내 한 줄, 포커스는 캔버스로 간다', () => {
    renderApp()
    fireEvent.click(block('DB'))
    deleteButton().focus()

    fireEvent.click(deleteButton())

    expect(selectedNames()).toEqual([])
    expect(queryCard()).not.toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByRole('region', { name: '캔버스' }))
  })

  it.each(['Delete', 'Backspace'])('AC-23 %s 키로 고른 요소가 지워진다', (key) => {
    renderApp()
    fireEvent.click(block('캐시'))

    fireEvent.keyDown(document.body, { key })

    expect(screen.queryByRole('group', { name: /^캐시,/ })).not.toBeInTheDocument()
    expect(connectionNames()).not.toContain('호출: API 서버에서 캐시까지')
    expect(connectionNames()).not.toContain('호출: 캐시에서 DB까지')
    expect(document.activeElement).toBe(screen.getByRole('region', { name: '캔버스' }))
  })

  it('AC-23 Delete 키로 고른 연결이 지워진다', () => {
    renderApp()
    fireEvent.click(connection('호출: 작업 처리에서 외부 AI API까지'))

    fireEvent.keyDown(document.body, { key: 'Delete' })

    expect(connectionNames()).not.toContain('호출: 작업 처리에서 외부 AI API까지')
    expect(selectedNames()).toEqual([])
  })

  it('AC-23 블록에 포커스를 두고 Delete 를 누르면 그 블록(고른 것)이 지워진다', () => {
    renderApp()
    fireEvent.click(block('DB'))
    block('DB').focus()

    press('Delete')

    expect(screen.queryByRole('group', { name: /^DB,/ })).not.toBeInTheDocument()
  })

  it.each([
    ['이름 칸', () => panelField('이름')],
    ['숫자 칸', () => panelField('동시 처리 수')],
    ['고르는 칸', () => within(panel()).getByRole('combobox', { name: '제품' })],
  ])('AC-23 %s에 포커스가 있을 때의 Delete·Backspace 는 지우지 않는다', (_label, field) => {
    renderApp()
    fireEvent.click(block('DB'))
    field().focus()

    fireEvent.keyDown(field(), { key: 'Backspace' })
    fireEvent.keyDown(field(), { key: 'Delete' })

    expect(block('DB')).toBeInTheDocument()
    expect(selectedNames()).toEqual(['DB, 괜찮음, 사용률 0%, 고름'])
  })

  it('AC-23 고른 블록의 ＋ 에 포커스가 있을 때 Delete 를 누르면 깨지지 않고 그 요소가 지워지며 포커스는 캔버스로 간다', () => {
    renderApp()
    fireEvent.click(block('캐시'))
    const plus = within(screen.getByRole('region', { name: '캔버스' })).getByRole('button', { name: '이어 놓기' })
    plus.focus()

    fireEvent.keyDown(plus, { key: 'Delete' })

    expect(screen.queryByRole('group', { name: /^캐시,/ })).not.toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByRole('region', { name: '캔버스' }))
  })

  it('AC-23 ＋ 의 종류 판(종류 단추)에 포커스가 있을 때 Backspace 를 누르면 깨지지 않고 그 요소가 지워진다', () => {
    renderApp()
    fireEvent.click(block('캐시'))
    fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('button', { name: '이어 놓기' }))
    const kind = within(screen.getByRole('group', { name: '이어 놓을 종류' })).getByRole('button', { name: 'DB' })
    expect(document.activeElement).toBe(kind)

    fireEvent.keyDown(kind, { key: 'Backspace' })

    expect(screen.queryByRole('group', { name: /^캐시,/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '이어 놓을 종류' })).not.toBeInTheDocument()
    expect(document.activeElement).toBe(screen.getByRole('region', { name: '캔버스' }))
  })

  it('AC-23 고른 것이 없으면 Delete 는 아무것도 지우지 않는다', () => {
    renderApp()

    fireEvent.keyDown(document.body, { key: 'Delete' })

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    expect(connectionNames()).toHaveLength(BASELINE_ARCHITECTURE.connections.length)
  })

  it('좁은 화면에서는 Delete 가 아무것도 지우지 않는다(보기만)', () => {
    renderApp({ screenWidth: manualScreenWidth(false) })

    fireEvent.keyDown(document.body, { key: 'Delete' })

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
  })

  it('AC-7 발생원을 지우면 아래 조작 줄의 트래픽 줄이 없어지고, 마지막 발생원이면 위 줄이 "—"다', () => {
    const frames = renderApp()
    runFor(frames, 1, 1)
    expect(summaryItem('응답 시간')).not.toHaveTextContent('응답 시간 —')
    fireEvent.click(block('사용자'))

    fireEvent.click(deleteButton())
    runFor(frames, 0.2, 1)

    expect(screen.queryByRole('slider', { name: '사용자 트래픽' })).not.toBeInTheDocument()
    expect(summaryItem('응답 시간')).toHaveTextContent('응답 시간 —')
    expect(summaryItem('오류율')).toHaveTextContent('오류율 —')
  })

  it('요소를 지운 뒤에도 계산이 이어지고(지난 시간이 오른다) 남은 블록이 계속 바뀐다', () => {
    const frames = renderApp()
    slideTo(1500)
    runFor(frames, 1, 1)
    fireEvent.click(block('캐시'))
    fireEvent.click(deleteButton())

    runFor(frames, 2, 1)

    expect(elapsed()).toHaveTextContent('0:03')
    expect(block('API 서버')).toHaveAccessibleName(/^API 서버, .+, 사용률 \d+%$/)
    expect(block('DB')).toBeInTheDocument()
  })
})

function undoButton(): HTMLElement {
  return screen.getByRole('button', { name: '되돌리기' })
}

function redoButton(): HTMLElement {
  return screen.getByRole('button', { name: '다시 하기' })
}

type Shortcut = { key: string; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean }
const UNDO_KEY: Shortcut = { key: 'z', metaKey: true }
const REDO_KEY: Shortcut = { key: 'Z', metaKey: true, shiftKey: true }

// 지금 포커스가 있는 곳에서 단축키를 누른다. 앱이 처리하면(브라우저 기본 동작을 막으면) false
function shortcut(keys: Shortcut): boolean {
  return fireEvent.keyDown(document.activeElement ?? document.body, keys)
}

function canvasRegion(): HTMLElement {
  return screen.getByRole('region', { name: '캔버스' })
}

describe('SPEC-003 놓고 잇기 — 되돌리기', () => {
  it('AC-26 한 번 고치면 되돌리기가 켜지고, 되돌리면 다시 하기가 켜지며 되돌리기는 꺼진다', () => {
    renderApp()

    fireEvent.click(paletteButton('큐'))
    expect(undoButton()).toBeEnabled()
    expect(redoButton()).toBeDisabled()

    fireEvent.click(undoButton())
    expect(undoButton()).toBeDisabled()
    expect(redoButton()).toBeEnabled()

    fireEvent.click(redoButton())
    expect(undoButton()).toBeEnabled()
    expect(redoButton()).toBeDisabled()
  })

  it('AC-24 놓기를 ⌘Z 로 되돌리면 요소가 사라지고 고른 상태가 풀린다. ⇧⌘Z 로 다시 하면 제 이름으로 돌아오지만 고르지는 않는다', () => {
    renderApp()
    fireEvent.click(paletteButton('큐'))
    expect(selectedNames()).toEqual(['SQS, 괜찮음, 대기 0%, 고름'])

    expect(shortcut(UNDO_KEY)).toBe(false)

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    expect(selectedNames()).toEqual([])
    expect(queryCard()).not.toBeInTheDocument()

    expect(shortcut(REDO_KEY)).toBe(false)

    expect(block('SQS')).toBeInTheDocument()
    expect(selectedNames()).toEqual([])
  })

  it('AC-24 화살표 키로 잇달아 옮긴 것은 블록을 떠나지 않아도 ⌘Z 한 번에 처음 자리로 돌아간다', () => {
    renderApp()
    const before = placed('DB')
    fireEvent.click(block('DB'))
    block('DB').focus()
    press('ArrowRight')
    press('ArrowRight')
    press('ArrowDown')

    shortcut(UNDO_KEY)

    expect(placed('DB')).toEqual(before)
    shortcut(REDO_KEY)
    expect(placed('DB')).toEqual({ x: before.x + 40, y: before.y + 20 })
  })

  it('AC-24 AC-25 요소를 지운 것을 되돌리면 같이 지워진 연결도 한 단계로 돌아오고, 다시 하면 함께 지워진다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    fireEvent.click(deleteButton())
    expect(connectionNames()).toHaveLength(4)

    fireEvent.click(undoButton())

    expect(block('API 서버')).toBeInTheDocument()
    expect(connectionNames()).toHaveLength(BASELINE_ARCHITECTURE.connections.length)
    expect(selectedNames()).toEqual([])
    fireEvent.click(redoButton())
    expect(screen.queryByRole('group', { name: /^API 서버,/ })).not.toBeInTheDocument()
    expect(connectionNames()).toHaveLength(4)
  })

  it('AC-24 설정 바꾸기를 되돌리면 고른 요소의 패널 칸이 앞 값을 보인다', () => {
    renderApp()
    fireEvent.click(block('DB'))
    commitPanelField('동시 처리 수', '12')
    expect(panelField('동시 처리 수')).toHaveValue('12')

    fireEvent.click(undoButton())

    expect(panelField('동시 처리 수')).toHaveValue('8')
    expect(selectedNames()).toEqual(['DB, 괜찮음, 사용률 0%, 고름'])
    fireEvent.click(redoButton())
    expect(panelField('동시 처리 수')).toHaveValue('12')
  })

  it('AC-24 이름 바꾸기와 제품 바꾸기도 한 단계씩 되돌린다. 고르는 칸(제품)에 포커스가 있어도 ⌘Z 는 앱이 받는다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    commitPanelField('이름', '웹 서버')
    const product = within(panel()).getByRole('combobox', { name: '제품' })
    product.focus()
    fireEvent.change(product, { target: { value: 'lambda' } })
    expect(product).toHaveValue('lambda')

    expect(shortcut(UNDO_KEY)).toBe(false)
    expect(within(panel()).getByRole('combobox', { name: '제품' })).toHaveValue('eks')
    expect(block('웹 서버')).toBeInTheDocument()

    fireEvent.click(undoButton())
    expect(block('API 서버')).toBeInTheDocument()
  })

  it('AC-24 트래픽을 숫자 칸으로 바꾼 것을 되돌린다(숫자 칸·슬라이더가 앞 값)', () => {
    renderApp()
    typeTraffic('1505')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })
    expect(slider()).toHaveValue('1505')

    fireEvent.click(undoButton())

    expect(slider()).toHaveValue('500')
    expect(trafficInput()).toHaveValue('500')
  })

  // 슬라이더를 포인터로 눌러 values 를 차례로 지나 놓는다
  function dragTraffic(values: readonly number[]): void {
    fireEvent.pointerDown(slider())
    for (const value of values) fireEvent.change(slider(), { target: { value: String(value) } })
    fireEvent.pointerUp(slider())
  }

  it('AC-25 AC-30 트래픽 슬라이더를 끈 한 번(놓을 때까지)은 한 단계이고, 끌어 넣은 값은 10 단위다', () => {
    renderApp()
    dragTraffic([903, 1487])
    expect(slider()).toHaveValue('1490')
    expect(trafficInput()).toHaveValue('1490')
    dragTraffic([1702, 1233])
    expect(slider()).toHaveValue('1230')

    fireEvent.click(undoButton())
    expect(slider()).toHaveValue('1490')

    fireEvent.click(undoButton())
    expect(slider()).toHaveValue('500')
    expect(undoButton()).toBeDisabled()
  })

  it('AC-30 숫자 칸으로 넣은 1505 는 그대로이고, 그 뒤 슬라이더 화살표 키는 10 씩(1515) 움직인다', () => {
    renderApp()
    typeTraffic('1505')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })

    fireEvent.keyDown(slider(), { key: 'ArrowRight' })

    expect(slider()).toHaveValue('1515')
  })

  it('AC-25 트래픽 슬라이더를 화살표 키로 잇달아 움직인 것은 슬라이더를 떠날 때까지 한 단계다', () => {
    renderApp()
    slider().focus()
    fireEvent.keyDown(slider(), { key: 'ArrowRight' })
    fireEvent.keyDown(slider(), { key: 'ArrowRight' })
    fireEvent.keyDown(slider(), { key: 'ArrowRight' })
    expect(slider()).toHaveValue('530')
    slider().blur()

    fireEvent.click(undoButton())

    expect(slider()).toHaveValue('500')
    expect(undoButton()).toBeDisabled()
  })

  it('AC-25 설정 패널의 슬라이더를 끈 한 번은 한 단계다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    const countSlider = within(panel()).getByRole('slider', { name: 'replicas' })
    fireEvent.pointerDown(countSlider)
    fireEvent.change(countSlider, { target: { value: '20' } })
    fireEvent.change(countSlider, { target: { value: '30' } })
    fireEvent.pointerUp(countSlider)

    fireEvent.click(undoButton())

    expect(within(panel()).getByRole('slider', { name: 'replicas' })).toHaveValue('16')
    expect(undoButton()).toBeDisabled()
  })

  it('AC-25 ＋ 로 같이 생긴 요소와 연결은 한 단계로 되돌려지고, 고른 새 요소가 없어져 고른 상태가 풀린다', () => {
    renderApp({ architecture: { duration: 300, regions: seoulOnly(), elements: [BASE_ELEMENTS[0]], connections: [] } })
    fireEvent.click(block('사용자'))
    fireEvent.click(within(canvasRegion()).getByRole('button', { name: '이어 놓기' }))
    fireEvent.click(within(screen.getByRole('group', { name: '이어 놓을 종류' })).getByRole('button', { name: '로드 밸런서' }))
    expect(connectionNames()).toEqual(['호출: 사용자에서 ALB까지'])

    shortcut(UNDO_KEY)

    expect(blockNames()).toHaveLength(1)
    expect(connectionNames()).toEqual([])
    expect(selectedNames()).toEqual([])
  })

  it('AC-26 되돌려도 지난 시간은 그대로 이어지고, 되살아난 요소는 처음 상태(쌓임 0)에서 시작한다', () => {
    const frames = renderApp()
    slideTo(1000)
    chooseSpeed('16배')
    runFor(frames, 10, 16)
    expect(piled('큐')).toBeGreaterThan(0)
    fireEvent.click(block('큐'))
    fireEvent.click(deleteButton())
    runFor(frames, 2, 16)

    fireEvent.click(undoButton())

    expect(elapsed()).toHaveTextContent('0:12')
    expect(piled('큐')).toBe(0)
    runFor(frames, 2, 16)
    expect(elapsed()).not.toHaveTextContent('0:12')
    expect(piled('큐')).toBeGreaterThan(0)
  })

  it.each([
    ['Ctrl+Z 로 되돌리고 Ctrl+Shift+Z 로 다시 한다', { key: 'z', ctrlKey: true }, { key: 'Z', ctrlKey: true, shiftKey: true }],
    ['Ctrl+Z 로 되돌리고 Ctrl+Y 로 다시 한다', { key: 'z', ctrlKey: true }, { key: 'y', ctrlKey: true }],
  ])('AC-24 %s', (_label, undoKey: Shortcut, redoKey: Shortcut) => {
    renderApp()
    fireEvent.click(paletteButton('DB'))

    shortcut(undoKey)
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    shortcut(redoKey)
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
  })

  it('글자 칸·숫자 칸에서 치는 ⌘Z 는 칸의 것이다: 앱은 되돌리지 않고 브라우저 기본 동작도 막지 않는다', () => {
    renderApp()
    fireEvent.click(block('DB'))
    commitPanelField('동시 처리 수', '12')
    panelField('동시 처리 수').focus()

    expect(shortcut(UNDO_KEY)).toBe(true)

    expect(panelField('동시 처리 수')).toHaveValue('12')
    trafficInput().focus()
    expect(shortcut(UNDO_KEY)).toBe(true)
    expect(panelField('동시 처리 수')).toHaveValue('12')
  })

  it('되돌릴 것이 없을 때의 ⌘Z 는 브라우저 기본 동작을 막지 않는다', () => {
    renderApp()

    expect(shortcut(UNDO_KEY)).toBe(true)
    expect(shortcut(REDO_KEY)).toBe(true)
  })

  it('손동작 중(포인터를 누르고 있음)에는 ⌘Z 를 받지 않고, 놓은 뒤에는 받는다', () => {
    renderApp()
    fireEvent.click(paletteButton('DB'))
    fireEvent.pointerDown(block('사용자'))

    shortcut(UNDO_KEY)
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)

    fireEvent.pointerUp(block('사용자'))
    shortcut(UNDO_KEY)
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
  })

  it('누른 채 고른 것이 바뀌어도(블록을 끌면 그 블록을 고른다) 손동작 중이다', () => {
    renderApp()
    fireEvent.click(paletteButton('DB'))
    fireEvent.pointerDown(block('사용자'))
    fireEvent.click(block('사용자'))
    expect(selectedNames()).toEqual([expect.stringMatching(/^사용자, .*고름$/)])

    shortcut(UNDO_KEY)

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
  })

  it('좁은 화면에서는 ⌘Z 가 아무것도 하지 않는다(보기만)', () => {
    const width = manualScreenWidth(true)
    renderApp({ screenWidth: width })
    fireEvent.click(paletteButton('DB'))
    act(() => width.set(false))

    expect(shortcut(UNDO_KEY)).toBe(true)
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
  })

  // 요소가 사라지는 길(지우기·되돌리기)에서 포커스가 그 요소의 블록·＋·패널 칸에 있으면, 그 요소 모양이 고리에서 빠진 id 로
  // 한 번 더 그려진다(#62). 깨지지 않는다
  it('포커스가 있는 블록의 요소가 되돌리기로 사라져도 깨지지 않는다', () => {
    renderApp()
    fireEvent.click(paletteButton('캐시'))
    const placedBlock = block('ElastiCache')
    placedBlock.focus()
    expect(document.activeElement).toBe(placedBlock)

    shortcut(UNDO_KEY)

    expect(screen.queryByRole('group', { name: /^ElastiCache,/ })).not.toBeInTheDocument()
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
  })

  it('지운 요소에 떠 있던 올리면 뜨는 정보는, 되돌려 요소가 되살아나도 포인터가 없으면 다시 뜨지 않는다(#64)', () => {
    renderApp()
    fireEvent.pointerMove(block('API 서버'), { pointerType: 'mouse', clientX: 100, clientY: 120 })
    fireEvent.click(block('API 서버'))
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: 'Delete' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    shortcut(UNDO_KEY)

    expect(block('API 서버')).toBeInTheDocument()
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('포커스가 있는 ＋ 의 요소가 되돌리기로 사라져도 깨지지 않는다', () => {
    renderApp()
    fireEvent.click(paletteButton('캐시'))
    within(canvasRegion()).getByRole('button', { name: '이어 놓기' }).focus()

    shortcut(UNDO_KEY)

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    expect(within(canvasRegion()).queryByRole('button', { name: '이어 놓기' })).not.toBeInTheDocument()
  })

  it('패널 칸(슬라이더)에 포커스가 있는 채 그 요소가 되돌리기로 사라져도 깨지지 않고, 패널은 안내 한 줄이 된다', () => {
    renderApp()
    fireEvent.click(paletteButton('컴퓨트'))
    within(panel()).getByRole('slider', { name: 'replicas' }).focus()

    shortcut(UNDO_KEY)

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    expect(queryCard()).not.toBeInTheDocument()
  })

  it('받지 않는 값을 치던 칸이 있어도 되돌리기 단추를 누르면(칸을 떠남) 칸은 되돌린 값을 보이고 알림이 사라진다', () => {
    renderApp()
    fireEvent.click(block('DB'))
    commitPanelField('동시 처리 수', '12')
    panelField('동시 처리 수').focus()
    commitPanelField('동시 처리 수', '1.5')
    expect(within(panel()).getByText('0 이상의 정수만 받습니다')).toBeInTheDocument()

    undoButton().focus()
    fireEvent.click(undoButton())

    expect(panelField('동시 처리 수')).toHaveValue('8')
    expect(within(panel()).queryByText('0 이상의 정수만 받습니다')).not.toBeInTheDocument()
  })

  it('받는 값을 치던 칸에서 되돌리기 단추를 누르면, 칸을 떠날 때 그 값이 한 단계로 반영된 뒤 그 단계가 되돌려진다', () => {
    renderApp()
    fireEvent.click(block('DB'))
    commitPanelField('동시 처리 수', '12')
    panelField('동시 처리 수').focus()
    fireEvent.change(panelField('동시 처리 수'), { target: { value: '20' } })

    undoButton().focus()
    fireEvent.click(undoButton())

    expect(panelField('동시 처리 수')).toHaveValue('12')
  })
})

describe('SPEC-004 저장과 예시 — 알림 한 줄', () => {
  // 캔버스 안의 알림 한 줄의 알림 영역
  it('AC-37 알림은 알림 영역(role="status")에 뜨고 4초 뒤 사라진다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)
    renderApp({ notices })
    const region = noticeRegion()
    expect(region).toBeEmptyDOMElement()

    act(() => notices.show('캐시를 둔 API 열림'))
    expect(noticeRegion()).toBe(region)
    expect(region).toHaveTextContent('캐시를 둔 API 열림')
    expect(screen.queryByRole('button', { name: '알림 닫기' })).not.toBeInTheDocument()

    act(() => timer.advance(NOTICE_MS))
    expect(region).toBeEmptyDOMElement()
  })

  it('AC-37 알림 저장소를 넣지 않아도 알림의 4초는 앱이 받은 타이머로 센다', () => {
    const timer = manualTimer()
    renderApp({ storage: memoryStorage({ [CURRENT_KEY]: '깨진 글자', ...SEEN_CURRENT }), timer })
    expect(noticeRegion()).toHaveTextContent('저장된 것을 읽지 못해 예시를 열었습니다')
    act(() => timer.advance(NOTICE_MS))
    expect(noticeRegion()).toBeEmptyDOMElement()
    expect(timer.pending).toBe(0)
  })

  it('AC-37 열지 못한 알림은 시간이 지나도 남고 "알림 닫기"를 누르면 없어진다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)
    renderApp({ notices })

    act(() => notices.showUntilClosed('파일을 열지 못했습니다 — bottleneck 파일이 아닙니다'))
    act(() => timer.advance(NOTICE_MS * 3))
    expect(noticeRegion()).toHaveTextContent('파일을 열지 못했습니다 — bottleneck 파일이 아닙니다')

    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
    expect(noticeRegion()).toBeEmptyDOMElement()
    expect(screen.queryByRole('button', { name: '알림 닫기' })).not.toBeInTheDocument()
  })

  it('알림이 떠 있어도 계산은 그대로 간다(지난 시간이 흐른다)', () => {
    const notices = createNoticeStore(manualTimer())
    const frames = renderApp({ notices })

    act(() => notices.showUntilClosed('파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다'))
    runFor(frames, 3, 1)
    expect(noticeRegion()).toHaveTextContent('파일을 열지 못했습니다')
    expect(elapsed()).toHaveTextContent('0:03')
  })
})

describe('SPEC-004 저장과 예시 — 저절로 저장과 다시 열기', () => {
  // 저장소에 쓰인 지금 문서(없으면 null)
  function savedCurrent(storage: KeyValueStorage) {
    return storage.getItem(CURRENT_KEY) === null ? null : loadWorkspace(storage).workspace.current
  }

  // 같은 저장소로 앱을 다시 연다(새로 고침)
  function reopen(props: RenderOptions): ManualFrames {
    cleanup()
    return renderApp(props)
  }

  it('AC-4 저장된 것이 없으면 "큐로 나눈 비동기 작업"이 열리고 고르는 화면 없이 계산이 돈다', () => {
    const frames = renderApp({ storage: memoryStorage() })

    expect(within(screen.getByRole('banner')).getByText('큐로 나눈 비동기 작업')).toBeInTheDocument()
    expect(blockNames()).toHaveLength(FIRST_VISIT.architecture.elements.length)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    runFor(frames, 1, 1)
    expect(elapsed()).toHaveTextContent('0:01')
  })

  it('처음 방문에 손대지 않으면 문서를 저장하지 않는다(본 버전만 적는다, SPEC-007)', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })

    act(() => timer.advance(SAVE_DELAY_MS * 4))
    expect([...storage.items.keys()]).toEqual([SEEN_VERSION_KEY])
  })

  it('AC-1 요소를 놓고 0.5초 뒤 저장되고, 다시 열면 그 요소가 그대로 있다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })

    fireEvent.click(paletteButton('컴퓨트'))
    act(() => timer.advance(SAVE_DELAY_MS - 1))
    expect(savedCurrent(storage)).toBeNull()
    act(() => timer.advance(1))
    expect(savedCurrent(storage)?.architecture.elements).toHaveLength(BASE_ELEMENTS.length + 1)

    reopen({ storage })
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
    expect(block('EKS')).toBeInTheDocument()
  })

  it('AC-2 트래픽·설정값·요소 이름·자리를 바꾼 것도 다시 연 뒤 그대로다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })
    typeTraffic('800')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })
    fireEvent.click(block('API 서버'))
    commitPanelField('자기 일 시간', '120')
    commitPanelField('이름', '앞단 서버')
    block('앞단 서버').focus()
    press('ArrowRight')
    const moved = placed('앞단 서버')
    act(() => timer.advance(SAVE_DELAY_MS))

    reopen({ storage })
    expect(slider()).toHaveValue('800')
    expect(placed('앞단 서버')).toEqual(moved)
    fireEvent.click(block('앞단 서버'))
    expect(panelField('자기 일 시간')).toHaveValue('120')
  })

  it('AC-4 다시 연 문서의 트래픽 슬라이더 끝은 연 문서의 처음 값의 4배다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })
    typeTraffic('800')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })
    act(() => timer.advance(SAVE_DELAY_MS))

    reopen({ storage })
    expect(slider()).toHaveAttribute('max', '3200')
  })

  it('AC-5 다시 연 문서는 지난 시간 0:00 에서 시작하고 되돌리기 단추가 꺼져 있다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    const frames = renderApp({ storage, timer })
    runFor(frames, 3, 1)
    fireEvent.click(paletteButton('컴퓨트'))
    expect(undoButton()).toBeEnabled()
    act(() => timer.advance(SAVE_DELAY_MS))

    reopen({ storage })
    expect(elapsed()).toHaveTextContent('0:00')
    expect(undoButton()).toBeDisabled()
    expect(selectedNames()).toEqual([])
  })

  it('AC-3 고친 직후(0.5초 전) 탭이 가려지면 바로 저장된다', () => {
    const storage = memoryStorage()
    const visibility = manualVisibility()
    renderApp({ storage, visibility })

    fireEvent.click(paletteButton('컴퓨트'))
    expect(savedCurrent(storage)).toBeNull()
    act(() => visibility.set(true))
    expect(savedCurrent(storage)?.architecture.elements).toHaveLength(BASE_ELEMENTS.length + 1)
  })

  it('AC-3 고친 직후(0.5초 전) 페이지가 닫히면(pagehide) 바로 저장된다', () => {
    const storage = memoryStorage()
    const pageHide = manualPageHide()
    renderApp({ storage, pageHide })

    fireEvent.click(paletteButton('컴퓨트'))
    act(() => pageHide.fire())
    expect(savedCurrent(storage)?.architecture.elements).toHaveLength(BASE_ELEMENTS.length + 1)
  })

  it('AC-7 좁은 화면에서 트래픽을 바꾸면 저장되고, 다시 열면 그 값이다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer, screenWidth: manualScreenWidth(false) })

    typeTraffic('700')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })
    act(() => timer.advance(SAVE_DELAY_MS))

    reopen({ storage, screenWidth: manualScreenWidth(false) })
    expect(slider()).toHaveValue('700')
  })

  it('고친 것 표시는 첫 고침에 켜지고, 되돌리기로 처음 값에 돌아가도 켜진 채 저장된다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })

    fireEvent.click(paletteButton('컴퓨트'))
    fireEvent.click(undoButton())
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    act(() => timer.advance(SAVE_DELAY_MS))

    expect(savedCurrent(storage)).toEqual({ ...FIRST_VISIT, modified: true })
  })

  it('AC-39 저장된 것이 깨져 있으면 기준 예시가 열리고 알림이 뜬다. 읽지 못한 값은 덮어써 다시 열면 알림이 없다', () => {
    const storage = memoryStorage({ ...SEEN_CURRENT, [CURRENT_KEY]: '{깨짐' })
    renderApp({ storage })

    expect(within(screen.getByRole('banner')).getByText('큐로 나눈 비동기 작업')).toBeInTheDocument()
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    expect(noticeRegion()).toHaveTextContent('저장된 것을 읽지 못해 예시를 열었습니다')
    expect(savedCurrent(storage)).toEqual(FIRST_VISIT)

    reopen({ storage })
    expect(noticeRegion()).toBeEmptyDOMElement()
  })

  it('AC-38 저장이 실패하면 알림이 한 번 뜨고 고치기는 계속 된다. 실패가 이어지는 동안은 다시 뜨지 않는다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)
    renderApp({ storage: failingStorage(), timer, notices })

    fireEvent.click(paletteButton('컴퓨트'))
    act(() => timer.advance(SAVE_DELAY_MS))
    expect(noticeRegion()).toHaveTextContent('이 브라우저에 저장하지 못했습니다 — 파일로 내보내 두세요')
    act(() => timer.advance(NOTICE_MS))
    expect(noticeRegion()).toBeEmptyDOMElement()

    fireEvent.click(paletteButton('컴퓨트'))
    act(() => timer.advance(SAVE_DELAY_MS))
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 2)
    expect(noticeRegion()).toBeEmptyDOMElement()
  })

  it('AC-38 저장소가 아예 없어도(localStorage 를 못 씀) 앱이 열리고, 고치면 저장 실패 알림이 뜬다', () => {
    const timer = manualTimer()
    const notices = createNoticeStore(timer)
    renderApp({ storage: null, timer, notices })

    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    fireEvent.click(paletteButton('컴퓨트'))
    act(() => timer.advance(SAVE_DELAY_MS))
    expect(noticeRegion()).toHaveTextContent('이 브라우저에 저장하지 못했습니다')
  })

  it('처음 문서를 넘기면 저장소를 읽지 않고 그것으로 연다(테스트가 특정 아키텍처로 시작하는 길)', () => {
    const storage = memoryStorage({ ...SEEN_CURRENT, [CURRENT_KEY]: '{깨짐' })
    renderApp({ storage, architecture: { duration: 300, regions: seoulOnly(), elements: [BASE_ELEMENTS[0]], connections: [] } })

    expect(blockNames()).toHaveLength(1)
    expect(noticeRegion()).toBeEmptyDOMElement()
  })
})

// 위 줄의 이름 단추(위 줄에서 버전 단추 다음. 메뉴가 열리면 그 줄들이 뒤에 온다)
function nameButton(): HTMLElement {
  return within(screen.getByRole('banner')).getAllByRole('button')[1]
}

function docMenu(): HTMLElement {
  return screen.getByRole('group', { name: '이름 메뉴' })
}

function menuRow(name: string): HTMLElement {
  return within(docMenu()).getByRole('button', { name })
}

function docNameField(): HTMLElement {
  return within(docMenu()).getByRole('textbox', { name: '이름' })
}

// 이름 칸에 포커스를 두고 글자를 넣는다. Enter 를 누르거나 칸을 떠나야 반영된다
function typeDocName(text: string): void {
  docNameField().focus()
  fireEvent.change(docNameField(), { target: { value: text } })
}

function noticeText(): string {
  return noticeRegion().textContent ?? ''
}

describe('SPEC-004 저장과 예시 — 이름 메뉴', () => {
  it('AC-8 위 줄의 이름 단추를 누르면 메뉴가 열리고(aria-expanded) 다시 누르면 닫힌다', () => {
    renderApp()
    expect(nameButton()).toHaveAccessibleName('큐로 나눈 비동기 작업')
    expect(nameButton()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()

    fireEvent.click(nameButton())
    expect(nameButton()).toHaveAttribute('aria-expanded', 'true')
    expect(nameButton()).toHaveAttribute('aria-controls', docMenu().id)

    fireEvent.click(nameButton())
    expect(nameButton()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()
  })

  it('AC-9 메뉴에 이름 칸(지금 이름), 저장 상태, 예시 열과 한 줄 설명, 빈 캔버스가 있다', () => {
    renderApp()
    fireEvent.click(nameButton())

    expect(docNameField()).toHaveValue('큐로 나눈 비동기 작업')
    expect(within(docMenu()).getByText('이 브라우저에 저절로 저장됩니다')).toBeInTheDocument()
    const examples = within(docMenu()).getByRole('group', { name: '예시' })
    // 넷째 "자동 확장하는 API"는 셋째 다음, 그다음이 "쉬다가 깨어나는 워커"·"노드를 나눠 쓰는 API 와 워커"·"메모리가 먼저 차는 워커"·"두 리전에 나눈 서비스"·"리전 하나가 죽는 서비스"·"배포하는 동안의 서비스", 빈 캔버스가 끝이다(SPEC-005 AC-41, SPEC-008 AC-32, SPEC-010, SPEC-012 AC-28, SPEC-019 AC-14, SPEC-020 AC-17, SPEC-024 AC-21)
    const names = [...EXAMPLES.map((example) => example.name), '빈 캔버스']
    expect(names.slice(2)).toEqual(['큐로 나눈 비동기 작업', '자동 확장하는 API', '쉬다가 깨어나는 워커', '노드를 나눠 쓰는 API 와 워커', '메모리가 먼저 차는 워커', '두 리전에 나눈 서비스', '리전 하나가 죽는 서비스', '배포하는 동안의 서비스', '빈 캔버스'])
    const rows = within(examples).getAllByRole('button')
    expect(rows).toHaveLength(names.length)
    rows.forEach((row, index) => expect(row).toHaveAccessibleName(names[index]))
    for (const example of EXAMPLES) {
      expect(within(examples).getByRole('button', { name: example.name })).toHaveAccessibleDescription(example.description)
    }
    expect(within(examples).getByRole('button', { name: '빈 캔버스' })).toBeInTheDocument()
  })

  it('AC-13 메뉴가 열리면 포커스는 이름 칸이 아니라 첫 줄(첫 예시)로 간다', () => {
    renderApp()
    fireEvent.click(nameButton())
    expect(menuRow('API 서버 + DB')).toHaveFocus()
  })

  it('AC-10 Esc 는 메뉴만 닫고 포커스가 이름 단추로 돌아간다. 고른 요소는 풀리지 않는다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    fireEvent.click(nameButton())

    press('Escape')
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()
    expect(nameButton()).toHaveFocus()
    expect(selectedNames()).toEqual([expect.stringMatching(/^API 서버,/)])
  })

  it('이름 칸의 Esc 는 친 글자를 버리고 칸에서 끝난다(메뉴는 열린 채)', () => {
    renderApp()
    fireEvent.click(nameButton())
    typeDocName('버릴 이름')

    fireEvent.keyDown(docNameField(), { key: 'Escape' })
    expect(docMenu()).toBeInTheDocument()
    expect(docNameField()).toHaveValue('큐로 나눈 비동기 작업')
  })

  it('AC-11 메뉴 밖을 누르면 닫힌다', () => {
    renderApp()
    fireEvent.click(nameButton())

    fireEvent.pointerDown(canvasRegion())
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()
    expect(nameButton()).toHaveAttribute('aria-expanded', 'false')
  })

  it('메뉴 안을 눌러도 닫히지 않는다', () => {
    renderApp()
    fireEvent.click(nameButton())
    fireEvent.pointerDown(docNameField())
    expect(docMenu()).toBeInTheDocument()
  })

  it('AC-12 이름 칸에서 이름을 바꾸고 Enter 를 누르면 위 줄의 단추 글자가 바뀌고, 0.5초 뒤 저장된다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })
    fireEvent.click(nameButton())

    typeDocName('우리 서비스')
    fireEvent.keyDown(docNameField(), { key: 'Enter' })
    expect(nameButton()).toHaveAccessibleName('우리 서비스')
    act(() => timer.advance(SAVE_DELAY_MS))
    expect(loadWorkspace(storage).workspace.current).toMatchObject({ name: '우리 서비스', modified: true })
  })

  it('AC-12 이름 칸을 비우거나 빈칸만 두면 앞 이름으로 돌아간다. 앞뒤 빈칸은 다듬는다', () => {
    renderApp()
    fireEvent.click(nameButton())

    typeDocName('   ')
    fireEvent.keyDown(docNameField(), { key: 'Enter' })
    expect(docNameField()).toHaveValue('큐로 나눈 비동기 작업')
    expect(nameButton()).toHaveAccessibleName('큐로 나눈 비동기 작업')

    typeDocName('  우리 서비스 ')
    fireEvent.blur(docNameField())
    expect(nameButton()).toHaveAccessibleName('우리 서비스')
    expect(docNameField()).toHaveValue('우리 서비스')
  })

  it('이름을 바꾼 것은 되돌리기에 들어가지 않는다', () => {
    renderApp()
    fireEvent.click(nameButton())
    typeDocName('우리 서비스')
    fireEvent.keyDown(docNameField(), { key: 'Enter' })
    expect(undoButton()).toBeDisabled()
  })

  it('메뉴 밖을 눌러 닫을 때 이름 칸에 쓰던 글자는 칸을 떠난 것처럼 반영된다', () => {
    renderApp()
    fireEvent.click(nameButton())
    typeDocName('우리 서비스')

    fireEvent.pointerDown(canvasRegion())
    expect(nameButton()).toHaveAccessibleName('우리 서비스')
  })

  it('메뉴가 열린 동안 Delete 는 고른 요소를 지우지 않는다(메뉴는 캔버스 조작이 아니다)', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    fireEvent.click(nameButton())

    press('Delete')
    expect(block('API 서버')).toBeInTheDocument()
    expect(docMenu()).toBeInTheDocument()
  })

  it('메뉴가 열린 동안에도 ⌘Z 는 그대로 된다(줄에 포커스가 있을 때)', () => {
    renderApp()
    fireEvent.click(paletteButton('컴퓨트'))
    fireEvent.click(nameButton())

    expect(shortcut(UNDO_KEY)).toBe(false)
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
  })

  it('메뉴가 열려 있어도 계산은 계속 돈다', () => {
    const frames = renderApp()
    fireEvent.click(nameButton())
    runFor(frames, 2, 1)
    expect(elapsed()).toHaveTextContent('0:02')
  })

  it('AC-38 저장이 실패하는 동안 메뉴에 "저장하지 못하고 있습니다"가 보인다', () => {
    const timer = manualTimer()
    renderApp({ storage: failingStorage(), timer, notices: createNoticeStore(timer) })
    fireEvent.click(paletteButton('컴퓨트'))
    act(() => timer.advance(SAVE_DELAY_MS))

    fireEvent.click(nameButton())
    expect(within(docMenu()).getByText('저장하지 못하고 있습니다')).toBeInTheDocument()
    expect(within(docMenu()).queryByText('이 브라우저에 저절로 저장됩니다')).not.toBeInTheDocument()
  })
})

describe('SPEC-004 저장과 예시 — 예시 열기', () => {
  // 메뉴를 열고 줄 하나를 고른다
  function openFromMenu(name: string): void {
    fireEvent.click(nameButton())
    fireEvent.click(menuRow(name))
  }

  it.each(EXAMPLES.map((example) => [example.name, example] as const))(
    'AC-16 "%s" 를 고르면 그 구성(요소·연결)대로 열리고, 이름이 위 줄에, 알림 "〈이름〉 열림"이 뜬다',
    (name, example) => {
      // 손대지 않은 "큐로 나눈 비동기 작업"(처음 방문)에서 그것을 고르면 열지 않으므로(AC-30) 그때만 다른 구성으로 시작한다
      renderApp(example.id === 'asyncQueue' ? { architecture: exampleById('apiDb').architecture } : {})
      openFromMenu(name)

      expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()
      expect(nameButton()).toHaveAccessibleName(name)
      expect(blockNames().map((label) => label?.split(',')[0])).toEqual(example.architecture.elements.map((element) => element.name))
      expect(within(canvasRegion()).getAllByRole('img')).toHaveLength(example.architecture.connections.length)
      const user = example.architecture.elements.find(({ kind }) => kind === 'source')
      expect(screen.getByRole('slider', { name: `${user?.name} 트래픽` })).toHaveValue(String(sliderValueOf(example.architecture)))
      expect(noticeText()).toBe(`${name} 열림`)
    },
  )

  it('예시를 연 뒤 포커스는 이름 단추에 있다(키보드로 이어 쓸 수 있게)', () => {
    renderApp()
    openFromMenu('API 서버 + DB')
    expect(nameButton()).toHaveFocus()
  })

  it('AC-28 다른 것을 열면 지난 시간이 0:00 이 되고, 고른 것이 풀리고, 되돌리기 단추가 꺼진다', () => {
    const frames = renderApp()
    runFor(frames, 3, 1)
    fireEvent.click(paletteButton('컴퓨트'))
    fireEvent.click(block('API 서버'))
    expect(undoButton()).toBeEnabled()

    openFromMenu('캐시를 둔 API')
    expect(elapsed()).toHaveTextContent('0:00')
    expect(selectedNames()).toEqual([])
    expect(undoButton()).toBeDisabled()
    // 새 고리의 첫 프레임은 시작 시각만 잡는다
    runFor(frames, 1.5, 1)
    expect(elapsed()).toHaveTextContent('0:01')
  })

  it('AC-29 다른 것을 연 뒤 트래픽 슬라이더의 끝이 새 문서 처음 값의 4배다', () => {
    renderApp()
    slideTo(1900)
    openFromMenu('API 서버 + DB')
    expect(slider()).toHaveValue('200')
    expect(slider()).toHaveAttribute('max', '800')
  })

  it('다른 것을 열어도 멈춤·빠르기는 그대로다', () => {
    const frames = renderApp()
    chooseSpeed('4배')
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))

    openFromMenu('API 서버 + DB')
    expect(screen.getByRole('button', { name: '이어 가기' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '4배' })).toBeChecked()
    runFor(frames, 2, 4)
    expect(elapsed()).toHaveTextContent('0:00')
  })

  it('AC-30 지금 열린 손대지 않은 예시 줄에 표시가 있고, 다시 고르면 메뉴만 닫힌다(지난 시간이 이어지고 알림이 없다)', () => {
    const frames = renderApp()
    runFor(frames, 3, 1)
    fireEvent.click(nameButton())
    expect(menuRow('큐로 나눈 비동기 작업')).toHaveAttribute('aria-current', 'true')
    expect(menuRow('API 서버 + DB')).not.toHaveAttribute('aria-current')

    fireEvent.click(menuRow('큐로 나눈 비동기 작업'))
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()
    expect(elapsed()).toHaveTextContent('0:03')
    expect(noticeText()).toBe('')
    expect(nameButton()).toHaveFocus()
  })

  it('고친 예시에는 표시가 없고, 같은 예시를 고르면 처음 값으로 열리며 고치던 것은 방금 것 칸(bottleneck.kept)에 저장된다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })
    fireEvent.click(paletteButton('컴퓨트'))

    fireEvent.click(nameButton())
    expect(menuRow('큐로 나눈 비동기 작업')).not.toHaveAttribute('aria-current')
    fireEvent.click(menuRow('큐로 나눈 비동기 작업'))
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length)
    expect(noticeText()).toBe('큐로 나눈 비동기 작업 열림 · 방금 것은 메뉴에 남았습니다')

    act(() => timer.advance(SAVE_DELAY_MS))
    expect(storage.items.has(KEPT_KEY)).toBe(true)
    expect(loadWorkspace(storage).workspace.kept?.architecture.elements).toHaveLength(BASE_ELEMENTS.length + 1)
    expect(loadWorkspace(storage).workspace.current).toEqual(FIRST_VISIT)
  })

  it('키보드로 옮기던 블록(묶음이 열린 채)에서 예시를 열어도 옮긴 자리까지 방금 것에 들어간다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })
    fireEvent.click(block('API 서버'))
    block('API 서버').focus()
    press('ArrowRight')
    const moved = placed('API 서버')

    openFromMenu('API 서버 + DB')
    act(() => timer.advance(SAVE_DELAY_MS))
    const kept = loadWorkspace(storage).workspace.kept
    expect(kept?.architecture.elements.find((element) => element.name === 'API 서버')).toMatchObject(moved)
    expect(undoButton()).toBeDisabled()
  })

  it('AC-21 빈 캔버스를 열면 요소가 없고 이름은 "이름 없는 아키텍처"이며 안내 문장이 보인다', () => {
    renderApp()
    openFromMenu('빈 캔버스')

    expect(nameButton()).toHaveAccessibleName('이름 없는 아키텍처')
    expect(within(canvasRegion()).queryAllByRole('group')).toHaveLength(0)
    expect(within(canvasRegion()).getByText('오른쪽 줄에서 요소를 끌어다 놓으세요')).toBeInTheDocument()
    expect(noticeText()).toBe('이름 없는 아키텍처 열림')
  })

  it('손대지 않은 빈 캔버스 줄에 표시가 있다', () => {
    renderApp()
    openFromMenu('빈 캔버스')
    fireEvent.click(nameButton())
    expect(menuRow('빈 캔버스')).toHaveAttribute('aria-current', 'true')
  })

  it('AC-14 좁은 화면에서도 메뉴로 예시를 열 수 있고, "빈 캔버스"는 없다', () => {
    renderApp({ screenWidth: manualScreenWidth(false) })
    fireEvent.click(nameButton())
    expect(within(docMenu()).queryByRole('button', { name: '빈 캔버스' })).not.toBeInTheDocument()

    fireEvent.click(menuRow('캐시를 둔 API'))
    expect(nameButton()).toHaveAccessibleName('캐시를 둔 API')
    expect(blockNames()).toHaveLength(exampleById('cachedApi').architecture.elements.length)
  })

  it('다른 것을 열면 열려 있던 ＋ 의 종류 판이 남지 않는다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    fireEvent.click(screen.getByRole('button', { name: '이어 놓기' }))
    expect(screen.getByRole('button', { name: '이어 놓기' })).toHaveAttribute('aria-expanded', 'true')

    openFromMenu('API 서버 + DB')
    expect(screen.queryByRole('button', { name: '이어 놓기' })).not.toBeInTheDocument()
  })

  it('문제 목록 화면에서도 이름 메뉴로 예시를 열어 캔버스로 돌아올 수 있다', () => {
    renderApp({ architecture: BROKEN })
    openFromMenu('API 서버 + DB')
    expect(blockNames()).toHaveLength(exampleById('apiDb').architecture.elements.length)
  })
})

describe('SPEC-004 저장과 예시 — 방금 것', () => {
  const KEPT_NOTE = ' · 방금 것은 메뉴에 남았습니다'

  function openFromMenu(name: string): void {
    fireEvent.click(nameButton())
    fireEvent.click(menuRow(name))
  }

  // 메뉴를 열고 방금 것 줄을 누른다
  function restoreFromMenu(): void {
    fireEvent.click(nameButton())
    fireEvent.click(keptRow())
  }

  function keptRow(): HTMLElement {
    return menuRow('방금 것 되살리기')
  }

  function queryKeptRow(): HTMLElement | null {
    return within(docMenu()).queryByRole('button', { name: '방금 것 되살리기' })
  }

  // 처음 방문 문서에 컴퓨트 하나를 놓고(고친 것) "API 서버 + DB" 를 연다 → 방금 것은 고치던 "큐로 나눈 비동기 작업"
  function keepPlaced(): void {
    fireEvent.click(paletteButton('컴퓨트'))
    openFromMenu('API 서버 + DB')
  }

  it('AC-22 고친 문서에서 예시를 열면 묻지 않고 열리고, 알림에 "방금 것은 메뉴에 남았습니다"가 붙는다', () => {
    renderApp()
    keepPlaced()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(nameButton()).toHaveAccessibleName('API 서버 + DB')
    expect(noticeText()).toBe(`API 서버 + DB 열림${KEPT_NOTE}`)
  })

  it('방금 것이 없으면 메뉴에 방금 것 줄이 없다', () => {
    renderApp()
    fireEvent.click(nameButton())
    expect(queryKeptRow()).not.toBeInTheDocument()
  })

  it('AC-23 그 뒤 메뉴에 "방금 것 되살리기"(설명은 방금 것의 이름)가 예시보다 먼저 있고, 메뉴가 열리면 포커스가 그 줄로 간다', () => {
    renderApp()
    keepPlaced()

    fireEvent.click(nameButton())
    expect(keptRow()).toHaveAccessibleDescription('큐로 나눈 비동기 작업')
    expect(keptRow()).toHaveFocus()
    expect(within(docMenu()).getAllByRole('button')[0]).toBe(keptRow())
  })

  it('AC-23 방금 것 되살리기를 누르면 고치던 문서(더한 요소 포함)가 돌아오고, 알림 "〈이름〉 열림", 포커스는 이름 단추, 방금 것 칸은 빈다', () => {
    renderApp()
    keepPlaced()

    restoreFromMenu()
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()
    expect(nameButton()).toHaveAccessibleName('큐로 나눈 비동기 작업')
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
    expect(blockNames()).toContainEqual(expect.stringMatching(/^EKS,/))
    expect(noticeText()).toBe('큐로 나눈 비동기 작업 열림')
    expect(nameButton()).toHaveFocus()
    fireEvent.click(nameButton())
    expect(queryKeptRow()).not.toBeInTheDocument()
  })

  it('AC-28 되살려도 다른 것 열기의 규칙대로 지난 시간이 0:00 이 되고, 고른 것이 풀리고, 되돌리기 단추가 꺼진다', () => {
    const frames = renderApp()
    keepPlaced()
    runFor(frames, 3, 1)
    fireEvent.click(block('API 서버'))
    fireEvent.click(paletteButton('컴퓨트'))
    expect(undoButton()).toBeEnabled()

    restoreFromMenu()
    expect(elapsed()).toHaveTextContent('0:00')
    expect(selectedNames()).toEqual([])
    expect(undoButton()).toBeDisabled()
  })

  it('AC-24 손대지 않은 문서에서 다른 것을 열면 방금 것 칸이 바뀌지 않고 알림에 뒷말이 없다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })
    keepPlaced()

    openFromMenu('캐시를 둔 API')
    expect(noticeText()).toBe('캐시를 둔 API 열림')
    fireEvent.click(nameButton())
    expect(keptRow()).toHaveAccessibleDescription('큐로 나눈 비동기 작업')
    act(() => timer.advance(SAVE_DELAY_MS))
    expect(loadWorkspace(storage).workspace.kept?.architecture.elements).toHaveLength(BASE_ELEMENTS.length + 1)
  })

  it('AC-25 방금 것은 저장되어 새로 고친 뒤에도 메뉴에 있고 되살릴 수 있다', () => {
    const storage = memoryStorage()
    const timer = manualTimer()
    renderApp({ storage, timer })
    keepPlaced()
    act(() => timer.advance(SAVE_DELAY_MS))
    cleanup()

    renderApp({ storage })
    expect(nameButton()).toHaveAccessibleName('API 서버 + DB')
    restoreFromMenu()
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
  })

  it('AC-26 되살린 문서는 고친 것이라 예시 줄에 표시가 없고, 건드리지 않고 다른 예시를 열어도 방금 것 칸에 다시 들어간다', () => {
    renderApp()
    keepPlaced()
    restoreFromMenu()

    fireEvent.click(nameButton())
    expect(menuRow('큐로 나눈 비동기 작업')).not.toHaveAttribute('aria-current')
    fireEvent.click(menuRow('캐시를 둔 API'))
    expect(noticeText()).toBe(`캐시를 둔 API 열림${KEPT_NOTE}`)
    restoreFromMenu()
    expect(blockNames()).toHaveLength(BASE_ELEMENTS.length + 1)
  })

  it('AC-27 고친 문서에서 방금 것을 되살리면 둘이 자리를 바꾼다(알림에 뒷말, 메뉴의 방금 것은 고치던 문서)', () => {
    renderApp()
    keepPlaced()
    fireEvent.click(nameButton())
    typeDocName('우리 서비스')
    fireEvent.keyDown(docNameField(), { key: 'Enter' })
    fireEvent.click(nameButton())

    restoreFromMenu()
    expect(nameButton()).toHaveAccessibleName('큐로 나눈 비동기 작업')
    expect(noticeText()).toBe(`큐로 나눈 비동기 작업 열림${KEPT_NOTE}`)
    fireEvent.click(nameButton())
    expect(keptRow()).toHaveAccessibleDescription('우리 서비스')

    fireEvent.click(keptRow())
    expect(nameButton()).toHaveAccessibleName('우리 서비스')
    expect(blockNames()).toHaveLength(exampleById('apiDb').architecture.elements.length)
  })

  it('좁은 화면에서도 트래픽을 고친 뒤 다른 것을 열면 방금 것 줄이 보이고 되살릴 수 있다', () => {
    renderApp({ screenWidth: manualScreenWidth(false) })
    typeTraffic('700')
    fireEvent.keyDown(trafficInput(), { key: 'Enter' })
    openFromMenu('API 서버 + DB')

    restoreFromMenu()
    expect(nameButton()).toHaveAccessibleName('큐로 나눈 비동기 작업')
    expect(slider()).toHaveValue('700')
  })
})

// 예시의 발생원 처음 초당 요청 수
function sliderValueOf(architecture: Architecture): number {
  const source = architecture.elements.find((element) => element.kind === 'source')
  return source?.kind === 'source' ? source.settings.requestsPerSecond : 0
}
