// SPEC-010 캔버스의 틀(#230): 앱에서 틀의 있고 없음, 머리의 글자, 클러스터 고르기와 그동안의 키.
// 클러스터를 고른 패널·칸은 src/AppCluster.test.tsx.
// 네모의 규칙은 src/frames/frameRect.test.ts, 머리의 값은 src/display/clusterHead.test.ts, 끌기·키보드·전체 보기·좁은 화면의 배치는 e2e/cluster-frame.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { ENTRY_BY_ID } from './learn/entries'
import type { Architecture } from './sim/architecture'
import { exampleById, type ExampleId } from './sim/examples'
import { createElement } from './sim/products'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { queryCard } from './test/frame'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

type Options = { id?: ExampleId; wide?: boolean; change?: (architecture: Architecture) => Architecture }

function renderApp({ id = 'autoscaleApi', wide = true, change = (architecture) => architecture }: Options = {}): ManualFrames {
  const document = documentFromExample(exampleById(id))
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...document, architecture: change(document.architecture) }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return frames
}

function canvas(): HTMLElement {
  return screen.getByRole('region', { name: '캔버스' })
}

function head(): HTMLElement {
  return within(canvas()).getByRole('button', { name: /^EKS 클러스터/ })
}

function headLabel(): string {
  return head().getAttribute('aria-label') ?? ''
}

function panel(): HTMLElement {
  return screen.getByRole('region', { name: '고른 것' })
}

function block(name: string): HTMLElement {
  return within(canvas()).getByRole('group', { name: new RegExp(`^${name},`) })
}

function pickCluster(): void {
  fireEvent.click(head())
  expect(headLabel()).toMatch(/, 고름$/)
}

function canUndo(): boolean {
  return !screen.getByRole<HTMLButtonElement>('button', { name: '되돌리기' }).disabled
}

// 조건이 될 때까지 16배로 0.6초씩. 정확한 시각에 기대지 않는다
function runUntil(frames: ManualFrames, condition: () => boolean): void {
  fireEvent.click(screen.getByRole('radio', { name: '16배' }))
  act(() => frames.advance(0))
  for (let frame = 0; frame < 500; frame += 1) {
    if (condition()) return
    act(() => frames.advance(37.5))
  }
  throw new Error('5분 안에 그 모습이 되지 않았다')
}

function withNodeMax(max: number) {
  return (architecture: Architecture): Architecture => ({ ...architecture, cluster: { nodes: { ...architecture.cluster.nodes, max } } })
}

describe('SPEC-016 클러스터 틀의 영역 띠 — 앱', () => {
  const band = () => within(canvas()).getByRole('button', { name: /^가용 영역마다의 노드/ })
  // 노드의 네모는 글자 없는 장식이라 식별자로 센다(PLAYBOOK "요소 찾기"의 예외)
  const squares = (state: 'up' | 'starting') => within(band()).queryAllByTestId('zone-node').filter((node) => node.dataset.state === state).length

  it('AC-6 노드마다 네모가 하나이고, 뜨는 중이면 점선 네모이며, 노드가 늘면 같이 는다. 머리의 수와 같다', () => {
    const frames = renderApp()
    expect(band()).toHaveTextContent('2a2b2c')
    expect([squares('up'), squares('starting')]).toEqual([1, 0])

    runUntil(frames, () => squares('starting') > 0)
    expect(headLabel()).toContain(`노드 ${squares('up')}, 뜨는 중 ${squares('starting')}`)
    expect(band()).toHaveAccessibleName(/뜨는 중 1/)

    runUntil(frames, () => squares('up') === 3)
    expect(headLabel()).toContain('노드 3')
  })

  it('AC-7 띠에 올리면 가용 영역의 뜻 한 줄이 뜬다', () => {
    renderApp()
    fireEvent.pointerEnter(band())
    expect(screen.getByRole('tooltip')).toHaveTextContent(ENTRY_BY_ID.availabilityZone.one)
  })
})

describe('SPEC-010 캔버스의 틀 — 앱', () => {
  it('AC-14 Deployment 가 있으면 틀이 있고, 제품을 Lambda 로 바꾸면 사라졌다가 되돌리면 돌아온다', () => {
    renderApp({ id: 'asyncQueue' })
    expect(head()).toBeInTheDocument()

    fireEvent.click(block('API 서버'))
    fireEvent.change(within(panel()).getByRole('combobox', { name: '제품' }), { target: { value: 'lambda' } })
    expect(within(canvas()).queryByText('EKS 클러스터')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(head()).toBeInTheDocument()
  })

  it('AC-16 노드가 뜨는 동안 "+N" 이 붙고, 노드 최대에 걸리면 "노드 최대"가 붙는다', () => {
    const frames = renderApp({ change: withNodeMax(3) })
    expect(headLabel()).toMatch(/^EKS 클러스터, 노드 \d+$/)
    expect(head()).not.toHaveTextContent('+')

    runUntil(frames, () => /뜨는 중/.test(headLabel()))
    expect(head()).toHaveTextContent(/노드 \d+ \+\d+/)

    runUntil(frames, () => /노드 최대/.test(headLabel()))
    expect(within(head()).getByText('노드 최대')).toBeInTheDocument()
  })

  it('AC-17 머리를 누르면 클러스터가 골라져 패널이 바뀌고, 고르던 요소는 풀린다. Shift 로 눌러도 클러스터만이다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))

    fireEvent.click(head(), { shiftKey: true })

    expect(headLabel()).toMatch(/, 고름$/)
    expect(within(canvas()).queryAllByRole('group', { name: /, 고름$/ })).toEqual([])
    expect(within(panel()).getByRole('heading', { name: 'EKS 클러스터' })).toBeInTheDocument()
    expect(within(panel()).queryByRole('button', { name: /지우기|복제/ })).toBeNull()
  })

  it('AC-17 Esc 로 풀리고, 요소를 고르면 그 요소로 바뀐다', () => {
    renderApp()
    pickCluster()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(headLabel()).not.toMatch(/고름/)

    pickCluster()
    fireEvent.click(block('API 서버'))
    expect(headLabel()).not.toMatch(/고름/)
    expect(within(panel()).getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
  })

  it.each([
    ['Delete', { key: 'Delete' }],
    ['Backspace', { key: 'Backspace' }],
    ['⌘D', { key: 'd', code: 'KeyD', ctrlKey: true }],
    ['화살표', { key: 'ArrowRight' }],
    ['숫자', { key: '3', code: 'Digit3' }],
  ])('AC-19 클러스터를 고른 동안 %s 는 아무 일도 하지 않고 되돌릴 것이 생기지 않는다', (_, keys) => {
    renderApp()
    pickCluster()
    const before = within(canvas()).getAllByRole('group').length

    // 포커스가 머리에 있을 때와 문서에 있을 때 모두
    head().focus()
    for (const target of [head(), document.body]) expect(fireEvent.keyDown(target, keys)).toBe(true)

    expect(within(canvas()).getAllByRole('group')).toHaveLength(before)
    expect(headLabel()).toMatch(/, 고름$/)
    expect(head()).toHaveFocus()
    expect(canUndo()).toBe(false)
  })

  it('AC-19 ⌘A 는 요소만 고른다', () => {
    renderApp()
    pickCluster()

    fireEvent.keyDown(document.body, { key: 'a', code: 'KeyA', ctrlKey: true })

    expect(headLabel()).not.toMatch(/고름/)
    expect(within(canvas()).getAllByRole('group', { name: /, 고름$/ })).toHaveLength(within(canvas()).getAllByRole('group').length)
  })

  it('클러스터를 고른 채 되돌리기로 마지막 Deployment 가 없어지면 고른 것이 풀리고, 다시 하기로 돌아와도 고르지 않은 채다', () => {
    renderApp({ change: (architecture) => ({ ...architecture, elements: [createElement('user', { id: 'u', name: '사용자', x: 0, y: 0 })], connections: [] }) })
    fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: /컴퓨트/ }))
    pickCluster()

    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(within(canvas()).queryByText('EKS 클러스터')).toBeNull()
    expect(queryCard()).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '다시 하기' }))
    expect(headLabel()).not.toMatch(/고름/)
  })

  it('AC-20 좁은 화면(보기만)에도 틀과 머리의 글자가 보이고, 누를 단추는 아니다', () => {
    renderApp({ wide: false })

    expect(within(canvas()).getByText('EKS 클러스터')).toBeInTheDocument()
    expect(within(canvas()).getByText(/^노드 \d+$/)).toBeInTheDocument()
    expect(within(canvas()).queryByRole('button', { name: /EKS 클러스터/ })).toBeNull()
  })
})
