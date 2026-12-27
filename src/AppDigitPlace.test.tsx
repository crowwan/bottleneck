// SPEC-009 숫자 키로 이어 놓기(#185): 앱에서 숫자 키를 눌러 놓고 잇는 것, 받지 않을 때, 놓기 줄의 숫자.
// 키를 가리는 규칙은 src/controls/shortcuts.test.ts, 알림의 글자는 src/canvas/problemText.test.ts,
// 실제 배치와 숫자 칸에 들어가는 글자는 e2e/digit-place.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { NOTICE_MS, createNoticeStore } from './notice/noticeStore'
import { exampleById } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualTimer } from './test/frames'
import { noticeRegion } from './test/frame'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

function renderApp(): ManualTimer {
  const frames = manualFrames()
  const noticeTimer = manualTimer()
  render(
    <App
      initialDocument={documentFromExample(exampleById('asyncQueue'))}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(true)}
      notices={createNoticeStore(noticeTimer)}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
      mac
    />,
  )
  act(() => frames.advance(0))
  return noticeTimer
}

type Modifiers = { metaKey?: boolean; repeat?: boolean }

// 지금 포커스가 있는 곳에서 숫자 키를 누른다. 앱이 받으면(브라우저 기본 동작을 막으면) false
function pressDigit(digit: number, change: Modifiers = {}): boolean {
  return fireEvent.keyDown(document.activeElement ?? document.body, { code: `Digit${digit}`, key: String(digit), ...change })
}

function canvas(): HTMLElement {
  return screen.getByRole('region', { name: '캔버스' })
}

function blocks(): HTMLElement[] {
  return within(canvas()).getAllByRole('group')
}

function block(name: string): HTMLElement {
  return within(canvas()).getByRole('group', { name: new RegExp(`^${name},`) })
}

// 고른 블록의 이름(블록의 이름 끝이 ", 고름")
function selectedNames(): string[] {
  return blocks()
    .map((each) => each.getAttribute('aria-label') ?? '')
    .filter((label) => label.endsWith(', 고름'))
    .map((label) => label.split(',')[0])
}

function connections(name: RegExp): HTMLElement[] {
  return within(canvas()).queryAllByRole('img', { name })
}

function notice(): HTMLElement {
  return noticeRegion()
}

function undoButton(): HTMLElement {
  return screen.getByRole('button', { name: '되돌리기' })
}

describe('SPEC-009 숫자 키로 이어 놓기 — 요소 하나를 고른 채', () => {
  it('AC-1 그 종류가 놓이고 이어지며 새 요소가 고른 상태다. 되돌리기 한 번에 없어진다', () => {
    renderApp()
    const count = blocks().length
    fireEvent.click(block('API 서버'))

    expect(pressDigit(4)).toBe(false)

    expect(blocks()).toHaveLength(count + 1)
    expect(selectedNames()).toEqual(['SQS'])
    expect(connections(/^넣기: API 서버에서 SQS까지/)).toHaveLength(1)

    fireEvent.click(undoButton())
    expect(blocks()).toHaveLength(count)
    expect(connections(/SQS/)).toHaveLength(0)
    expect(undoButton()).toBeDisabled()
  })

  it('AC-1 포커스도 새 블록으로 가서 화살표 키가 새 요소를 옮긴다', () => {
    renderApp()
    fireEvent.click(block('API 서버'))
    block('API 서버').focus()

    pressDigit(4)

    expect(block('SQS')).toHaveFocus()
  })

  it('AC-2 이어서 누르면 새 요소 뒤에 또 놓인다(로드 밸런서 → 3 → 4 → 3)', () => {
    renderApp()
    const count = blocks().length
    fireEvent.click(block('ALB'))

    for (const digit of [3, 4, 3]) pressDigit(digit)

    expect(blocks()).toHaveLength(count + 3)
    expect(connections(/^호출: ALB에서 EKS까지/)).toHaveLength(1)
    expect(connections(/^넣기: EKS에서 SQS까지/)).toHaveLength(1)
    expect(connections(/^꺼내기: SQS에서 EKS 2까지/)).toHaveLength(1)
    expect(selectedNames()).toEqual(['EKS 2'])
  })

  it('AC-3 이을 수 없는 종류면 놓이지 않고 이유가 알림 한 줄로 보인다. 되돌릴 것이 생기지 않고 고른 것도 그대로다', () => {
    const timer = renderApp()
    const count = blocks().length
    fireEvent.click(block('API 서버'))

    expect(pressDigit(1)).toBe(false)

    expect(notice()).toHaveTextContent('API 서버 뒤에 발생원은 이어 놓을 수 없습니다')
    expect(blocks()).toHaveLength(count)
    expect(undoButton()).toBeDisabled()
    expect(selectedNames()).toEqual(['API 서버'])

    // 뒤에 이을 종류가 하나도 없는 요소. 앞 알림을 갈아 끼운다
    fireEvent.click(block('DB'))
    pressDigit(3)
    expect(notice()).toHaveTextContent(/^DB 뒤에는 이어 놓을 수 없습니다$/)
    expect(blocks()).toHaveLength(count)
    act(() => timer.advance(NOTICE_MS))
    expect(notice()).toBeEmptyDOMElement()
  })
})

describe('SPEC-009 숫자 키로 이어 놓기 — 그 밖', () => {
  it('AC-4 고른 것이 없으면 놓기 줄의 단추를 누른 것처럼 놓이고 고른 상태다. 잇지 않는다', () => {
    renderApp()
    const count = blocks().length

    expect(pressDigit(6)).toBe(false)

    expect(blocks()).toHaveLength(count + 1)
    expect(selectedNames()).toEqual(['RDS 작게'])
    expect(connections(/RDS 작게/)).toHaveLength(0)
    expect(block('RDS 작게')).toHaveFocus()
    fireEvent.click(undoButton())
    expect(blocks()).toHaveLength(count)
  })

  it('AC-5 여럿을 골랐으면 아무 일도 하지 않는다(알림도 없다)', () => {
    renderApp()
    const count = blocks().length
    fireEvent.click(block('ALB'))
    fireEvent.click(block('큐'), { shiftKey: true })

    for (const digit of [1, 3, 7]) expect(pressDigit(digit)).toBe(true)

    expect(blocks()).toHaveLength(count)
    expect(notice()).toBeEmptyDOMElement()
    expect(undoButton()).toBeDisabled()
    expect(selectedNames()).toHaveLength(2)
  })

  it('AC-6 앱의 놓기 줄에 1~8 이 차례로 보이고 단추의 이름은 그대로다', () => {
    renderApp()
    const buttons = within(screen.getByRole('group', { name: '요소 놓기' })).getAllByRole('button')

    expect(buttons.map((button) => within(button).getByText(/^\d$/).textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
    const names = ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API', '나누는 곳']
    buttons.forEach((button, index) => expect(button).toHaveAccessibleName(names[index]))
  })

  it('AC-7 숫자 칸에 포커스가 있으면 칸의 것이고, ⌘ + 숫자는 받지 않으며, 누르고 있어도 하나만 놓인다', () => {
    renderApp()
    const count = blocks().length
    fireEvent.click(block('API 서버'))
    screen.getByRole('textbox', { name: '사용자 초당 요청 수' }).focus()
    expect(pressDigit(3)).toBe(true)
    expect(blocks()).toHaveLength(count)

    block('API 서버').focus()
    expect(pressDigit(3, { metaKey: true })).toBe(true)
    expect(blocks()).toHaveLength(count)

    pressDigit(3)
    for (let i = 0; i < 3; i += 1) pressDigit(3, { repeat: true })
    expect(blocks()).toHaveLength(count + 1)
  })

  it('포인터를 누른 손동작 중에는 놓지 않고, 놓은 뒤에는 놓는다', () => {
    renderApp()
    const count = blocks().length
    fireEvent.click(block('API 서버'))

    fireEvent.pointerDown(canvas())
    expect(pressDigit(3)).toBe(true)
    expect(blocks()).toHaveLength(count)

    fireEvent.pointerUp(canvas())
    pressDigit(3)
    expect(blocks()).toHaveLength(count + 1)
  })
})

describe('SPEC-015 끼워 넣기 — 연결을 고른 채 숫자 키', () => {
  it('AC-17 그 종류가 연결 사이에 끼워지고 고른 상태가 되며 포커스도 받는다. 되돌리기 한 번에 전으로 돌아간다', () => {
    renderApp()
    const count = blocks().length
    fireEvent.click(connections(/^호출: 사용자에서 ALB까지/)[0])
    expect(connections(/, 고름$/)).toHaveLength(1)

    expect(pressDigit(3)).toBe(false)

    expect(blocks()).toHaveLength(count + 1)
    expect(connections(/^호출: 사용자에서 EKS까지/)).toHaveLength(1)
    expect(connections(/^호출: EKS에서 ALB까지/)).toHaveLength(1)
    expect(connections(/사용자에서 ALB까지/)).toHaveLength(0)
    expect(selectedNames()).toEqual(['EKS'])
    expect(block('EKS')).toHaveFocus()
    expect(notice()).toBeEmptyDOMElement()

    fireEvent.click(undoButton())
    expect(blocks()).toHaveLength(count)
    expect(connections(/^호출: 사용자에서 ALB까지/)).toHaveLength(1)
    expect(undoButton()).toBeDisabled()
  })

  it('AC-17 끼울 수 없는 종류면 알림이 뜨고 아무것도 바뀌지 않는다', () => {
    renderApp()
    const count = blocks().length
    fireEvent.click(connections(/^호출: 사용자에서 ALB까지/)[0])

    expect(pressDigit(4)).toBe(false)

    expect(notice()).toHaveTextContent('사용자와 ALB 사이에 큐는 끼울 수 없습니다')
    expect(blocks()).toHaveLength(count)
    expect(connections(/^호출: 사용자에서 ALB까지, 고름$/)).toHaveLength(1)
    expect(undoButton()).toBeDisabled()
  })
})
