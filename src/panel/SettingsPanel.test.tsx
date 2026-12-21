import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConnectionHead, ElementHead, SettingsPanel } from './SettingsPanel'

const noop = () => undefined

describe('SPEC-003 설정 패널의 틀', () => {
  it('AC-1 고른 것이 없으면 안내 한 줄만 보인다', () => {
    render(<SettingsPanel />)
    const panel = screen.getByRole('complementary', { name: '설정' })

    expect(panel).toHaveTextContent('요소나 연결 선을 고르면 설정이 여기에 나옵니다')
    expect(screen.queryByRole('button', { name: '지우기' })).not.toBeInTheDocument()
  })

  it('고른 것이 있으면 머리, 줄, 맨 아래 "지우기" 순서로 보이고 "지우기"를 누르면 처리기를 부른다', () => {
    const onDelete = vi.fn()
    render(
      <SettingsPanel head={<ElementHead kindLabel="DB" name={{ text: 'DB', onTextChange: noop, onCommit: noop }} />} onDelete={onDelete}>
        <p>줄</p>
      </SettingsPanel>,
    )
    const panel = screen.getByRole('complementary', { name: '설정' })

    expect(panel).not.toHaveTextContent('요소나 연결 선을 고르면')
    expect(panel.lastElementChild).toBe(screen.getByRole('button', { name: '지우기' }))
    fireEvent.click(screen.getByRole('button', { name: '지우기' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it('지우기 처리기를 받지 않으면 "지우기" 단추가 없다(지우기는 #62)', () => {
    render(<SettingsPanel head={<ElementHead kindLabel="DB" name={{ text: 'DB', onTextChange: noop, onCommit: noop }} />} />)

    expect(screen.getByRole('textbox', { name: '이름' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '지우기' })).not.toBeInTheDocument()
  })
})

describe('SPEC-003 설정 패널의 머리', () => {
  it('AC-15 요소: 종류와 이름 칸(레이블 "이름")을 보인다', () => {
    render(<ElementHead kindLabel="컴퓨트" name={{ text: 'API 서버', onTextChange: noop, onCommit: noop }} />)

    expect(screen.getByText('컴퓨트')).toBeVisible()
    expect(screen.getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
  })

  it('이름 칸은 치는 글자를 알리고, Enter·떠날 때 반영을, Esc 에 그만두기를 알린다', () => {
    const name = { text: 'API 서버', onTextChange: vi.fn(), onCommit: vi.fn(), onCancel: vi.fn() }
    render(<ElementHead kindLabel="컴퓨트" name={name} />)
    const field = screen.getByRole('textbox', { name: '이름' })

    fireEvent.change(field, { target: { value: '주문 서버' } })
    expect(name.onTextChange).toHaveBeenCalledWith('주문 서버')
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.blur(field)
    expect(name.onCommit).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(name.onCancel).toHaveBeenCalledTimes(1)
  })

  it('이름 칸을 읽기 전용으로 두면 칸이 보이되 고칠 수 없다고 알린다(이름 고치기는 #61)', () => {
    render(<ElementHead kindLabel="컴퓨트" name={{ text: 'API 서버', onTextChange: noop, onCommit: noop }} readOnly />)

    expect(screen.getByRole('textbox', { name: '이름' })).toHaveAttribute('readonly')
    expect(screen.getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
  })

  it('AC-21 연결: "앞 → 뒤"와 방식을 보이고, 제목은 화살표 대신 말로 읽힌다', () => {
    render(<ConnectionHead from="사용자" to="ALB" modeLabel="호출" />)

    expect(screen.getByRole('heading', { name: '사용자에서 ALB까지' })).toBeInTheDocument()
    expect(screen.getByText('사용자 → ALB')).toBeVisible()
    expect(screen.getByText('호출')).toBeVisible()
  })
})
