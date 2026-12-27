import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DragGhost } from './DragGhost'
import { KindPicker } from './KindPicker'
import { Palette } from './Palette'

const KIND_NAMES = ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API', '나누는 곳']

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
  it('AC-1 종류 여덟 개를 그림과 이름으로 위에서부터 보인다', () => {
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

describe('SPEC-009 놓기 줄의 숫자와 ? 단추', () => {
  it('AC-6 숫자를 켜면 종류 단추에 1~8 이 차례로 보이고, 숫자는 장식이라 단추의 이름은 그대로다', () => {
    renderPalette({ showDigits: true })
    const buttons = within(screen.getByRole('group', { name: '요소 놓기' })).getAllByRole('button')

    expect(buttons.map((button) => within(button).getByText(/^\d$/).textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
    buttons.forEach((button, index) => expect(button).toHaveAccessibleName(KIND_NAMES[index]))
  })

  it('숫자를 켜지 않으면 숫자가 없고, ? 처리기를 주지 않으면 ? 단추가 없다', () => {
    renderPalette()

    expect(screen.queryByText(/^\d$/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '단축키' })).not.toBeInTheDocument()
  })

  it('AC-28 줄의 맨 끝에 이름이 "단축키"인 ? 단추가 있고, 누르면 처리기를 부른다', () => {
    const onShowShortcuts = vi.fn()
    renderPalette({ onShowShortcuts })
    const help = screen.getByRole('button', { name: '단축키' })

    expect(screen.getAllByRole('button').at(-1)).toBe(help)
    fireEvent.click(help)
    expect(onShowShortcuts).toHaveBeenCalledTimes(1)
  })
})

describe('SPEC-011 놓기 줄의 알아보기 단추', () => {
  it('? 바로 위에 "알아보기" 단추가 있고, 누르면 단추가 포커스를 받은 뒤 처리기를 부른다', () => {
    const onShowLearn = vi.fn(() => document.activeElement?.getAttribute('aria-label'))
    renderPalette({ onShowLearn, onShowShortcuts: vi.fn() })

    expect(screen.getAllByRole('button').slice(-2).map((button) => button.getAttribute('aria-label'))).toEqual(['알아보기', '단축키'])
    fireEvent.click(screen.getByRole('button', { name: '알아보기' }))
    expect(onShowLearn).toHaveReturnedWith('알아보기')
  })

  it('처리기를 주지 않으면 단추가 없다', () => {
    renderPalette()
    expect(screen.queryByRole('button', { name: '알아보기' })).not.toBeInTheDocument()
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
