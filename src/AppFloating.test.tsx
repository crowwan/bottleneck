// SPEC-014 화면 틀(#304): 넓은 화면은 캔버스 위에 뜬 조각 넷과 고른 것의 카드, 좁은 화면은 앞의 틀 그대로.
// 조각의 자리와 크기, 끌기와 휠처럼 실제 배치가 필요한 것은 e2e/floating.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { exampleById } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualScreenWidth } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const FIRST = documentFromExample(exampleById('asyncQueue'))
const PIECES = ['문서', '요약', '놓기', '조작']

type Options = { architecture?: Architecture; screenWidth?: ManualScreenWidth }

function renderApp({ architecture = FIRST.architecture, screenWidth = manualScreenWidth(true) }: Options = {}): void {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...FIRST, architecture }}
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

// 없는 요소로 가는 연결이 있어 검사를 통과하지 못하는 아키텍처
const BROKEN: Architecture = {
  ...FIRST.architecture,
  connections: FIRST.architecture.connections.map((connection, index) => (index === 0 ? { ...connection, to: 'nowhere' } : connection)),
}

const region = (name: string) => screen.getByRole('region', { name })
const cards = () => screen.queryAllByRole('region', { name: '고른 것' })
const canvas = () => region('캔버스')
const block = (name: string) => within(canvas()).getByRole('group', { name: new RegExp(`^${name},`) })
const pressEscape = () => fireEvent.keyDown(document.body, { code: 'Escape', key: 'Escape' })

function isBefore(first: HTMLElement, second: HTMLElement): boolean {
  return (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
}

describe('SPEC-014 화면 틀 — 넓은 화면', () => {
  it('AC-2 조각 넷에 앞의 화면 틀에 있던 것이 담긴다', () => {
    renderApp()
    const doc = within(region('문서'))
    expect(doc.getByRole('heading', { level: 1, name: 'bottleneck' })).toBeInTheDocument()
    expect(doc.getByRole('button', { name: /^새로운 기능/ })).toBeInTheDocument()
    expect(doc.getByRole('button', { name: new RegExp(FIRST.name) })).toBeInTheDocument()

    const summary = within(region('요약'))
    expect(summary.getByText('응답 시간')).toBeInTheDocument()
    expect(summary.getByRole('status')).toHaveTextContent('먼저 무너진 곳')
    expect(summary.getByRole('button', { name: /^비용/ })).toBeInTheDocument()

    const palette = within(region('놓기'))
    expect(within(palette.getByRole('group', { name: '요소 놓기' })).getAllByRole('button')).toHaveLength(7)
    for (const name of ['되돌리기', '다시 하기', '알아보기', '단축키']) expect(palette.getByRole('button', { name })).toBeInTheDocument()

    const controls = within(region('조작'))
    expect(controls.getByRole('slider', { name: '사용자 트래픽' })).toBeInTheDocument()
    expect(controls.getByRole('button', { name: '멈춤' })).toBeInTheDocument()
    expect(controls.getByRole('radiogroup', { name: '빠르기' })).toBeInTheDocument()
    expect(controls.getByRole('timer', { name: '지난 시간' })).toBeInTheDocument()
  })

  it('DOM 의 차례가 문서 → 요약 → 놓기 → 캔버스 → 카드 → 조작 → 그래프다(Tab 이 이 차례로 간다)', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    const order = ['문서', '요약', '놓기', '캔버스', '고른 것', '조작', '그래프'].map(region)
    order.slice(1).forEach((next, index) => expect(isBefore(order[index], next), next.getAttribute('aria-label') ?? '').toBe(true))
  })

  it('AC-3 고른 것이 없으면 카드가 없고 "요소나 연결 선을 고르면…" 안내도 없다', () => {
    renderApp()
    expect(cards()).toEqual([])
    expect(screen.queryByText(/고르면 설정이 여기에/)).not.toBeInTheDocument()
  })

  it.each([
    ['요소 하나', () => fireEvent.click(block('API 서버'))],
    ['클러스터', () => fireEvent.click(within(canvas()).getByRole('button', { name: /^EKS 클러스터/ }))],
    ['연결', () => fireEvent.click(within(canvas()).getByRole('img', { name: /^호출: 사용자에서 ALB까지/ }))],
    [
      '요소 여럿',
      () => {
        fireEvent.click(block('API 서버'))
        fireEvent.click(block('DB'), { shiftKey: true })
      },
    ],
  ])('AC-4 고르면 카드가 하나 뜨고, 풀면 사라진다: %s', (_name, pick) => {
    renderApp()
    pick()
    expect(cards()).toHaveLength(1)

    pressEscape()
    expect(cards()).toEqual([])
  })

  it('AC-30 카드가 떠도 포커스는 캔버스의 블록에 남는다', () => {
    renderApp()
    const api = block('API 서버')
    api.focus()
    fireEvent.keyDown(api, { code: 'Enter', key: 'Enter' })

    expect(cards()).toHaveLength(1)
    expect(block('API 서버')).toHaveFocus()
  })

  it('그래프는 접힌 채 시작하고, 접는 단추로 펼친다. 클러스터 칸은 띠가 아니라 카드에 있다', () => {
    renderApp()
    const strip = within(region('그래프'))
    const toggle = strip.getByRole('button', { name: '그래프' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)
    fireEvent.click(block('API 서버'))
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(strip.queryByRole('img', { name: /^EKS 클러스터\. / })).not.toBeInTheDocument()
    expect(within(region('고른 것')).getByRole('button', { name: '클러스터' })).toBeInTheDocument()
  })
})

describe('SPEC-014 화면 틀 — 문제 목록 화면', () => {
  it('AC-7 조각 넷과 문제 목록이 있고 캔버스 · 카드 · 그래프는 없다', () => {
    renderApp({ architecture: BROKEN })
    for (const name of PIECES) expect(region(name)).toBeInTheDocument()
    expect(within(region('기준 예시를 그릴 수 없다')).getAllByRole('listitem')).toHaveLength(1)
    for (const name of ['캔버스', '고른 것', '그래프']) expect(screen.queryByRole('region', { name })).not.toBeInTheDocument()
  })

  it('돌 계산이 없어 놓기와 조작의 단추는 꺼져 있고, 알아보기와 단축키는 열린다', () => {
    renderApp({ architecture: BROKEN })
    const kinds = within(region('놓기')).getByRole('group', { name: '요소 놓기' })
    for (const button of within(kinds).getAllByRole('button')) expect(button).toBeDisabled()
    expect(within(region('조작')).getByRole('button', { name: '처음부터' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: '단축키' }))
    expect(screen.getByRole('dialog', { name: '단축키' })).toBeInTheDocument()
  })
})

describe('SPEC-014 화면 틀 — 좁은 화면', () => {
  it('AC-8 폭 760 미만은 전과 같다: 위 줄 · 캔버스 · 그래프 띠 · 조작 줄이고 조각과 카드가 없다', () => {
    renderApp({ screenWidth: manualScreenWidth(false) })
    for (const name of [...PIECES, '고른 것']) expect(screen.queryByRole('region', { name })).not.toBeInTheDocument()

    const order = [screen.getByRole('banner'), canvas(), region('그래프'), screen.getByRole('contentinfo')]
    order.slice(1).forEach((next, index) => expect(isBefore(order[index], next)).toBe(true))
    expect(within(canvas()).getByRole('button', { name: '전체 보기' })).toBeInTheDocument()
    expect(within(canvas()).getByRole('button', { name: '알아보기' })).toBeInTheDocument()
    expect(within(screen.getByRole('contentinfo')).getByRole('slider', { name: '사용자 트래픽' })).toBeInTheDocument()
  })

  it('AC-8 문제 목록 화면도 전과 같다: 위 줄과 문제 목록뿐이다', () => {
    renderApp({ architecture: BROKEN, screenWidth: manualScreenWidth(false) })
    expect(region('기준 예시를 그릴 수 없다')).toBeInTheDocument()
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    for (const name of PIECES) expect(screen.queryByRole('region', { name })).not.toBeInTheDocument()
  })

  it('넓은 화면에서 좁히면 카드와 조각이 없어지고, 다시 넓혀도 고른 것이 되살아나지 않는다', () => {
    const screenWidth = manualScreenWidth(true)
    renderApp({ screenWidth })
    fireEvent.click(block('API 서버'))
    act(() => screenWidth.set(false))
    expect(cards()).toEqual([])
    expect(screen.queryByRole('region', { name: '조작' })).not.toBeInTheDocument()

    act(() => screenWidth.set(true))
    expect(region('조작')).toBeInTheDocument()
    expect(cards()).toEqual([])
  })
})
