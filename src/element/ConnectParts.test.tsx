import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConnectPoints } from './ConnectPoints'
import { ConnectReason } from './ConnectReason'
import { PlusButton } from './PlusButton'

describe('SPEC-003 붙는 자리', () => {
  // 붙는 자리는 글자·역할이 없는 끌기 손잡이라 식별자로 센다(PLAYBOOK "요소 찾기"의 예외). 잇기는 ＋ 단추로도 된다
  it('네 면에 하나씩 있고, 숨김이면 보이지 않는다', () => {
    const { rerender } = render(<ConnectPoints shown={false} />)
    const points = screen.getAllByTestId('connect-point')

    expect(points.map((point) => point.dataset.side)).toEqual(['top', 'right', 'bottom', 'left'])
    for (const point of points) expect(point).toHaveAttribute('data-shown', 'false')

    rerender(<ConnectPoints shown />)
    for (const point of screen.getAllByTestId('connect-point')) expect(point).toHaveAttribute('data-shown', 'true')
  })

  it('장식이라 보조 기술에서 숨긴다', () => {
    render(<ConnectPoints shown />)

    for (const point of screen.getAllByTestId('connect-point')) expect(point).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('SPEC-003 이을 수 없는 이유', () => {
  it('이유 한 줄을 알림 영역으로 보인다', () => {
    render(<ConnectReason text="이 종류로는 이을 수 없습니다" />)

    expect(screen.getByRole('status')).toHaveTextContent('이 종류로는 이을 수 없습니다')
  })
})

describe('SPEC-003 ＋ 단추', () => {
  it('이름은 "이어 놓기"이고 종류 판이 펼쳐졌는지 알린다', () => {
    const { rerender } = render(<PlusButton expanded={false} controls="picker" onClick={() => undefined} />)
    const button = screen.getByRole('button', { name: '이어 놓기' })

    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveAttribute('aria-controls', 'picker')

    rerender(<PlusButton expanded controls="picker" onClick={() => undefined} />)
    expect(screen.getByRole('button', { name: '이어 놓기' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('누르면 처리기를 부른다', () => {
    const onClick = vi.fn()
    render(<PlusButton expanded={false} controls="picker" onClick={onClick} />)

    fireEvent.click(screen.getByRole('button', { name: '이어 놓기' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
