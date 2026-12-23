// SPEC-011 요소 알아보기: 알아보기 창을 앱에서 여닫는 길(#253). 키의 표는 src/controls/shortcuts.test.ts, 창의 몸은 src/learn/LearnDialog.test.tsx,
// 닫힌 뒤의 포커스·Esc·실제 배치는 e2e/learn.spec.ts(jsdom 의 dialog 는 포커스를 돌려주지 않는다)
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'

function renderApp(wide = true): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      saveTimer={manualTimer()}
      pageHide={manualPageHide()}
      mac
    />,
  )
  act(() => frames.advance(0))
  return frames
}

// 앱이 받으면(브라우저 기본 동작을 막으면) false
function pressI(target: Element = document.body, repeat = false): boolean {
  return fireEvent.keyDown(target, { code: 'KeyI', key: 'i', repeat })
}

function queryDialog(): HTMLElement | null {
  return screen.queryByRole('dialog', { name: '알아보기' })
}

function dialog() {
  return within(screen.getByRole('dialog', { name: '알아보기' }))
}

describe('SPEC-011 알아보기 창을 여닫는 길', () => {
  it('AC-16 키 I 로 열고 한 번 더 누르면 닫힌다. 누르고 있어 되풀이된 것은 여닫지 않는다', () => {
    renderApp()
    expect(pressI()).toBe(false)
    expect(queryDialog()).toBeInTheDocument()
    pressI(dialog().getByRole('button', { name: '닫기' }), true)
    expect(queryDialog()).toBeInTheDocument()

    expect(pressI(dialog().getByRole('button', { name: '닫기' }))).toBe(false)

    expect(queryDialog()).not.toBeInTheDocument()
  })

  it('AC-21 키로 다시 열면 마지막에 본 항목이다', () => {
    renderApp()
    pressI()
    fireEvent.click(dialog().getByRole('button', { name: 'Pending' }))
    pressI()
    pressI()
    expect(dialog().getByRole('heading', { level: 3 })).toHaveTextContent('Pending')
  })

  it('AC-22 글자를 치는 칸에 포커스가 있거나 이름 메뉴 · 다른 창이 떠 있으면 I 를 받지 않는다', () => {
    renderApp()
    const expectIgnored = (target?: Element): void => {
      expect(pressI(target)).toBe(true)
      expect(queryDialog()).not.toBeInTheDocument()
    }
    expectIgnored(within(screen.getByRole('contentinfo')).getAllByRole('textbox')[0])

    const [version, name] = within(screen.getByRole('banner')).getAllByRole('button')
    fireEvent.click(name)
    expect(screen.getByRole('group', { name: '이름 메뉴' })).toBeInTheDocument()
    expectIgnored()
    fireEvent.click(name)
    for (const [button, title] of [[version, '새로운 기능'], [screen.getByRole('button', { name: '단축키' }), '단축키']] as const) {
      fireEvent.click(button)
      const opened = within(screen.getByRole('dialog', { name: title }))
      expectIgnored()
      fireEvent.click(opened.getByRole('button', { name: '닫기' }))
    }
    expect(pressI()).toBe(false)
    expect(queryDialog()).toBeInTheDocument()
  })

  it('AC-22 단축키 목록의 보기 묶음에 "알아보기 — I" 줄이 있다', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: '단축키' }))
    const rows = within(screen.getByRole('region', { name: '보기' })).getAllByRole('listitem').map((row) => row.textContent)
    expect(rows).toContain('알아보기 I')
  })

  it('AC-23 좁은 화면은 캔버스의 단추로 열고, 목록은 고르는 칸 하나다', () => {
    renderApp(false)
    const canvas = within(screen.getByRole('region', { name: '캔버스' }))
    fireEvent.click(canvas.getByRole('button', { name: '알아보기' }))
    expect(dialog().getByRole('combobox', { name: '항목' })).toBeInTheDocument()
  })

  it('AC-23 넓은 화면의 캔버스에는 단추가 없다', () => {
    renderApp()
    expect(screen.getAllByRole('button', { name: '알아보기' })).toHaveLength(1)
    expect(within(screen.getByRole('region', { name: '캔버스' })).queryByRole('button', { name: '알아보기' })).not.toBeInTheDocument()
  })

  it('AC-28 떠 있는 동안 지난 시간이 오르고 닫은 뒤 이어진다', () => {
    const frames = renderApp()
    const run = (): void => act(() => {
      for (let frame = 0; frame < 120; frame += 1) frames.advance(1000 / 60)
    })
    pressI()
    run()
    expect(screen.getByRole('timer', { name: '지난 시간' })).toHaveTextContent('0:02')
    pressI()
    run()
    expect(screen.getByRole('timer', { name: '지난 시간' })).toHaveTextContent('0:04')
  })
})
