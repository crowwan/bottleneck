import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ElementsPanel } from './ElementsPanel'

describe('SPEC-009 여럿을 고른 설정 패널', () => {
  it('AC-14 머리가 "요소 N개"이고 종류마다의 수가 보이며, 설정 줄이 없다', () => {
    render(<ElementsPanel kinds={['compute', 'queue', 'compute']} onDuplicate={vi.fn()} onDelete={vi.fn()} />)
    const panel = within(screen.getByRole('complementary', { name: '설정' }))

    expect(panel.getByRole('heading', { level: 2, name: '요소 3개' })).toBeInTheDocument()
    expect(panel.getByText('컴퓨트 2 · 큐 1')).toBeInTheDocument()
    for (const role of ['textbox', 'combobox', 'slider', 'switch']) expect(panel.queryByRole(role)).not.toBeInTheDocument()
  })

  it('AC-14 단추는 "복제"와 "지우기" 둘이고, 누르면 저마다의 처리기를 부른다', () => {
    const onDuplicate = vi.fn()
    const onDelete = vi.fn()
    render(<ElementsPanel kinds={['compute', 'queue']} onDuplicate={onDuplicate} onDelete={onDelete} />)

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['복제', '지우기'])
    fireEvent.click(screen.getByRole('button', { name: '복제' }))
    expect([onDuplicate.mock.calls.length, onDelete.mock.calls.length]).toEqual([1, 0])
    fireEvent.click(screen.getByRole('button', { name: '지우기' }))
    expect([onDuplicate.mock.calls.length, onDelete.mock.calls.length]).toEqual([1, 1])
  })
})
