import { cleanup, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ConnectionMode } from '../sim/architecture'
import { ConnectingLine, ConnectionArrow, ConnectionLine } from './ConnectionEdge'

// 선은 역할·글자가 없는 그림이라 식별자와 속성으로 본다(PLAYBOOK "요소 찾기"의 예외)
describe('SPEC-003 잇는 중의 선', () => {
  it('잇는 중의 선은 받은 길을 그리고 화살촉이 없다', () => {
    render(
      <svg>
        <ConnectingLine path="M0 0L40 30" />
      </svg>,
    )
    const line = screen.getByTestId('connecting-line')

    expect(line).toHaveAttribute('d', 'M0 0L40 30')
    expect(line).not.toHaveAttribute('marker-end')
  })
})

const THIN = { width: null }

function renderLine(props: { mode?: ConnectionMode; road?: { width: number | null }; selected?: boolean }) {
  const { container } = render(
    <svg>
      <ConnectionLine path="M0 0H10" mode={props.mode ?? 'call'} road={props.road ?? THIN} selected={props.selected} />
    </svg>,
  )
  return {
    line: screen.getByTestId('connection'),
    // 굵기는 선과 테두리 · 누르는 자리가 같이 읽게 감싸는 무리에 있다. 무리와 테두리는 이름이 없는 그림이라 클래스로 본다
    width: container.querySelector<SVGGElement>('.connection-road')?.style.getPropertyValue('--road-w'),
    outline: container.querySelector('.connection-outline'),
  }
}

describe('SPEC-015 길의 굵기 — 연결 선', () => {
  it('AC-1 길의 굵기를 CSS 변수로 받고, 흐르지 않으면 변수가 없어 가는 선이다', () => {
    const flowing = renderLine({ road: { width: 8.7 } })
    expect(flowing.width).toBe('8.7px')
    expect(flowing.line).toHaveAttribute('data-flowing', 'true')
    cleanup()

    const thin = renderLine({})
    expect(thin.width).toBe('')
    expect(thin.line).not.toHaveAttribute('data-flowing')
  })

  it('AC-3 화살촉은 굵기와 상관없이 같은 크기이고, 길 위에서는 먹색이다', () => {
    const { container } = render(<ConnectionArrow />)
    const markers = [...container.querySelectorAll('marker')]
    expect(markers.map((marker) => marker.id)).toEqual(['connection-arrow', 'connection-arrow-ink'])
    // userSpaceOnUse: 선 굵기가 아니라 캔버스의 길이로 그린다
    for (const marker of markers) expect(marker).toHaveAttribute('markerUnits', 'userSpaceOnUse')
    expect(new Set(markers.map((marker) => marker.getAttribute('markerWidth'))).size).toBe(1)
    cleanup()

    expect(renderLine({}).line).toHaveAttribute('marker-end', 'url(#connection-arrow)')
    cleanup()
    expect(renderLine({ road: { width: 16 } }).line).toHaveAttribute('marker-end', 'url(#connection-arrow-ink)')
  })

  it('AC-4 고른 연결은 테두리가 생기고 굵기와 방식은 그대로다', () => {
    const plain = renderLine({ mode: 'enqueue', road: { width: 5 } })
    expect(plain.outline).toBeNull()
    cleanup()

    const picked = renderLine({ mode: 'enqueue', road: { width: 5 }, selected: true })
    expect(picked.outline).toHaveAttribute('d', 'M0 0H10')
    expect(picked.width).toBe('5px')
    expect(picked.line).toHaveAttribute('data-mode', 'enqueue')
    expect(picked.line).toHaveAttribute('data-selected', 'true')
    expect(picked.line).toHaveAttribute('marker-end', 'url(#connection-arrow-ink)')
  })
})
