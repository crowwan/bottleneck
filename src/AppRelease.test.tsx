import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { version as packageVersion } from '../package.json'
import { App } from './App'
import { RELEASE_NOTES } from './release/notes'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { exampleById } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames, type ManualTimer } from './test/frames'
import { memoryStorage, type MemoryStorage } from './test/storage'
import { SAVE_DELAY_MS } from './workspace/deferredSaver'
import { documentFromExample, type WorkDocument } from './workspace/document'

// SPEC-007 버전 단추와 새로운 기능 창을 앱에 이은 것(#166). 포커스가 갇히고 돌아오는 것, Esc 로 닫히는 것, 배치는 e2e/whats-new.spec.ts

const VERSION = `v${packageVersion.split('.').slice(0, 2).join('.')}`

type Rendered = { frames: ManualFrames; storage: MemoryStorage; saveTimer: ManualTimer }

function renderApp({ wide = true, initialDocument }: { wide?: boolean; initialDocument?: WorkDocument } = {}): Rendered {
  const frames = manualFrames()
  const storage = memoryStorage()
  const saveTimer = manualTimer()
  render(
    <App
      initialDocument={initialDocument}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={storage}
      saveTimer={saveTimer}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return { frames, storage, saveTimer }
}

// 연결 하나가 없는 요소를 가리켜 문제 목록 화면이 뜨는 문서
const BROKEN: WorkDocument = {
  ...documentFromExample(exampleById('asyncQueue')),
  architecture: {
    ...BASELINE_ARCHITECTURE,
    connections: BASELINE_ARCHITECTURE.connections.map((connection) => (connection.id === 'c1' ? { ...connection, to: 'nowhere' } : connection)),
  },
}

function versionButton(): HTMLElement {
  return within(screen.getByRole('banner')).getByRole('button', { name: `새로운 기능, ${VERSION}` })
}

function openWhatsNew(): HTMLElement {
  fireEvent.click(versionButton())
  return screen.getByRole('dialog', { name: '새로운 기능' })
}

function closeButton(): HTMLElement {
  return within(screen.getByRole('dialog')).getByRole('button', { name: '닫기' })
}

function canvas(): HTMLElement {
  return screen.getByRole('region', { name: '캔버스' })
}

function blockNames(): Array<string | null> {
  return within(canvas()).getAllByRole('group').map((block) => block.getAttribute('aria-label'))
}

function selectedNames(): Array<string | null> {
  return blockNames().filter((name) => name?.endsWith(', 고름'))
}

function undoButton(): HTMLElement {
  return screen.getByRole('button', { name: '되돌리기' })
}

describe('SPEC-007 새로운 기능 보기 — 버전 단추', () => {
  it('AC-1·AC-2 앱 이름 바로 뒤에 package.json 의 앞 두 자리가 단추로 있다: 넓은 화면·좁은 화면·문제 목록 화면', () => {
    for (const options of [{ wide: true }, { wide: false }, { initialDocument: BROKEN }]) {
      renderApp(options)
      expect(versionButton()).toHaveTextContent(new RegExp(`^${VERSION.replace('.', '\\.')}$`))
      expect(screen.getByRole('heading', { level: 1, name: 'bottleneck' }).nextElementSibling).toBe(versionButton())
      cleanup()
    }
  })

  it('AC-5 누르면 글 묶음이 모두 든 "새로운 기능" 창이 열린다. 문제 목록 화면에서도 열리고 닫힌다', () => {
    for (const options of [{ wide: true }, { initialDocument: BROKEN }]) {
      renderApp(options)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

      const dialog = openWhatsNew()
      expect(within(dialog).getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual(
        RELEASE_NOTES.map(({ version, name }) => `v${version} · ${name}`),
      )
      fireEvent.click(closeButton())
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      cleanup()
    }
  })

  it('AC-7 닫으면 포커스가 버전 단추로 간다(누른 단추에 포커스를 주지 않는 브라우저에서도)', () => {
    renderApp()
    openWhatsNew()
    expect(versionButton()).not.toHaveFocus()

    fireEvent.click(closeButton())

    expect(versionButton()).toHaveFocus()
  })
})

describe('SPEC-007 새로운 기능 보기 — 창이 떠 있는 동안의 앱', () => {
  it('AC-9 지난 시간이 계속 오른다', () => {
    const { frames } = renderApp()
    openWhatsNew()
    const elapsed = screen.getByRole('timer', { name: '지난 시간' })
    expect(elapsed).toHaveTextContent('0:00')

    act(() => {
      for (let frame = 0; frame < 120; frame += 1) frames.advance(1000 / 60)
    })

    expect(elapsed).toHaveTextContent('0:02')
  })

  it('AC-10 Esc 는 고른 것을 풀지 않고 Delete·Backspace·⌘Z 는 아키텍처를 고치지 않는다. 닫으면 다시 받는다', () => {
    renderApp()
    // 되돌릴 것 하나와 고른 요소 하나를 둔다(놓으면 그 요소를 고른다)
    fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: '큐' }))
    const [names, selected] = [blockNames(), selectedNames()]
    expect(selected).toHaveLength(1)
    openWhatsNew()

    for (const key of [{ key: 'Escape' }, { key: 'Delete' }, { key: 'Backspace' }]) fireEvent.keyDown(closeButton(), key)
    // 브라우저 기본 동작도 막지 않는다(막으면 false)
    expect(fireEvent.keyDown(closeButton(), { key: 'z', metaKey: true })).toBe(true)
    expect(blockNames()).toEqual(names)
    expect(selectedNames()).toEqual(selected)

    fireEvent.click(closeButton())
    fireEvent.keyDown(versionButton(), { key: 'z', metaKey: true })
    expect(blockNames()).toHaveLength(names.length - 1)
  })

  it('AC-13 여닫아도 되돌릴 것이 생기지 않고 저장소에 쓰지 않는다', () => {
    const { storage, saveTimer } = renderApp()
    act(() => saveTimer.advance(SAVE_DELAY_MS * 2))
    const before = { writes: storage.writes, items: new Map(storage.items) }

    openWhatsNew()
    fireEvent.click(closeButton())
    act(() => saveTimer.advance(SAVE_DELAY_MS * 2))

    expect(undoButton()).toBeDisabled()
    expect(storage.items).toEqual(before.items)
    expect(storage.writes).toBe(before.writes)
  })
})
