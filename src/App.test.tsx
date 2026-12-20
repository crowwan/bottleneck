import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'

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
    render(<App />)
    const top = screen.getByRole('banner')

    expect(within(top).getByRole('heading', { level: 1, name: 'bottleneck' })).toBeInTheDocument()
    expect(within(top).getByText('기준 예시')).toBeInTheDocument()
  })

  it('AC-1 앱을 열면 기준 예시의 요소 여덟 개가 이름표와 함께 보인다', () => {
    render(<App />)
    const canvas = screen.getByRole('region', { name: '캔버스' })
    const blocks = within(canvas).getAllByRole('group')

    expect(blocks.map((block) => block.getAttribute('aria-label'))).toEqual([
      '사용자, 괜찮음, 초당 500',
      'ALB, 괜찮음, 사용률 0%',
      'API 서버, 괜찮음, 사용률 0%',
      '캐시, 괜찮음, 사용률 0%',
      'DB, 괜찮음, 사용률 0%',
      '큐, 괜찮음, 사용률 0%',
      '작업 처리, 괜찮음, 사용률 0%',
      '외부 AI API, 괜찮음, 사용률 0%',
    ])
    for (const name of ['사용자', 'ALB', 'API 서버', '캐시', 'DB', '큐', '작업 처리', '외부 AI API']) {
      expect(within(canvas).getByText(name)).toHaveClass('element-block-name')
    }
  })

  it('AC-2 연결 일곱 개가 그려지고, 호출은 실선·넣기와 꺼내기는 점선 모양으로 갈린다', () => {
    render(<App />)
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
    render(<App />)

    expect(screen.getByRole('button', { name: '전체 보기' })).toBeInTheDocument()
  })

  it('AC-4 요소 블록만 포커스를 받고, 캔버스가 블록을 감싸며 포커스를 한 번 더 받지 않는다', () => {
    render(<App />)
    const canvas = screen.getByRole('region', { name: '캔버스' })

    for (const block of within(canvas).getAllByRole('group')) {
      expect(block).toHaveAttribute('tabindex', '0')
      expect(block.parentElement?.closest('[tabindex]')).toBeNull()
    }
  })
})

describe('SPEC-002 흐름 보기 — 기준 예시가 검사를 통과하지 못할 때', () => {
  it('AC-25 캔버스 대신 문제 목록이 글자로 보인다', () => {
    render(<App architecture={BROKEN} />)
    const problems = screen.getByRole('region', { name: '기준 예시를 그릴 수 없다' })

    expect(within(problems).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '연결 c1 의 to: 없는 요소를 가리킨다',
      '연결 c4: 자기 자신으로 간다',
    ])
    expect(screen.queryByRole('region', { name: '캔버스' })).not.toBeInTheDocument()
    expect(screen.queryAllByRole('group')).toEqual([])
  })

  it('AC-25 문제가 있어도 위 줄의 앱 이름은 남는다(빈 화면이 되지 않는다)', () => {
    render(<App architecture={BROKEN} />)

    expect(screen.getByRole('heading', { level: 1, name: 'bottleneck' })).toBeInTheDocument()
  })
})
