import { act, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { baselineAt } from './test/architectures'
import { manualFrames, manualVisibility, type ManualFrames } from './test/frames'

// 앱을 넣어 주는 프레임으로 연다. 첫 프레임은 시작 시각만 잡는다
function renderApp(props: { architecture?: Architecture; speed?: number } = {}): ManualFrames {
  const frames = manualFrames()
  render(<App {...props} frames={frames} visibility={manualVisibility()} />)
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

function blockNames(): Array<string | null> {
  const canvas = screen.getByRole('region', { name: '캔버스' })
  return within(canvas)
    .getAllByRole('group')
    .map((block) => block.getAttribute('aria-label'))
}

// 기준 예시에서 연결 하나의 뒤를 없는 요소로, 다른 하나를 자기 자신으로 바꾼 고장 난 아키텍처
const BROKEN: Architecture = {
  elements: BASELINE_ARCHITECTURE.elements,
  connections: BASELINE_ARCHITECTURE.connections.map((connection) => {
    if (connection.id === 'c1') return { ...connection, to: 'nowhere' }
    if (connection.id === 'c4') return { ...connection, to: connection.from }
    return connection
  }),
}

describe('SPEC-002 흐름 보기 — 첫 화면', () => {
  it('위 줄에 앱 이름 "bottleneck" 과 아키텍처 이름이 보인다', () => {
    renderApp()
    const top = screen.getByRole('banner')

    expect(within(top).getByRole('heading', { level: 1, name: 'bottleneck' })).toBeInTheDocument()
    expect(within(top).getByText('기준 예시')).toBeInTheDocument()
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
      '큐, 괜찮음, 쌓임 0',
      '작업 처리, 괜찮음, 사용률 67%',
      '외부 AI API, 괜찮음, 사용률 33%',
    ])
    const alb = screen.getByRole('group', { name: /^ALB,/ })
    expect(within(alb).getByText('10%')).toBeVisible()
    expect(within(alb).getByText('초당 500')).toBeVisible()
  })

  it('AC-8 초당 1,500 으로 60초: DB 에 "먼저 무너짐", API 서버에 "따라 무너짐" 배지가 붙는다', () => {
    const frames = renderApp({ architecture: baselineAt(1500), speed: 16 })
    runFor(frames, 60, 16)

    expect(screen.getByRole('group', { name: /^DB, 먼저 무너짐,/ })).toHaveAttribute('data-state', 'down')
    expect(screen.getByRole('group', { name: /^API 서버, 따라 무너짐,/ })).toHaveAttribute('data-state', 'follow')
    expect(screen.getByText('먼저 무너짐')).toBeVisible()
    expect(screen.getByText('따라 무너짐')).toBeVisible()
  })

  it('AC-9 초당 1,000 으로 60초: 큐에 "쌓이는 중", 작업 처리에 "밀림", 무너진 곳 없음', () => {
    const frames = renderApp({ architecture: baselineAt(1000), speed: 16 })
    runFor(frames, 60, 16)

    expect(screen.getByRole('group', { name: /^큐, 쌓이는 중,/ })).toHaveAttribute('data-state', 'warn')
    expect(screen.getByRole('group', { name: /^작업 처리, 밀림,/ })).toHaveAttribute('data-state', 'warn')
    expect(screen.queryByText(/무너짐/)).not.toBeInTheDocument()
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
      expect(block.parentElement?.closest('[tabindex]')).toBeNull()
    }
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
    expect(screen.queryAllByRole('group')).toEqual([])
  })

  it('AC-25 문제가 있어도 위 줄의 앱 이름은 남는다(빈 화면이 되지 않는다)', () => {
    renderApp({ architecture: BROKEN })

    expect(screen.getByRole('heading', { level: 1, name: 'bottleneck' })).toBeInTheDocument()
  })
})
