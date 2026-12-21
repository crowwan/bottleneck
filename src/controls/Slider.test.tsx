import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Slider } from './Slider'

describe('SPEC-003 같이 쓰는 슬라이더(트래픽·설정 패널)', () => {
  it('이름과 읽는 값을 가진 표준 슬라이더이고 값과 끝을 그대로 쓴다', () => {
    render(<Slider label="API 서버 개수" valueText="16개" value={16} max={64} onChange={() => undefined} />)
    const slider = screen.getByRole('slider', { name: 'API 서버 개수' })

    expect(slider).toHaveAttribute('aria-valuetext', '16개')
    expect(slider).toHaveValue('16')
    expect(slider).toHaveAttribute('max', '64')
    expect(slider).toHaveAttribute('min', '0')
    expect(slider).toHaveAttribute('step', '1')
  })

  it('길의 채운 쪽(--slider-fill)은 값 ÷ 끝이고, 끝이 0 이면 0 이다', () => {
    const { rerender } = render(<Slider label="적중률" valueText="25%" value={25} max={100} onChange={() => undefined} />)
    expect(screen.getByRole('slider').style.getPropertyValue('--slider-fill')).toBe('0.25')

    rerender(<Slider label="적중률" valueText="0%" value={0} max={0} onChange={() => undefined} />)
    expect(screen.getByRole('slider').style.getPropertyValue('--slider-fill')).toBe('0')
  })

  it('움직이면 숫자 값으로 알린다', () => {
    const onChange = vi.fn()
    render(<Slider label="적중률" valueText="25%" value={25} max={100} onChange={onChange} />)

    fireEvent.change(screen.getByRole('slider'), { target: { value: '40' } })

    expect(onChange).toHaveBeenCalledWith(40)
  })

  it('AC-18 끌기를 놓거나(포인터 올림) 슬라이더를 떠나면 onSettle 을 부른다', () => {
    const onSettle = vi.fn()
    render(<Slider label="개수" valueText="16개" value={16} max={64} onChange={() => undefined} onSettle={onSettle} />)

    fireEvent.pointerUp(screen.getByRole('slider'))
    fireEvent.blur(screen.getByRole('slider'))

    expect(onSettle).toHaveBeenCalledTimes(2)
  })

  it('놓인 곳이 폭을 정하도록 이름(class)을 더 받는다', () => {
    render(<Slider className="traffic-slider" label="사용자 트래픽" valueText="초당 500" value={500} max={2000} onChange={() => undefined} />)

    expect(screen.getByRole('slider')).toHaveClass('slider', 'traffic-slider')
  })
})
