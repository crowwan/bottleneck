// SPEC-009 빠르게 고치기: 단축키 목록 창을 앱에 이은 것(#188). 표 자체는 src/controls/shortcuts.test.ts,
// 닫힌 뒤의 포커스·Esc·실제 배치는 e2e/shortcuts-dialog.spec.ts(jsdom 의 dialog 는 포커스를 돌려주지 않는다)
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { shortcutGroups } from './controls/shortcuts'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { exampleById } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

type Options = { wide?: boolean; mac?: boolean; broken?: boolean }

function renderApp({ wide = true, mac = true, broken = false }: Options = {}): ManualFrames {
  const frames = manualFrames()
  const connections = BASELINE_ARCHITECTURE.connections.map((connection) => (broken ? { ...connection, to: 'nowhere' } : connection))
  render(
    <App
      initialDocument={{ ...documentFromExample(exampleById('asyncQueue')), architecture: { ...BASELINE_ARCHITECTURE, connections } }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      saveTimer={manualTimer()}
      pageHide={manualPageHide()}
      mac={mac}
    />,
  )
  act(() => frames.advance(0))
  return frames
}

type Keys = { code: string; key: string; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean }

const QUESTION: Keys = { code: 'Slash', key: '?', shiftKey: true }

// 앱이 받으면(브라우저 기본 동작을 막으면) false
function press(keys: Keys, target: Element = document.body): boolean {
  return fireEvent.keyDown(target, keys)
}

function queryDialog(): HTMLElement | null {
  return screen.queryByRole('dialog', { name: '단축키' })
}

function helpButton(): HTMLElement {
  return screen.getByRole('button', { name: '단축키' })
}

function closeButton(): HTMLElement {
  return within(screen.getByRole('dialog')).getByRole('button', { name: '닫기' })
}

// 창에 보이는 것: 묶음마다 제목과 줄의 글자
function shownGroups(): Array<{ title: string | null; rows: Array<string | null> }> {
  return within(screen.getByRole('dialog', { name: '단축키' }))
    .getAllByRole('region')
    .map((group) => ({
      title: within(group).getByRole('heading').textContent,
      rows: within(group).getAllByRole('listitem').map((row) => row.textContent),
    }))
}

function tableGroups(options: { mac: boolean; wide: boolean }): ReturnType<typeof shownGroups> {
  return shortcutGroups(options).map(({ title, rows }) => ({
    title,
    rows: rows.map(({ label, keys }) => `${label} ${keys.map((combo) => combo.join(' ')).join(' · ')}`),
  }))
}

function blockNames(): Array<string | null> {
  return within(screen.getByRole('region', { name: '캔버스' })).getAllByRole('group').map((block) => block.getAttribute('aria-label'))
}

describe('SPEC-009 단축키 목록 창', () => {
  it('AC-28 "?" 키와 놓기 줄의 ? 단추로 이름이 "단축키"인 창이 열리고, 고치기·보기 묶음에 표의 줄이 다 있다', () => {
    renderApp()
    for (const open of [() => press(QUESTION), () => fireEvent.click(helpButton())]) {
      expect(queryDialog()).not.toBeInTheDocument()
      open()
      expect(shownGroups().map(({ title }) => title)).toEqual(['고치기', '보기'])
      expect(shownGroups()).toEqual(tableGroups({ mac: true, wide: true }))
      fireEvent.click(closeButton())
    }
    expect(queryDialog()).not.toBeInTheDocument()
  })

  it('AC-28 "?" 를 한 번 더 누르면 닫히고, 누르고 있어 되풀이된 것은 여닫지 않는다', () => {
    renderApp()
    expect(press(QUESTION)).toBe(false)
    fireEvent.keyDown(closeButton(), { ...QUESTION, repeat: true })
    expect(queryDialog()).toBeInTheDocument()

    expect(press(QUESTION, closeButton())).toBe(false)

    expect(queryDialog()).not.toBeInTheDocument()
  })

  it('AC-29 떠 있는 동안 지난 시간이 오르고 앱 단축키가 아키텍처를 고치지 않는다. 닫으면 다시 받는다', () => {
    const frames = renderApp()
    // 되돌릴 것 하나와 고른 요소 하나를 둔다(놓으면 그 요소를 고른다)
    fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: '큐' }))
    const names = blockNames()
    press(QUESTION)

    for (const keys of [
      { code: 'Escape', key: 'Escape' },
      { code: 'Delete', key: 'Delete' },
      { code: 'Backspace', key: 'Backspace' },
      { code: 'KeyZ', key: 'z', metaKey: true },
      { code: 'KeyA', key: 'a', metaKey: true },
      { code: 'KeyD', key: 'd', metaKey: true },
      { code: 'Digit3', key: '3' },
      { code: 'Space', key: ' ' },
    ]) {
      expect(press(keys, closeButton()), keys.code).toBe(true)
    }
    expect(blockNames()).toEqual(names)
    act(() => {
      for (let frame = 0; frame < 120; frame += 1) frames.advance(1000 / 60)
    })
    expect(screen.getByRole('timer', { name: '지난 시간' })).toHaveTextContent('0:02')

    fireEvent.click(closeButton())
    press({ code: 'KeyZ', key: 'z', metaKey: true })
    expect(blockNames()).toHaveLength(names.length - 1)
  })

  it('AC-30 맥이 아니면 ⌘ 자리에 Ctrl 이 적힌다', () => {
    renderApp({ mac: false })
    press(QUESTION)
    expect(shownGroups()).toEqual(tableGroups({ mac: false, wide: true }))
    expect(shownGroups()[0].rows).toContain('복제 Ctrl D')
    expect(queryDialog()).not.toHaveTextContent(/[⌘⇧]/)
  })

  it('AC-30 좁은 화면에는 ? 단추가 없고, "?" 키로 열면 보기 묶음만 보인다', () => {
    renderApp({ wide: false })
    expect(screen.queryByRole('button', { name: '단축키' })).not.toBeInTheDocument()

    press(QUESTION)

    expect(shownGroups()).toEqual(tableGroups({ mac: true, wide: false }))
    expect(shownGroups().map(({ title }) => title)).toEqual(['보기'])
  })

  it('AC-32 이름 메뉴 · "새로운 기능" 창이 열려 있는 동안 숫자 · F · ? 가 아무 일도 하지 않는다', () => {
    renderApp()
    const names = blockNames()
    const banner = within(screen.getByRole('banner'))
    const expectIgnored = (): void => {
      for (const keys of [QUESTION, { code: 'KeyF', key: 'f' }, { code: 'Digit1', key: '1' }, { code: 'Digit7', key: '7' }]) {
        expect(press(keys), keys.code).toBe(true)
      }
      expect(queryDialog()).not.toBeInTheDocument()
      expect(blockNames()).toEqual(names)
    }

    fireEvent.click(banner.getAllByRole('button')[1])
    expect(screen.getByRole('group', { name: '이름 메뉴' })).toBeInTheDocument()
    expectIgnored()
    fireEvent.click(banner.getAllByRole('button')[1])
    fireEvent.click(banner.getByRole('button', { name: /^새로운 기능, v/ }))
    expect(screen.getByRole('dialog', { name: '새로운 기능' })).toBeInTheDocument()
    expectIgnored()
  })

  it('문제 목록 화면에서는 "?" 를 받지 않는다', () => {
    renderApp({ broken: true })
    expect(screen.queryByRole('region', { name: '캔버스' })).not.toBeInTheDocument()
    expect(press(QUESTION)).toBe(true)
    expect(queryDialog()).not.toBeInTheDocument()
  })
})
