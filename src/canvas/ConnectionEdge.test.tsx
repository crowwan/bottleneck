import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ConnectingLine, ConnectionArrow, ConnectionLine } from './ConnectionEdge'

// 선은 역할·글자가 없는 그림이라 식별자와 속성으로 본다(PLAYBOOK "요소 찾기"의 예외)
describe('SPEC-003 연결 선의 고른 상태와 잇는 중의 선', () => {
  it('고르지 않은 선은 평소 화살촉, 고른 선은 고른 화살촉을 단다', () => {
    render(
      <svg>
        <ConnectionLine path="M0 0H10" mode="call" />
        <ConnectionLine path="M0 0H10" mode="enqueue" selected />
      </svg>,
    )
    const [plain, picked] = screen.getAllByTestId('connection')

    expect(plain).not.toHaveAttribute('data-selected')
    expect(plain).toHaveAttribute('marker-end', 'url(#connection-arrow)')
    expect(picked).toHaveAttribute('data-selected', 'true')
    expect(picked).toHaveAttribute('data-mode', 'enqueue')
    expect(picked).toHaveAttribute('marker-end', 'url(#connection-arrow-selected)')
  })

  it('화살촉 모양을 평소·고른 것 둘 다 한 번에 그려 둔다', () => {
    const { container } = render(<ConnectionArrow />)

    expect([...container.querySelectorAll('marker')].map((marker) => marker.id)).toEqual(['connection-arrow', 'connection-arrow-selected'])
  })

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
