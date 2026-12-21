import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DragGhost } from './DragGhost'
import { KindPicker } from './KindPicker'
import { Palette } from './Palette'

const KIND_NAMES = ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API']

function renderPalette(overrides: Partial<Parameters<typeof Palette>[0]> = {}) {
  const props = {
    canUndo: false,
    canRedo: false,
    onPick: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    ...overrides,
  }
  render(<Palette {...props} />)
  return props
}

describe('SPEC-003 놓기 줄', () => {
  it('AC-1 종류 일곱 개를 그림과 이름으로 위에서부터 보인다', () => {
    renderPalette()
    const kinds = screen.getByRole('group', { name: '요소 놓기' })

    expect(within(kinds).getAllByRole('button').map((button) => button.textContent)).toEqual(KIND_NAMES)
  })

  it('종류를 누르면(키보드 Enter 도 단추라 같다) 그 종류를 알린다', () => {
    const { onPick } = renderPalette()

    fireEvent.click(screen.getByRole('button', { name: '캐시' }))

    expect(onPick).toHaveBeenCalledWith('cache')
  })

  it('종류 단추에서 포인터를 누르면 끌기 시작을 알린다(끄는 동작은 놓는 쪽이 만든다)', () => {
    const onDragStart = vi.fn()
    renderPalette({ onDragStart })

    fireEvent.pointerDown(screen.getByRole('button', { name: 'DB' }))

    expect(onDragStart).toHaveBeenCalledWith('db', expect.anything())
  })

  it('끄는 중인 종류에 끄는 중 표시가 붙는다', () => {
    renderPalette({ dragging: 'compute' })

    expect(screen.getByRole('button', { name: '컴퓨트' })).toHaveAttribute('data-dragging', 'true')
    expect(screen.getByRole('button', { name: '큐' })).not.toHaveAttribute('data-dragging')
  })

  it('AC-26 맨 아래 되돌리기·다시 하기는 되돌릴 것이 없으면 꺼져 있다', () => {
    renderPalette({ canUndo: true, canRedo: false })

    expect(screen.getByRole('button', { name: '되돌리기' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '다시 하기' })).toBeDisabled()
  })

  it('되돌리기·다시 하기를 누르면 처리기를 부른다', () => {
    const { onUndo, onRedo } = renderPalette({ canUndo: true, canRedo: true })

    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    fireEvent.click(screen.getByRole('button', { name: '다시 하기' }))

    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(onRedo).toHaveBeenCalledTimes(1)
  })
})

describe('SPEC-003 종류 판(＋)', () => {
  it('AC-13 받은 종류만 그림과 이름으로 보이고, 누르면 그 종류를 알린다', () => {
    const onPick = vi.fn()
    render(<KindPicker id="picker" kinds={['compute', 'queue', 'db']} onPick={onPick} />)
    const picker = screen.getByRole('group', { name: '이어 놓을 종류' })

    expect(picker).toHaveAttribute('id', 'picker')
    expect(within(picker).getAllByRole('button').map((button) => button.textContent)).toEqual(['컴퓨트', '큐', 'DB'])

    fireEvent.click(within(picker).getByRole('button', { name: '큐' }))
    expect(onPick).toHaveBeenCalledWith('queue')
  })

  it('판 안은 화살표로 옮겨 다닌다: 옆으로 한 칸, 위아래로 한 줄(세 칸), 끝에서 넘어가지 않는다', () => {
    render(<KindPicker id="picker" kinds={['loadBalancer', 'compute', 'queue', 'cache', 'db', 'externalApi']} onPick={vi.fn()} />)
    const picker = within(screen.getByRole('group', { name: '이어 놓을 종류' }))
    const focused = () => document.activeElement?.textContent
    const key = (name: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key: name })
    picker.getByRole('button', { name: '컴퓨트' }).focus()

    key('ArrowDown')
    expect(focused()).toBe('DB')
    key('ArrowDown')
    expect(focused()).toBe('DB')
    key('ArrowRight')
    expect(focused()).toBe('외부 API')
    key('ArrowUp')
    expect(focused()).toBe('큐')
    key('ArrowLeft')
    expect(focused()).toBe('컴퓨트')
  })
})

describe('SPEC-003 끄는 동안 포인터를 따라다니는 요소', () => {
  it('종류 그림과 이름을 보이고, 장식이라 보조 기술에서 숨긴다', () => {
    const { container } = render(<DragGhost kind="compute" name="EKS" />)
    const ghost = container.firstElementChild

    expect(ghost).toHaveAttribute('aria-hidden', 'true')
    expect(ghost).toHaveAttribute('data-kind', 'compute')
    expect(ghost).toHaveTextContent('EKS')
  })
})
