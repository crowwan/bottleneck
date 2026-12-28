// SPEC-021 언어 단추: 화면을 다시 열지 않고 글자가 바뀐다. 옮긴 영역(블록 · 요약 · 놓기 조각)에서 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { LANGUAGE_KEY } from './language/chosenLanguage'
import type { Architecture } from './sim/architecture'
import { exampleById } from './sim/examples'
import { baselineAt } from './test/architectures'
import { queryCard } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const TO_ENGLISH = 'Switch to English'
const TO_KOREAN = '한국어로 바꾸기'

afterEach(() => vi.unstubAllEnvs())

// 기준 예시를 초당 1,500 으로 seconds 초 돌린다(DB 가 먼저 무너지고 큐가 쌓인다)
function renderApp({ architecture = baselineAt(1500), wide = true, seconds = 0 }: { architecture?: Architecture; wide?: boolean; seconds?: number } = {}) {
  const frames = manualFrames()
  const storage = memoryStorage()
  render(
    <App
      initialDocument={{ ...documentFromExample(exampleById('asyncQueue')), architecture }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={storage}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => {
    frames.advance(0)
    for (let count = 0; count < seconds * 2; count += 1) frames.advance(500)
  })
  return { frames, storage }
}

// 같은 앞·뒤가 이어진 아키텍처: 검사를 통과하지 못해 문제 목록이 보인다
function broken(): Architecture {
  const baseline = baselineAt(500)
  return { ...baseline, connections: [...baseline.connections, { ...baseline.connections[0], id: 'again' }] }
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const canvas = () => screen.getByRole('region', { name: /^(캔버스|Canvas)$/ })
const answer = () => within(screen.getByRole('region', { name: '요약' })).getByRole('status')
const timer = () => screen.getByRole('timer', { name: /^(지난 시간|Elapsed time)$/ })

describe('SPEC-021 영어로 보기 — 언어 단추', () => {
  it('AC-3 AC-6 누르면 다시 열지 않고 바뀌고, 포커스가 단추에 남으며, 단추 · 문서의 언어 · 탭의 제목이 따라온다', () => {
    const { storage } = renderApp()
    const button = screen.getByRole('button', { name: TO_ENGLISH })
    expect(button).toHaveAttribute('lang', 'en')
    expect(document.documentElement.lang).toBe('ko')
    const alb = within(canvas()).getByRole('group', { name: /^ALB,/ })
    document.title = ''

    fireEvent.click(button)

    expect(screen.getByRole('button', { name: TO_KOREAN })).toBe(button)
    expect(button).toHaveFocus()
    expect(button).toHaveAttribute('lang', 'ko')
    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toBe('bottleneck')
    expect(within(canvas()).getByRole('group', { name: /^ALB,/ })).toBe(alb)
    expect(storage.items.get(LANGUAGE_KEY)).toBe('en')

    press(TO_KOREAN)
    expect(document.documentElement.lang).toBe('ko')
    expect(screen.getByRole('group', { name: '요소 놓기' })).toBeInTheDocument()
  })

  it('AC-3 단추는 놓기 조각의 알아보기와 단축키 사이에 있다', () => {
    renderApp()
    const tools = within(screen.getByRole('region', { name: '놓기' })).getAllByRole('button').slice(8)
    expect(tools.map((tool) => tool.getAttribute('aria-label'))).toEqual(['되돌리기', '다시 하기', '알아보기', TO_ENGLISH, '단축키'])
  })

  it('AC-5 멈춘 채로 바꿔도 블록 · 요약 · 놓기 조각에 앞 언어가 남지 않고, 지난 시간은 그대로다', () => {
    const { frames } = renderApp({ seconds: 60 })
    press('멈춤')
    expect(answer()).toHaveTextContent('먼저 무너진 곳 DB')
    const before = timer().textContent

    press(TO_ENGLISH)

    const blocks = within(canvas()).getAllByRole('group').map((block) => block.getAttribute('aria-label') ?? '')
    const words = blocks.map((name) => name.slice(name.indexOf(',')))
    expect(words.length).toBe(8)
    expect(words.filter((text) => /[가-힣]/.test(text))).toEqual([])
    expect(words).toEqual(expect.arrayContaining([', Healthy, 1,500 req/s', expect.stringMatching(/^, Bottleneck, Utilization \d+%$/), expect.stringMatching(/^, Cascading failure, /)]))
    expect(within(canvas()).getByText('Bottleneck')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Summary' }).querySelector('.summary-brief')?.textContent).toMatch(/^Bottleneck DBResponse time .* m?sError rate \d+(\.\d)?%$/)
    const palette = screen.getByRole('region', { name: 'Palette' })
    expect(within(palette).getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.querySelector('span')?.textContent)).toEqual([
      'Traffic source', 'Load balancer', 'Compute', 'Queue', 'Cache', 'Database', 'External API', 'DNS', 'Undo', 'Redo', 'Learn', TO_KOREAN, 'Keyboard shortcuts',
    ])
    expect(within(palette).getByRole('group', { name: 'Add elements' })).toBeInTheDocument()

    expect(timer().textContent).toBe(before)
    act(() => frames.advance(500))
    expect(timer().textContent).toBe(before)
  })

  it('AC-4 도는 중에 바꾸면 시험이 이어지고 고른 것 · 카드 · 되돌리기 기록이 그대로다', () => {
    const { frames } = renderApp({ seconds: 20 })
    fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: '캐시' }))
    const card = queryCard()
    expect(card).not.toBeNull()
    const before = timer().textContent

    press(TO_ENGLISH)

    expect(queryCard()).toBe(card)
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled()
    expect(within(canvas()).getByRole('group', { name: /, selected$/ })).toBeInTheDocument()
    expect(timer().textContent).toBe(before)
    act(() => {
      frames.advance(500)
      frames.advance(500)
    })
    expect(timer().textContent).not.toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(within(canvas()).getAllByRole('group')).toHaveLength(8)
  })

  it('AC-5 연결의 읽히는 이름에 든 방식의 이름도 바뀐다', () => {
    renderApp()
    expect(within(canvas()).getAllByRole('img', { name: /^호출: / }).length).toBeGreaterThan(0)
    press(TO_ENGLISH)
    expect(within(canvas()).getAllByRole('img', { name: /^Call: / }).length).toBeGreaterThan(0)
    expect(within(canvas()).queryAllByRole('img', { name: /^(호출|넣기|꺼내기): / })).toEqual([])
  })

  it('AC-3 좁은 화면에서는 캔버스의 단추 줄에 있고, 위 줄의 요약이 바뀐다', () => {
    renderApp({ wide: false })
    fireEvent.click(within(canvas()).getByRole('button', { name: TO_ENGLISH }))
    expect(within(canvas()).getByRole('button', { name: TO_KOREAN })).toHaveFocus()
    expect(screen.getByRole('banner')).toHaveTextContent(/Response time .*Error rate .*Bottleneck None/)
  })

  it.each([true, false])('문제 목록 화면에서도 누를 수 있다(넓은 화면 %s)', (wide) => {
    renderApp({ architecture: broken(), wide })
    expect(screen.getByRole('heading', { name: '기준 예시를 그릴 수 없다' })).toBeInTheDocument()
    press(TO_ENGLISH)
    expect(screen.getByRole('button', { name: TO_KOREAN })).toHaveFocus()
  })

  it('클러스터의 안쪽 화면에서 바꾸면 안쪽 화면 그대로다', () => {
    renderApp()
    press('클러스터 안으로 들어가기')
    const inside = document.querySelector('.inside-stage')
    expect(inside).not.toBeNull()
    press(TO_ENGLISH)
    expect(document.querySelector('.inside-stage')).toBe(inside)
    expect(screen.getByRole('button', { name: TO_KOREAN })).toHaveFocus()
  })

  it.each([true, false])('배포 빌드(VITE_ENGLISH 없음)에는 단추가 없다(넓은 화면 %s)', (wide) => {
    vi.stubEnv('DEV', false)
    renderApp({ wide })
    expect(screen.queryByRole('button', { name: TO_ENGLISH })).toBeNull()
  })
})
