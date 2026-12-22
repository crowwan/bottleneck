// SPEC-009 여럿을 골랐을 때(#187): 앱에서 같이 옮기기(화살표)·같이 지우기·복제와 되돌리기, 그 뒤의 고른 것·패널·조작 줄.
// 명령의 규칙(복제한 이름·자리·값)은 src/edit/commands.test.ts, 끌기와 실제로 겹치지 않는지는 e2e/multi-actions.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { exampleById } from './sim/examples'
import { validateArchitecture } from './sim/validate'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'
import { SAVE_DELAY_MS } from './workspace/deferredSaver'
import { documentFromExample } from './workspace/document'
import { loadWorkspace } from './workspace/storage'

// 앱을 열고, 지금 아키텍처를 읽는 함수를 돌려준다(저절로 저장된 것을 읽는다. 화면에 없는 설정·연결 값까지 본다)
function renderApp(): () => Architecture {
  const frames = manualFrames()
  const storage = memoryStorage()
  const saveTimer = manualTimer()
  render(
    <App
      initialDocument={documentFromExample(exampleById('asyncQueue'))}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(true)}
      storage={storage}
      saveTimer={saveTimer}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return () => {
    act(() => saveTimer.advance(SAVE_DELAY_MS))
    return loadWorkspace(storage).workspace.current.architecture
  }
}

function canvas(): HTMLElement {
  return screen.getByRole('region', { name: '캔버스' })
}

function block(name: string): HTMLElement {
  return within(canvas()).getByRole('group', { name: new RegExp(`^${name},`) })
}

function labels(): string[] {
  return within(canvas()).getAllByRole('group').map((each) => each.getAttribute('aria-label') ?? '')
}

function blockNames(): string[] {
  return labels().map((label) => label.split(',')[0])
}

function selectedNames(): string[] {
  return labels().filter((label) => label.endsWith(', 고름')).map((label) => label.split(',')[0])
}

function connectionNames(): Array<string | null> {
  return within(canvas()).queryAllByRole('img', { name: /^(호출|넣기|꺼내기):/ }).map((line) => line.getAttribute('aria-label'))
}

function panel(): HTMLElement {
  return screen.getByRole('complementary', { name: '설정' })
}

function pick(...names: string[]): void {
  names.forEach((name, index) => fireEvent.click(block(name), { shiftKey: index > 0 }))
}

// 지금 포커스가 있는 곳에서 누른다. 앱이 받으면(브라우저 기본 동작을 막으면) false
function press(keys: { key: string; code?: string; ctrlKey?: boolean; repeat?: boolean }): boolean {
  return fireEvent.keyDown(document.activeElement ?? document.body, keys)
}

// 맥이 아닌 자판(jsdom)이라 Ctrl 이다
const DUPLICATE = { key: 'd', code: 'KeyD', ctrlKey: true }

function undo(): void {
  fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
}

function canUndo(): boolean {
  return !screen.getByRole<HTMLButtonElement>('button', { name: '되돌리기' }).disabled
}

// 요소마다 처음 자리에서 움직인 만큼. 움직이지 않은 요소는 넣지 않는다
function moved(now: Architecture): Record<string, [number, number]> {
  const start = new Map(BASELINE_ARCHITECTURE.elements.map((element) => [element.id, element]))
  const shifts = now.elements.map(({ id, x, y }): [string, [number, number]] => [id, [x - (start.get(id)?.x ?? 0), y - (start.get(id)?.y ?? 0)]])
  return Object.fromEntries(shifts.filter(([, [x, y]]) => x !== 0 || y !== 0))
}

describe('SPEC-009 여럿을 골랐을 때 — 같이 옮기기', () => {
  it('AC-16 화살표 키가 고른 것 모두를 20px 옮기고, 블록을 떠나면 한 단계다', () => {
    const architecture = renderApp()
    pick('API 서버', '큐')
    block('큐').focus()

    press({ key: 'ArrowRight' })
    press({ key: 'ArrowRight' })
    press({ key: 'ArrowUp' })
    expect(moved(architecture())).toEqual({ api: [40, -20], queue: [40, -20] })

    // 떠났다가 다시 옮기면 다른 단계다
    act(() => block('큐').blur())
    block('API 서버').focus()
    press({ key: 'ArrowDown' })
    expect(moved(architecture())).toEqual({ api: [40, 0], queue: [40, 0] })

    undo()
    expect(moved(architecture())).toEqual({ api: [40, -20], queue: [40, -20] })
    undo()
    expect(moved(architecture())).toEqual({})
    expect(canUndo()).toBe(false)
  })

  it('AC-16 여럿을 고른 동안 고르지 않은 블록의 화살표 키는 아무것도 옮기지 않는다', () => {
    renderApp()
    pick('API 서버', '큐')
    block('DB').focus()

    press({ key: 'ArrowRight' })

    expect(canUndo()).toBe(false)
  })
})

describe('SPEC-009 여럿을 골랐을 때 — 블록 밖에서 누른 화살표', () => {
  it('AC-37 포커스가 캔버스나 문서에 있어도 고른 것이 모두 20px 옮겨지고, 이어서 누른 것은 한 단계다', () => {
    const architecture = renderApp()
    pick('API 서버', '큐')
    expect(document.body).toHaveFocus()

    expect(press({ key: 'ArrowRight' })).toBe(false)
    expect(press({ key: 'ArrowRight', repeat: true })).toBe(false)
    expect(moved(architecture())).toEqual({ api: [40, 0], queue: [40, 0] })
    // 포커스가 옮겨 가면 닫힌다
    act(() => canvas().focus())
    press({ key: 'ArrowDown' })
    expect(moved(architecture())).toEqual({ api: [40, 20], queue: [40, 20] })

    undo()
    expect(moved(architecture())).toEqual({ api: [40, 0], queue: [40, 0] })
    undo()
    expect(moved(architecture())).toEqual({})
    expect(canUndo()).toBe(false)
  })

  it('AC-37 고른 것이 바뀌면 앞에 옮긴 것은 한 단계로 닫힌다', () => {
    const architecture = renderApp()
    const selectAll = { key: 'a', code: 'KeyA', ctrlKey: true }
    pick('API 서버')
    press({ key: 'ArrowRight' })
    pick('큐')
    press({ key: 'ArrowRight' })
    press(selectAll)
    press({ key: 'ArrowUp' })

    undo()
    expect(moved(architecture())).toEqual({ api: [20, 0], queue: [20, 0] })
    undo()
    expect(moved(architecture())).toEqual({ api: [20, 0] })
    undo()
    expect(moved(architecture())).toEqual({})
  })

  it('AC-37 블록에 포커스가 있으면 블록만 받아 한 번에 한 칸이다', () => {
    const architecture = renderApp()
    pick('API 서버', '큐')
    block('큐').focus()

    press({ key: 'ArrowRight' })

    expect(moved(architecture())).toEqual({ api: [20, 0], queue: [20, 0] })
  })

  it('AC-37 단추에 포커스가 있거나 고른 요소가 없으면 옮기지 않고, 키를 브라우저에 넘긴다', () => {
    renderApp()
    expect(press({ key: 'ArrowRight' })).toBe(true)
    fireEvent.click(within(canvas()).getByRole('img', { name: /^호출: 사용자에서 ALB까지/ }))
    expect(press({ key: 'ArrowRight' })).toBe(true)

    pick('API 서버', '큐')
    within(panel()).getByRole('button', { name: '복제' }).focus()
    expect(press({ key: 'ArrowRight' })).toBe(true)
    expect(canUndo()).toBe(false)
  })
})

describe('SPEC-009 여럿을 골랐을 때 — 같이 지우기', () => {
  it.each([
    ['Delete', () => press({ key: 'Delete' })],
    ['Backspace', () => press({ key: 'Backspace' })],
    ['패널의 "지우기"', () => fireEvent.click(within(panel()).getByRole('button', { name: '지우기' }))],
  ])('AC-14·AC-17 %s 로 고른 요소와 닿은 연결이 모두 지워지고, 되돌리기 한 번에 모두 살아난다', (_name, remove) => {
    const architecture = renderApp()
    pick('API 서버', '큐')

    remove()

    expect(blockNames()).toEqual(['사용자', 'ALB', '캐시', 'DB', '작업 처리', '외부 AI API'])
    expect(connectionNames()).toEqual(['호출: 사용자에서 ALB까지', '호출: 캐시에서 DB까지', '호출: 작업 처리에서 외부 AI API까지'])
    expect(selectedNames()).toEqual([])
    expect(canvas()).toHaveFocus()

    undo()
    expect(architecture()).toEqual(BASELINE_ARCHITECTURE)
    expect(canUndo()).toBe(false)
  })
})

describe('SPEC-009 여럿을 골랐을 때 — 복제', () => {
  it.each([
    ['단축키', () => expect(press(DUPLICATE)).toBe(false)],
    ['패널의 "복제"', () => fireEvent.click(within(panel()).getByRole('button', { name: '복제' }))],
  ])('AC-14·AC-18·AC-19 %s 로 고른 요소와 그 사이의 연결만 하나 더 생기고 그것이 고른 상태다. 되돌리기 한 번에 없어진다', (_name, duplicate) => {
    const architecture = renderApp()
    pick('API 서버', '큐')

    duplicate()

    expect(blockNames()).toEqual([...BASELINE_ARCHITECTURE.elements.map(({ name }) => name), 'API 서버 2', '큐 2'])
    expect(connectionNames().slice(BASELINE_ARCHITECTURE.connections.length)).toEqual(['넣기: API 서버 2에서 큐 2까지'])
    expect(selectedNames()).toEqual(['API 서버 2', '큐 2'])
    expect(within(panel()).getByRole('heading', { name: '요소 2개' })).toBeInTheDocument()
    // 설정과 연결 값도 그대로 따라온다(넣기 2%)
    const { elements, connections } = architecture()
    const settingsOf = (name: string) => elements.find((element) => element.name === name)?.settings
    expect(settingsOf('API 서버 2')).toEqual(settingsOf('API 서버'))
    expect(connections.at(-1)?.share).toBe(0.02)

    undo()
    expect(architecture()).toEqual(BASELINE_ARCHITECTURE)
    expect(canUndo()).toBe(false)
  })

  it('키로 복제하면 포커스가 복제한 첫 블록으로 가, 이어서 화살표로 복제한 것을 모두 옮긴다. 되돌리기는 옮긴 것부터다', () => {
    const architecture = renderApp()
    pick('API 서버', '큐')
    block('큐').focus()
    press(DUPLICATE)
    expect(block('API 서버 2')).toHaveFocus()
    const placed = architecture()

    press({ key: 'ArrowRight' })

    const shifts = architecture().elements.map((element, index) => element.x - placed.elements[index].x)
    expect(shifts).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 20, 20])
    undo()
    expect(architecture()).toEqual(placed)
    undo()
    expect(blockNames()).toHaveLength(8)
  })

  it('패널의 "복제"를 누르면 포커스는 단추에 남아, 다시 누르면 복제한 것을 또 복제한다', () => {
    renderApp()
    pick('API 서버', '큐')
    const button = within(panel()).getByRole('button', { name: '복제' })
    button.focus()
    fireEvent.click(button)
    expect(button).toHaveFocus()
    fireEvent.click(button)

    expect(selectedNames()).toEqual(['API 서버 3', '큐 3'])
  })

  it('AC-20 하나만 고른 채로도 복제되고, 누르고 있어도 하나만 생긴다', () => {
    renderApp()
    pick('DB')

    press(DUPLICATE)
    // 되풀이된 키도 브라우저(북마크)로 넘기지 않는다
    expect(press({ ...DUPLICATE, repeat: true })).toBe(false)

    expect(selectedNames()).toEqual(['DB 2'])
    expect(blockNames()).toHaveLength(9)
    expect(connectionNames()).toHaveLength(BASELINE_ARCHITECTURE.connections.length)
    expect(within(panel()).getByRole('textbox', { name: '이름' })).toHaveValue('DB 2')
  })

  it('AC-20 연결만 골랐거나 고른 것이 없으면 아무 일도 없고, 키를 브라우저에 넘긴다', () => {
    renderApp()
    expect(press(DUPLICATE)).toBe(true)
    fireEvent.click(within(canvas()).getByRole('img', { name: /^호출: 사용자에서 ALB까지/ }))
    expect(press(DUPLICATE)).toBe(true)

    expect(blockNames()).toHaveLength(8)
    expect(connectionNames()).toHaveLength(7)
    expect(connectionNames()[0]).toMatch(/, 고름$/)
    expect(canUndo()).toBe(false)
  })

  it('AC-22 모두 복제해도 검사를 통과하고, 발생원의 줄이 조작 줄에 하나 는다', () => {
    const architecture = renderApp()
    press({ key: 'a', code: 'KeyA', ctrlKey: true })

    press(DUPLICATE)

    const copied = architecture()
    expect(copied.elements).toHaveLength(16)
    expect(copied.connections).toHaveLength(14)
    expect(validateArchitecture(copied)).toEqual([])
    const controls = within(screen.getByRole('contentinfo'))
    expect(controls.getAllByRole('slider').map((slider) => slider.getAttribute('aria-label'))).toEqual(['사용자 트래픽', '사용자 2 트래픽'])
    expect(controls.getByRole('textbox', { name: '사용자 2 초당 요청 수' })).toHaveValue('500')
  })
})
