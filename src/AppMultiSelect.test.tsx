// SPEC-009 여럿 고르기(#186): 앱에서 누르기·키보드로 여럿을 고르고 푸는 것과, 그동안의 패널·＋·붙는 자리·그래프·클러스터 칸.
// 고른 것의 규칙은 src/canvas/selection.test.ts, 네모와 화면 밀기처럼 실제 배치가 필요한 것은 e2e/multi-select.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { exampleById } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualScreenWidth } from './test/frames'
import { openGraph, openGroup, queryCard } from './test/frame'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

function renderApp(screenWidth: ManualScreenWidth = manualScreenWidth(true)): void {
  const frames = manualFrames()
  render(
    <App
      initialDocument={documentFromExample(exampleById('asyncQueue'))}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={screenWidth}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
}

function canvas(): HTMLElement {
  return screen.getByRole('region', { name: '캔버스' })
}

function blocks(): HTMLElement[] {
  return within(canvas()).getAllByRole('group')
}

function block(name: string): HTMLElement {
  return within(canvas()).getByRole('group', { name: new RegExp(`^${name},`) })
}

// 고름 표시가 있는 블록의 이름, 가나다 차례(블록의 이름 끝이 ", 고름")
function selectedNames(): string[] {
  return blocks()
    .map((each) => each.getAttribute('aria-label') ?? '')
    .filter((label) => label.endsWith(', 고름'))
    .map((label) => label.split(',')[0])
    .sort()
}

function selectedConnections(): HTMLElement[] {
  return within(canvas()).queryAllByRole('img', { name: /, 고름$/ })
}

function panel(): HTMLElement {
  return screen.getByRole('region', { name: '고른 것' })
}

function strip(): HTMLElement {
  return screen.getByRole('region', { name: '그래프' })
}

function legend(): Array<string | null> {
  return within(strip()).getAllByRole('listitem').map((item) => item.textContent)
}

function clusters(): HTMLElement[] {
  return screen.queryAllByRole('img', { name: /^EKS 클러스터\. / })
}

function shownConnectPoints(): HTMLElement[] {
  return within(canvas()).getAllByTestId('connect-point').filter((point) => point.dataset.shown === 'true')
}

function plus(): HTMLElement | null {
  return within(canvas()).queryByRole('button', { name: '이어 놓기' })
}

function pick(...names: string[]): void {
  names.forEach((name, index) => fireEvent.click(block(name), { shiftKey: index > 0 }))
}

// 맥이 아닌 자판(jsdom)이라 Ctrl 이다. ⌘ 는 src/controls/shortcuts.test.ts
function pressSelectAll(repeat = false): boolean {
  return fireEvent.keyDown(document.activeElement ?? document.body, { code: 'KeyA', key: 'a', ctrlKey: true, repeat })
}

describe('SPEC-009 여럿 고르기 — 누르기', () => {
  it('AC-8 Shift 를 누른 채 누르면 더해지고, 고른 블록이면 빠진다', () => {
    renderApp()
    pick('API 서버', 'DB', '큐')
    expect(selectedNames()).toEqual(['API 서버', 'DB', '큐'])

    fireEvent.click(block('DB'), { shiftKey: true })
    expect(selectedNames()).toEqual(['API 서버', '큐'])
  })

  it('AC-8 여럿을 고른 채 Shift 없이 그 가운데 하나를 누르면 그 하나만 고른다', () => {
    renderApp()
    pick('API 서버', 'DB')

    fireEvent.click(block('API 서버'))

    expect(selectedNames()).toEqual(['API 서버'])
    expect(within(panel()).getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
  })

  it('AC-8 연결을 고른 채 Shift 를 누르고 블록을 누르면 연결이 풀리고 그 블록 하나다. 연결을 누르면 요소가 모두 풀린다', () => {
    renderApp()
    fireEvent.click(within(canvas()).getByRole('img', { name: /^호출: 사용자에서 ALB까지/ }))
    expect(selectedConnections()).toHaveLength(1)

    fireEvent.click(block('DB'), { shiftKey: true })
    expect(selectedConnections()).toHaveLength(0)
    expect(selectedNames()).toEqual(['DB'])

    pick('API 서버', 'DB')
    fireEvent.click(within(canvas()).getByRole('img', { name: /^호출: 사용자에서 ALB까지/ }))
    expect(selectedNames()).toEqual([])
    expect(selectedConnections()).toHaveLength(1)
  })
})

describe('SPEC-009 여럿 고르기 — 키보드', () => {
  it('AC-11 모두 고르기로 요소가 모두 골라지고(연결은 아니다) Esc 로 모두 풀린다', () => {
    renderApp()
    // 브라우저가 화면의 글자를 모두 고르지 않게 막는다
    expect(pressSelectAll()).toBe(false)
    expect(selectedNames()).toHaveLength(blocks().length)
    expect(selectedConnections()).toHaveLength(0)
    expect(within(panel()).getByRole('heading', { name: '요소 8개' })).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(selectedNames()).toEqual([])
    expect(queryCard()).not.toBeInTheDocument()
  })

  it('AC-11 이름 칸에 포커스가 있으면 모두 고르기는 칸의 것이다', () => {
    renderApp()
    pick('DB')
    within(panel()).getByRole('textbox', { name: '이름' }).focus()

    expect(pressSelectAll()).toBe(true)
    expect(selectedNames()).toEqual(['DB'])
  })

  it('AC-12 블록에서 Enter 로 고르고 Shift + Enter 로 더하고 뺀다. 누르고 있어도 한 번이다. Space 는 고르지 않는다', () => {
    renderApp()
    fireEvent.keyDown(block('API 서버'), { key: 'Enter' })
    fireEvent.keyDown(block('DB'), { key: 'Enter', shiftKey: true })
    expect(selectedNames()).toEqual(['API 서버', 'DB'])
    fireEvent.keyDown(block('DB'), { key: 'Enter', shiftKey: true, repeat: true })
    expect(selectedNames()).toEqual(['API 서버', 'DB'])

    fireEvent.keyDown(block('DB'), { key: 'Enter', shiftKey: true })
    expect(selectedNames()).toEqual(['API 서버'])
    fireEvent.keyDown(block('DB'), { code: 'Space', key: ' ' })
    expect(selectedNames()).toEqual(['API 서버'])

    fireEvent.keyDown(block('큐'), { key: 'Enter' })
    expect(selectedNames()).toEqual(['큐'])
  })
})

describe('SPEC-009 여럿 고르기 — 여럿을 고른 동안', () => {
  it('AC-13 고른 블록 모두에 고름 표시가 보이고, ＋ 와 붙는 자리가 없다. 하나로 줄면 다시 있다', () => {
    renderApp()
    pick('API 서버')
    expect(plus()).toBeInTheDocument()
    expect(shownConnectPoints()).toHaveLength(4)

    pick('API 서버', '큐')
    expect(selectedNames()).toEqual(['API 서버', '큐'])
    expect(plus()).toBeNull()
    expect(shownConnectPoints()).toHaveLength(0)
    // 올려도 없다
    fireEvent.pointerEnter(block('DB'))
    expect(shownConnectPoints()).toHaveLength(0)

    fireEvent.click(block('큐'), { shiftKey: true })
    expect(plus()).toBeInTheDocument()
    expect(shownConnectPoints().length).toBeGreaterThan(0)
  })

  it('AC-14 패널의 머리가 "요소 N개"이고 종류마다의 수, "복제"와 "지우기" 단추가 있다. 설정 줄이 없다', () => {
    renderApp()
    pick('API 서버', '작업 처리', '큐')

    expect(within(panel()).getByRole('heading', { name: '요소 3개' })).toBeInTheDocument()
    expect(within(panel()).getByText('컴퓨트 2 · 큐 1')).toBeInTheDocument()
    expect(within(panel()).getAllByRole('button').map((button) => button.textContent)).toEqual(['지우기', '복제'])
    for (const role of ['textbox', 'combobox', 'slider']) expect(within(panel()).queryByRole(role)).not.toBeInTheDocument()
  })

  it('AC-21 그래프와 클러스터 칸이 고른 요소가 없을 때와 같다', () => {
    renderApp()
    openGraph()
    const none = { legend: legend(), clusters: clusters().length }
    pick('API 서버')
    openGroup('클러스터')
    expect(clusters()).toHaveLength(1)
    expect(legend()).not.toEqual(none.legend)

    pick('API 서버', '작업 처리')

    expect({ legend: legend(), clusters: clusters().length }).toEqual(none)
  })

  it('고른 것 가운데 일부가 되돌리기로 사라지면 남은 것만 고른 채다', () => {
    renderApp()
    fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: '캐시' }))
    const [placed] = selectedNames()
    fireEvent.click(block('DB'), { shiftKey: true })
    fireEvent.click(block('API 서버'), { shiftKey: true })
    expect(selectedNames()).toHaveLength(3)

    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))

    expect(selectedNames()).toEqual(['API 서버', 'DB'])
    expect(selectedNames()).not.toContain(placed)
    // 다시 하기로 되살아난 요소는 고르지 않는다
    fireEvent.click(screen.getByRole('button', { name: '다시 하기' }))
    expect(selectedNames()).toEqual(['API 서버', 'DB'])
  })

  it('화면이 좁아지면 모두 풀리고, 다시 넓혀도 되살아나지 않는다', () => {
    const screenWidth = manualScreenWidth(true)
    renderApp(screenWidth)
    pick('API 서버', 'DB')

    act(() => screenWidth.set(false))
    act(() => screenWidth.set(true))

    expect(selectedNames()).toEqual([])
  })
})
