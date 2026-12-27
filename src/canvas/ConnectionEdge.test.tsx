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

function renderLine(props: { mode?: ConnectionMode; road?: { width: number | null }; selected?: boolean; insertable?: boolean; length?: number }) {
  const { container } = render(
    <svg>
      <ConnectionLine x1={0} y1={0} x2={props.length ?? 100} y2={0} mode={props.mode ?? 'call'} road={props.road ?? THIN} selected={props.selected} insertable={props.insertable} />
    </svg>,
  )
  return {
    line: screen.getByTestId('connection'),
    // 굵기는 선과 테두리 · 누르는 자리가 같이 읽게 감싸는 무리에 있다. 무리와 테두리는 이름이 없는 그림이라 클래스로 본다
    width: container.querySelector<SVGGElement>('.connection-road')?.style.getPropertyValue('--road-w'),
    outline: container.querySelector('.connection-outline'),
    floor: container.querySelector('.connection-floor'),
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
    expect(markers.map((marker) => marker.id)).toEqual(['connection-arrow', 'connection-arrow-ink', 'connection-arrow-insert'])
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
    expect(picked.outline).not.toBeNull()
    expect(picked.width).toBe('5px')
    expect(picked.line).toHaveAttribute('data-mode', 'enqueue')
    expect(picked.line).toHaveAttribute('data-selected', 'true')
    expect(picked.line).toHaveAttribute('marker-end', 'url(#connection-arrow-ink)')
  })

  it('AC-14 끼울 수 있는 연결은 길과 화살촉이 파랗고 굵기와 방식은 그대로다', () => {
    for (const width of [null, 8.7]) {
      const { line, width: shown } = renderLine({ mode: 'enqueue', road: { width }, insertable: true })
      expect(line).toHaveAttribute('data-insertable', 'true')
      expect(line).toHaveAttribute('marker-end', 'url(#connection-arrow-insert)')
      expect(line).toHaveAttribute('data-mode', 'enqueue')
      expect(shown).toBe(width === null ? '' : '8.7px')
      cleanup()
    }
    expect(renderLine({}).line).not.toHaveAttribute('data-insertable')
  })

  // 화살촉의 세모는 선의 끝에서 9.1875(= 10.5 × 7/8) 앞이 밑변이다. 테두리와 바닥이 거기서 끝나야 세모가 가리거나 뭉개지지 않는다
  it.each([
    ['가는 선', null],
    ['초당 10', 2.9],
    ['초당 100', 5],
    ['초당 2,000', 15.4],
  ])('AC-4 고른 길의 테두리는 화살촉의 밑변에서 끝난다: %s', (_, width) => {
    for (const mode of ['call', 'enqueue'] as const) {
      const { line, outline, floor } = renderLine({ mode, road: { width }, selected: true })
      expect(line).toHaveAttribute('d', 'M 0,0L 100,0')
      expect(outline).toHaveAttribute('d', 'M 0,0L 90.8125,0')
      expect(floor).toHaveAttribute('d', 'M 0,0L 90.8125,0')
      cleanup()
    }
  })

  it('화살촉보다 짧은 선에서는 테두리가 거꾸로 나가지 않는다', () => {
    expect(renderLine({ selected: true, length: 4 }).outline).toHaveAttribute('d', 'M 0,0L 0,0')
  })
})
