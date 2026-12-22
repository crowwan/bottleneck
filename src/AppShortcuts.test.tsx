// SPEC-009 빠르게 고치기: 앱이 받는 보는 키(#184). 키를 가리는 규칙 자체는 src/controls/shortcuts.test.ts,
// 실제 포커스·Space 로 누른 단추·전체 보기의 배치는 e2e/shortcuts.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { exampleById } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

// 초당 양이 스파이크 모양이라 5분에 스스로 멈추는 기준 예시
const LOAD_TEST = {
  ...BASELINE_ARCHITECTURE,
  duration: 300,
  elements: BASELINE_ARCHITECTURE.elements.map((element) =>
    element.kind === 'source' ? { ...element, settings: { ...element.settings, shape: 'spike' as const } } : element,
  ),
}

function renderApp({ wide = true, architecture = BASELINE_ARCHITECTURE }: { wide?: boolean; architecture?: typeof BASELINE_ARCHITECTURE } = {}): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...documentFromExample(exampleById('asyncQueue')), architecture }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      saveTimer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return frames
}

type Keys = { code: string; key?: string; metaKey?: boolean; shiftKey?: boolean; repeat?: boolean }

// 지금 포커스가 있는 곳에서 누른다. 앱이 받으면(브라우저 기본 동작을 막으면) false
function press(keys: Keys): boolean {
  return fireEvent.keyDown(document.activeElement ?? document.body, keys)
}

function runFrames(frames: ManualFrames, count: number): void {
  act(() => {
    frames.advance(0)
    for (let frame = 0; frame < count; frame += 1) frames.advance(37.5)
  })
}

function button(name: string): HTMLElement {
  return screen.getByRole('button', { name })
}

function elapsed(): HTMLElement {
  return screen.getByRole('timer', { name: '지난 시간' })
}

function speed(): string | null | undefined {
  return screen.getAllByRole<HTMLInputElement>('radio').find((radio) => radio.checked)?.closest('label')?.textContent
}

function graphButton(): HTMLElement {
  return within(screen.getByRole('region', { name: '그래프' })).getByRole('button', { name: '그래프' })
}

function blocks(): HTMLElement[] {
  return within(screen.getByRole('region', { name: '캔버스' })).getAllByRole('group')
}

function selectedCount(): number {
  return blocks().filter((block) => block.getAttribute('aria-label')?.endsWith(', 고름')).length
}

// 보는 키가 바꾸는 것 모두
function viewState() {
  return { running: screen.queryByRole('button', { name: '멈춤' }) !== null, speed: speed(), graph: graphButton().getAttribute('aria-expanded'), elapsed: elapsed().textContent }
}

const VIEW_KEYS: readonly Keys[] = [{ code: 'Space', key: ' ' }, { code: 'KeyR', key: 'r' }, { code: 'BracketRight', key: ']' }, { code: 'KeyG', key: 'g' }]

describe('SPEC-009 빠르게 고치기 — 보는 키', () => {
  it('AC-23 Space 가 멈춤과 이어 가기를 바꾸고 단추의 이름이 같이 바뀐다. 포커스는 옮기지 않는다', () => {
    const frames = renderApp()
    blocks()[0].focus()

    expect(press({ code: 'Space', key: ' ' })).toBe(false)
    expect(button('이어 가기')).toBeInTheDocument()
    runFrames(frames, 60)
    expect(elapsed()).toHaveTextContent('0:00')
    expect(blocks()[0]).toHaveFocus()

    press({ code: 'Space', key: ' ' })
    expect(button('멈춤')).toBeInTheDocument()
    runFrames(frames, 60)
    expect(elapsed()).toHaveTextContent('0:02')
  })

  it('AC-23 부하 테스트가 끝난 뒤의 Space 는 끝 값으로 이어 간다', () => {
    const frames = renderApp({ architecture: LOAD_TEST })
    fireEvent.click(screen.getByRole('radio', { name: '16배' }))
    runFrames(frames, 510)
    expect(button('끝 값으로 이어 가기')).toBeInTheDocument()

    press({ code: 'Space', key: ' ' })

    expect(button('멈춤')).toBeInTheDocument()
    runFrames(frames, 20)
    expect(elapsed()).toHaveTextContent('5:12')
  })

  it('AC-23 Space 를 누르고 있어도 한 번만 바뀌고, 되풀이된 것도 화면을 스크롤하지 않는다', () => {
    renderApp()
    press({ code: 'Space', key: ' ' })
    expect(press({ code: 'Space', key: ' ', repeat: true })).toBe(false)
    expect(button('이어 가기')).toBeInTheDocument()
  })

  it('AC-24 R 이 처음부터다', () => {
    const frames = renderApp()
    runFrames(frames, 60)
    expect(elapsed()).toHaveTextContent('0:02')

    press({ code: 'KeyR', key: 'r' })

    expect(elapsed()).toHaveTextContent('0:00')
  })

  it('AC-24 ] 와 [ 가 빠르기를 한 칸씩 바꾸고 끝에서는 그대로다', () => {
    renderApp()
    const speeds = [']', ']', ']', '[', '[', '['].map((key) => {
      press({ code: key === ']' ? 'BracketRight' : 'BracketLeft', key })
      return speed()
    })
    expect(speeds).toEqual(['4배', '16배', '16배', '4배', '1배', '1배'])
  })

  it('AC-24 G 가 그래프를 접고 펼친다', () => {
    renderApp()
    expect(graphButton()).toHaveAttribute('aria-expanded', 'true')
    press({ code: 'KeyG', key: 'g' })
    expect(graphButton()).toHaveAttribute('aria-expanded', 'false')
    press({ code: 'KeyG', key: 'g' })
    expect(graphButton()).toHaveAttribute('aria-expanded', 'true')
  })

  it('AC-25 한글 입력 상태에서도 같은 자리의 키가 같은 일을 하고, ⌘R 은 받지 않는다', () => {
    const frames = renderApp()
    runFrames(frames, 60)

    expect(press({ code: 'KeyR', key: 'r', metaKey: true })).toBe(true)
    expect(elapsed()).toHaveTextContent('0:02')
    press({ code: 'KeyR', key: 'ㄱ' })
    expect(elapsed()).toHaveTextContent('0:00')
    press({ code: 'KeyG', key: 'ㅎ' })
    expect(graphButton()).toHaveAttribute('aria-expanded', 'false')
  })

  it('AC-26 숫자 칸·이름 칸에 포커스가 있으면 보는 키가 칸의 것이다', () => {
    const frames = renderApp()
    fireEvent.click(blocks()[1])
    runFrames(frames, 60)
    const before = viewState()
    const panel = screen.getByRole('complementary', { name: '설정' })
    for (const field of [screen.getByRole('textbox', { name: '사용자 초당 요청 수' }), within(panel).getByRole('textbox', { name: '이름' })]) {
      field.focus()
      for (const keys of VIEW_KEYS) expect(press(keys), keys.code).toBe(true)
      expect(viewState()).toEqual(before)
    }
  })

  it('AC-27 좁은 화면에서 보는 키는 되고 고치는 키는 아무 일도 하지 않는다', () => {
    renderApp({ wide: false })
    const count = blocks().length
    press({ code: 'Space', key: ' ' })
    press({ code: 'BracketRight', key: ']' })
    press({ code: 'KeyG', key: 'g' })
    expect(viewState()).toMatchObject({ running: false, speed: '4배', graph: 'true' })

    for (const keys of [{ code: 'Digit3', key: '3' }, { code: 'KeyA', key: 'a', metaKey: true }, { code: 'KeyD', key: 'd', metaKey: true }, { code: 'Delete', key: 'Delete' }]) {
      expect(press(keys), keys.code).toBe(true)
    }
    expect(blocks()).toHaveLength(count)
    expect(selectedCount()).toBe(0)
  })

  it('AC-12 블록의 Space 는 고르지 않고 멈춘다. 고르는 것은 Enter 다', () => {
    renderApp()
    blocks()[1].focus()
    press({ code: 'Space', key: ' ' })
    expect(selectedCount()).toBe(0)
    expect(button('이어 가기')).toBeInTheDocument()

    press({ code: 'Enter', key: 'Enter' })
    expect(selectedCount()).toBe(1)
  })

  it('AC-32 이름 메뉴 · "새로운 기능" 창이 열려 있는 동안 보는 키가 아무 일도 하지 않고, 닫으면 다시 된다', () => {
    const frames = renderApp()
    runFrames(frames, 60)
    const before = viewState()
    const nameButton = within(screen.getByRole('banner')).getAllByRole('button')[1]
    // 포커스가 메뉴·창 밖(문서)에 있어도 받지 않는다
    const expectIgnored = (): void => {
      for (const keys of VIEW_KEYS) expect(fireEvent.keyDown(document.body, keys), keys.code).toBe(true)
    }

    fireEvent.click(nameButton)
    expect(screen.getByRole('group', { name: '이름 메뉴' })).toBeInTheDocument()
    expectIgnored()
    fireEvent.click(nameButton)
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /^새로운 기능, v/ }))
    const dialog = screen.getByRole('dialog', { name: '새로운 기능' })
    expectIgnored()
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))

    expect(viewState()).toEqual(before)
    fireEvent.keyDown(document.body, { code: 'KeyG', key: 'g' })
    expect(graphButton()).toHaveAttribute('aria-expanded', 'false')
  })
})
