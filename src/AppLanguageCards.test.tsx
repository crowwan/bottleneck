// SPEC-021 카드와 조각의 글자: 카드 · 조작 조각과 트래픽 판 · 이름 메뉴 · 비용 내역 · 알림이 열린 채로 바뀌고, 손대지 않은 예시의 이름이 따라 바뀐다.
// 캔버스 쪽과 알아보기 · 새로운 기능의 글은 다른 사전이라 뺀다(src/test/koreanLeft.ts 의 OTHERS_IN_PIECES)
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { exampleById, type ExampleId } from './sim/examples'
import { baselineAt } from './test/architectures'
import { openGroup, openTraffic, queryCard } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { koreanLeft, OTHERS_IN_PIECES } from './test/koreanLeft'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'
import { CURRENT_KEY } from './workspace/storage'

type Start = { example?: ExampleId; architecture?: Architecture; wide?: boolean; seconds?: number }

function renderApp({ example = 'asyncQueue', architecture = exampleById(example).architecture, wide = true, seconds = 0 }: Start = {}) {
  const [frames, storage, timer] = [manualFrames(), memoryStorage(), manualTimer()]
  render(
    <App
      initialDocument={{ ...documentFromExample(exampleById(example)), architecture }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={storage}
      timer={timer}
      pageHide={manualPageHide()}
    />,
  )
  act(() => {
    frames.advance(0)
    for (let count = 0; count < seconds * 2; count += 1) frames.advance(500)
  })
  return { frames, storage, timer }
}

const canvas = () => screen.getByRole('region', { name: /^(캔버스|Canvas)$/ })
const block = (name: string) => within(canvas()).getByRole('group', { name: new RegExp(`^${name},`) })
const pick = (name: string) => fireEvent.click(block(name))
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const toEnglish = () => press('Switch to English')
const toKorean = () => press('한국어로 바꾸기')
const elapsed = () => screen.getByRole('timer', { name: /^(지난 시간|Elapsed time)$/ }).textContent
function card(): HTMLElement {
  const found = queryCard()
  if (found === null) throw new Error('카드가 없다')
  return found
}

const leftIn = (root: Element | null) => (root === null ? ['그리지 않았다'] : koreanLeft(root, OTHERS_IN_PIECES))
const piece = (place: string) => document.querySelector(`.piece[data-place="${place}"]`)
const nameButton = () => within(screen.getByRole('banner')).getAllByRole('button')[1]
const firstNames = () => within(canvas()).getAllByRole('group').map((each) => each.getAttribute('aria-label')?.split(',')[0])

function unfoldAll(): void {
  for (const head of card().querySelectorAll('.panel-fold-head[aria-expanded="false"]')) fireEvent.click(head)
}

// 멈춘 채로 고르고 묶음을 모두 편다
function pauseAnd(select: () => void): void {
  press('멈춤')
  select()
  unfoldAll()
}

describe('SPEC-021 카드와 조각의 글자', () => {
  it.each([
    ['autoscaleApi', 'API 서버', ['Processing', 'Requests', 'Pod scaling', 'Concurrency per instance', 'Service time', 'Scaling method', 'Scale-up step', 'Cluster settings']],
    ['idleWorker', '워커', ['Target per pod', 'Wake interval', 'Up to double']],
    ['asyncQueue', '캐시', ['Product', 'Hit rate', 'Rate limit (per second)']],
    ['asyncQueue', '큐', ['Max wait time']],
    ['asyncQueue', '외부 AI API', ['Rate limit (per minute)']],
    ['asyncQueue', '사용자', ['Location']],
    ['regionOutage', 'Route 53', ['Routing policy', 'Failure threshold', 'Failover takes 150 s = 30 s × 3 + TTL 60 s']],
  ] as const)('AC-5 AC-9 멈춘 채로 바꾸면 %s 의 카드 %s 에 앞 언어가 남지 않는다', (example, name, texts) => {
    renderApp({ example, seconds: 5 })
    pauseAnd(() => pick(name))
    expect(koreanLeft(card(), OTHERS_IN_PIECES).length).toBeGreaterThan(0)
    toEnglish()
    expect(leftIn(card())).toEqual([])
    for (const text of texts) expect(within(card()).getAllByText(text).length).toBeGreaterThan(0)
    toKorean()
    expect(within(card()).getByRole('button', { name: '지우기' })).toBeInTheDocument()
  })

  it('AC-5 연결 · 클러스터 · 여럿의 카드', () => {
    renderApp({ example: 'autoscaleApi', seconds: 5 })
    pauseAnd(() => fireEvent.click(within(canvas()).getByRole('img', { name: /^호출: ALB/ })))
    toEnglish()
    expect(within(card()).getByRole('heading', { name: 'From ALB to API server' })).toBeInTheDocument()
    expect(within(card()).getByText(/^Share of 1 outgoing call$/)).toBeInTheDocument()
    expect(leftIn(card())).toEqual([])

    fireEvent.click(document.querySelector('.cluster-frame button') ?? canvas())
    unfoldAll()
    expect(within(card()).getByText('Node startup time')).toBeInTheDocument()
    expect(leftIn(card())).toEqual([])

    pick('ALB')
    fireEvent.click(block('DB'), { shiftKey: true })
    expect(within(card()).getByRole('heading', { name: '2 elements' })).toBeInTheDocument()
    expect(within(card()).getByRole('button', { name: 'Duplicate' })).toBeInTheDocument()
    expect(leftIn(card())).toEqual([])
  })

  it('AC-9 클러스터 안의 노드의 카드', () => {
    renderApp({ example: 'autoscaleApi', seconds: 5 })
    press('클러스터 안으로 들어가기')
    toEnglish()
    fireEvent.click(card().querySelector('.panel-fold-head') ?? canvas())
    fireEvent.click(card().querySelectorAll('.panel-picks')[1].querySelector('button') ?? canvas())
    const now = within(card()).getByRole('group', { name: 'Current values' })
    expect([within(now).getByText('Instance type'), within(now).getByText('3 pods'), within(card()).getByRole('button', { name: 'Cluster settings' })]).toHaveLength(3)
    expect(screen.getByRole('navigation', { name: 'Current location' })).toBeInTheDocument()
  })

  it('AC-5 조작 조각 · 트래픽 판 · 비용 내역 · 이름 메뉴', () => {
    renderApp({ seconds: 5 })
    openTraffic()
    toEnglish()
    expect(within(screen.getByRole('group', { name: 'Traffic' })).getByRole('slider', { name: 'Users traffic' })).toHaveAttribute('aria-valuetext', '500 req/s')
    expect(screen.getByRole('group', { name: 'Traffic' })).toHaveTextContent('Duration')
    expect(leftIn(piece('controls'))).toEqual([])

    press(/^Cost \$[\d.]+\/hr, \$[\d,]+\/mo\. Show breakdown$/)
    expect(screen.getByRole('group', { name: 'Cost breakdown' })).toHaveTextContent(/On-demand prices in the Seoul Region, checked \d{4}-\d{2}-\d{2}/)
    expect(leftIn(piece('summary'))).toEqual([])

    fireEvent.click(nameButton())
    expect(leftIn(document.querySelector('.doc-name-menu'))).toEqual([])
    expect(within(screen.getByRole('group', { name: 'Document menu' })).getByRole('button', { name: 'Async jobs behind a queue' })).toHaveAttribute('aria-current', 'true')
  })

  it('AC-9 단축키 창의 줄', () => {
    renderApp()
    toEnglish()
    press('Keyboard shortcuts')
    const [edit, view] = [screen.getByRole('region', { name: 'Edit' }), screen.getByRole('region', { name: 'View' })]
    expect(leftIn(edit)).toEqual([])
    expect(koreanLeft(view, { except: ['^알아보기$'] })).toEqual([])
  })

  it('AC-9 문제 목록 화면의 문장과 조작 조각', () => {
    const baseline = baselineAt(500)
    renderApp({ architecture: { ...baseline, connections: [...baseline.connections, { ...baseline.connections[0], id: 'again' }] } })
    toEnglish()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Connection again: a second connection between the same two elements'])
    expect(leftIn(piece('controls'))).toEqual([])
  })

  it('AC-5 좁은 화면의 위 줄과 조작 줄', () => {
    renderApp({ wide: false })
    press('멈춤')
    toEnglish()
    expect(leftIn(screen.getByRole('contentinfo'))).toEqual([])
    expect(within(screen.getByRole('contentinfo')).getByRole('button', { name: 'Resume' })).toBeInTheDocument()
    expect(leftIn(document.querySelector('.cost-menu'))).toEqual([])
  })

  it('AC-4 도는 중에 바꿔도 지난 시간 · 고른 것 · 펼친 묶음 · 되돌리기 기록이 그대로다', () => {
    const { frames } = renderApp({ example: 'autoscaleApi', seconds: 20 })
    pick('API 서버')
    openGroup('파드 확장')
    const max = within(card()).getByRole('textbox', { name: 'maxReplicas' })
    fireEvent.change(max, { target: { value: '12' } })
    fireEvent.keyDown(max, { key: 'Enter' })
    const before = elapsed()

    toEnglish()

    const { getByRole } = within(card())
    expect(getByRole('button', { name: 'Pod scaling' })).toHaveAttribute('aria-expanded', 'true')
    expect(getByRole('button', { name: 'Processing' })).toHaveAttribute('aria-expanded', 'false')
    expect(getByRole('textbox', { name: 'maxReplicas' })).toHaveValue('12')
    expect(elapsed()).toBe(before)
    act(() => frames.advance(500))
    act(() => frames.advance(500))
    expect(elapsed()).not.toBe(before)
    press('Undo')
    expect(getByRole('textbox', { name: 'maxReplicas' })).toHaveValue('30')
  })
})

describe('SPEC-021 떠 있는 알림', () => {
  it('AC-5 다른 것을 열었다는 알림이 이름까지 바뀌고, 남은 시간은 그대로다', () => {
    const { timer } = renderApp()
    pick('DB')
    fireEvent.keyDown(document, { key: 'Delete' })
    fireEvent.click(nameButton())
    press('캐시를 둔 API')
    expect(noticeText()).toBe('캐시를 둔 API 열림 · 방금 것은 메뉴에 남았습니다')
    act(() => timer.advance(3000))
    toEnglish()
    expect(noticeText()).toBe('Opened API with a cache · The previous document is still in the menu')
    act(() => timer.advance(1000))
    expect(noticeText()).toBe('')
  })

  it('AC-5 이을 수 없다는 알림의 요소 이름도 바뀐다. 다음에 놓으면 거둔다', () => {
    renderApp()
    press('멈춤')
    pick('캐시')
    fireEvent.keyDown(document, { key: '1', code: 'Digit1' })
    expect(noticeText()).toBe('캐시 뒤에 발생원은 이어 놓을 수 없습니다')
    toEnglish()
    expect(noticeText()).toBe('Traffic source cannot be connected after Cache')
    fireEvent.keyDown(document, { key: '6', code: 'Digit6' })
    expect(within(card()).getByRole('textbox', { name: 'Name' })).toHaveValue('RDS small')
    expect(noticeText()).toBe('')
  })
})

describe('SPEC-021 예시와 요소의 이름', () => {
  it('AC-11 손대지 않은 예시는 문서와 요소의 이름이 바뀌고 시험은 이어 돈다. 되돌릴 것은 없고 저장된 것도 바뀐 이름이다', () => {
    const { frames, storage, timer } = renderApp({ seconds: 20 })
    pick('API 서버')
    const [before, node] = [elapsed(), block('API 서버')]

    toEnglish()

    expect(nameButton()).toHaveAccessibleName('Async jobs behind a queue')
    expect(firstNames()).toEqual(['Users', 'ALB', 'API server', 'Cache', 'DB', 'Queue', 'Job worker', 'External AI API'])
    expect(block('API server')).toBe(node)
    expect(within(card()).getByRole('textbox', { name: 'Name' })).toHaveValue('API server')
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
    expect(elapsed()).toBe(before)
    act(() => frames.advance(500))
    act(() => frames.advance(500))
    expect(elapsed()).not.toBe(before)
    act(() => timer.advance(500))
    expect(storage.items.get(CURRENT_KEY)).toContain('Async jobs behind a queue')
    expect(storage.items.get(CURRENT_KEY)).toContain('"modified":false')

    toKorean()
    expect(nameButton()).toHaveAccessibleName('큐로 나눈 비동기 작업')
    expect(block('API 서버')).toBe(node)
  })

  it('AC-11 멈춘 채 바꿔도 요약의 무너진 곳까지 바뀐 이름이다', () => {
    renderApp({ example: 'regionOutage', seconds: 200 })
    press('멈춤')
    const answer = () => screen.getByRole('region', { name: /^(요약|Summary)$/ }).querySelector('[role="status"]')?.textContent
    expect(answer()).toBe('먼저 무너진 곳 API 서버')
    toEnglish()
    expect(answer()).toBe('Bottleneck API server')
  })

  it('AC-11 고친 문서는 이름이 그대로다', () => {
    renderApp()
    pick('DB')
    fireEvent.keyDown(document, { key: 'Delete' })
    toEnglish()
    expect(nameButton()).toHaveAccessibleName('큐로 나눈 비동기 작업')
    expect(firstNames()).toContain('API 서버')
    press('Undo')
    expect(block('DB')).toBeInTheDocument()
  })

  it('AC-10 영어 화면에서 연 예시 · 놓은 요소 · 바꾼 제품 · 빈 캔버스의 이름이 영어다', () => {
    renderApp()
    toEnglish()
    fireEvent.click(nameButton())
    press('Worker that scales from zero')
    expect(firstNames()).toEqual(['Users', 'API server', 'Queue', 'Worker', 'DB'])
    fireEvent.click(nameButton())
    press('Blank canvas')
    expect(nameButton()).toHaveAccessibleName('Untitled architecture')
    press('Database')
    expect(within(card()).getByRole('textbox', { name: 'Name' })).toHaveValue('RDS small')
    fireEvent.change(within(card()).getByRole('combobox', { name: 'Product' }), { target: { value: 'rdsLarge' } })
    expect(within(card()).getByRole('textbox', { name: 'Name' })).toHaveValue('RDS large')
  })
})

function noticeText(): string | null {
  return document.querySelector('.notice [role="status"]')?.textContent ?? null
}
