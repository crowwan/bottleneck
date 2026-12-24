import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { version as packageVersion } from '../package.json'
import { App } from './App'
import { createNoticeStore } from './notice/noticeStore'
import { RELEASE_NOTES } from './release/notes'
import { SEEN_VERSION_KEY } from './release/seen'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { exampleById } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames, type ManualTimer } from './test/frames'
import { noticeRegion } from './test/frame'
import { V1_API_DB_TEXT } from './test/savedV1'
import { failingStorage, memoryStorage, type MemoryStorage } from './test/storage'
import { SAVE_DELAY_MS } from './workspace/deferredSaver'
import { documentFromExample, type WorkDocument } from './workspace/document'
import { CURRENT_KEY, type KeyValueStorage } from './workspace/storage'

// SPEC-007 버전 단추와 새로운 기능 창을 앱에 이은 것(#166)과 새 버전 알림(#167). 포커스가 갇히고 돌아오는 것, Esc 로 닫히는 것, 배치는 e2e/whats-new.spec.ts

const VERSION = `v${packageVersion.split('.').slice(0, 2).join('.')}`

type Rendered = { frames: ManualFrames; storage: MemoryStorage; timer: ManualTimer }

function renderApp({ wide = true, initialDocument }: { wide?: boolean; initialDocument?: WorkDocument } = {}): Rendered {
  const frames = manualFrames()
  const storage = memoryStorage()
  const timer = manualTimer()
  render(
    <App
      initialDocument={initialDocument}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={storage}
      timer={timer}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return { frames, storage, timer }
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
    const { storage, timer } = renderApp()
    act(() => timer.advance(SAVE_DELAY_MS * 2))
    const before = { writes: storage.writes, items: new Map(storage.items) }

    openWhatsNew()
    fireEvent.click(closeButton())
    act(() => timer.advance(SAVE_DELAY_MS * 2))

    expect(undoButton()).toBeDisabled()
    expect(storage.items).toEqual(before.items)
    expect(storage.writes).toBe(before.writes)
  })
})

describe('SPEC-007 새로운 기능 보기 — 새 버전 알림', () => {
  // v0.1.0 이 저장한 문서(본 버전은 적지 않았다)
  const SAVED_BY_V01 = { [CURRENT_KEY]: JSON.stringify({ modified: true, file: V1_API_DB_TEXT }) }
  const BROKEN_SAVE = { [CURRENT_KEY]: '{깨짐' }

  // 지금 버전은 맨 위 글 묶음의 것이다. 버전이 올라가도 고치지 않는다
  const CURRENT = RELEASE_NOTES[0].version
  const VERSION_BUTTON = `새로운 기능, v${CURRENT}`
  const NOTICE = `v${CURRENT} 에 새 기능이 있습니다`

  // 지금 버전으로 연다. 이미 떠 있던 것은 치운다(새로 고침)
  function open(storage: KeyValueStorage | null, { version = `${CURRENT}.0` }: { version?: string } = {}): { noticeTimer: ManualTimer } {
    cleanup()
    const frames = manualFrames()
    const noticeTimer = manualTimer()
    render(
      <App
        version={version}
        frames={frames}
        visibility={manualVisibility()}
        screenWidth={manualScreenWidth(true)}
        notices={createNoticeStore(noticeTimer)}
        storage={storage}
        timer={manualTimer()}
        pageHide={manualPageHide()}
      />,
    )
    act(() => frames.advance(0))
    return { noticeTimer }
  }

  function notice(): HTMLElement {
    return noticeRegion()
  }

  // misfit: 틀이 어긋난 옛 문서면 정리를 권하는 알림(SPEC-016)만 있다
  function expectNoNotice({ misfit = false } = {}): void {
    if (misfit) expect(notice()).toHaveTextContent(/^틀이 겹칩니다$/)
    else expect(notice()).toBeEmptyDOMElement()
    expect(screen.queryByRole('button', { name: '보기' })).not.toBeInTheDocument()
  }

  function click(name: string): void {
    fireEvent.click(screen.getByRole('button', { name }))
  }

  function freshMarks(): HTMLElement[] {
    return within(screen.getByRole('dialog')).queryAllByText('새로')
  }

  it('AC-14 본 버전이 옛것이면 알림과 단추 "보기"·닫기가 보이고 저절로 사라지지 않는다', () => {
    const storage = memoryStorage({ [SEEN_VERSION_KEY]: '0.1' })
    const { noticeTimer } = open(storage)
    act(() => noticeTimer.advance(60_000))

    expect(notice()).toHaveTextContent(NOTICE)
    expect(screen.getByRole('button', { name: '보기' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '알림 닫기' })).toBeInTheDocument()
    // 사람이 닫기 전에는 본 것이 아니다
    expect(storage.getItem(SEEN_VERSION_KEY)).toBe('0.1')
  })

  it('AC-15·AC-11 "보기"를 누르면 알림이 사라지고 "새로"가 붙은 창이 열린다. 닫았다 다시 열면 "새로"가 없고, 다시 열어도 알림이 없다', () => {
    // 글 묶음의 어느 버전보다도 옛것을 본 브라우저
    const storage = memoryStorage({ [SEEN_VERSION_KEY]: '0.0' })
    open(storage)

    click('보기')

    expect(notice()).toBeEmptyDOMElement()
    expect(freshMarks()).toHaveLength(RELEASE_NOTES.length)
    expect(storage.getItem(SEEN_VERSION_KEY)).toBe(CURRENT)
    fireEvent.click(closeButton())
    click(VERSION_BUTTON)
    expect(freshMarks()).toHaveLength(0)

    open(storage)
    expectNoNotice()
  })

  // 창을 열어 "새로"가 붙은 글 묶음의 버전만, 보이는 차례대로
  function freshVersions(items: Record<string, string>): string[] {
    open(memoryStorage(items))
    click('보기')
    const dialog = within(screen.getByRole('dialog'))
    return RELEASE_NOTES.map(({ version }) => version).filter(
      (version) => within(dialog.getByRole('region', { name: (name) => name.startsWith(`v${version} · `) })).queryByText('새로') !== null,
    )
  }

  it('AC-11 v0.1 을 본 브라우저와 v0.1 을 쓰던 브라우저에서는 "새로"가 v0.2 부터 붙고 v0.1 에는 없다', () => {
    const afterFirst = RELEASE_NOTES.map(({ version }) => version).filter((version) => version !== '0.1')
    for (const items of [{ [SEEN_VERSION_KEY]: '0.1' }, SAVED_BY_V01]) expect(freshVersions(items)).toEqual(afterFirst)
  })

  it('AC-11 바로 앞 버전을 본 브라우저에서는 저장된 문서가 있든 없든 "새로"가 지금 버전에만 붙는다', () => {
    const seenPrevious = { [SEEN_VERSION_KEY]: RELEASE_NOTES[1].version }
    for (const items of [seenPrevious, { ...SAVED_BY_V01, ...seenPrevious }]) expect(freshVersions(items)).toEqual([CURRENT])
  })

  it('AC-16 ×를 누르면 다시 열어도 알림이 없고, 그 뒤에 연 창에는 "새로"가 없다', () => {
    const storage = memoryStorage({ [SEEN_VERSION_KEY]: '0.0' })
    open(storage)

    click('알림 닫기')

    expectNoNotice()
    click(VERSION_BUTTON)
    expect(freshMarks()).toHaveLength(0)
    open(storage)
    expectNoNotice()
  })

  it('AC-16·AC-11 알림을 두고 버전 단추로 열어도 "새로"가 붙고, 다시 열면 알림이 없다', () => {
    const storage = memoryStorage({ [SEEN_VERSION_KEY]: '0.0' })
    open(storage)

    click(VERSION_BUTTON)

    expect(freshMarks()).toHaveLength(RELEASE_NOTES.length)
    open(storage)
    expectNoNotice()
  })

  it('AC-17 다른 알림에 밀려 사라졌으면 다시 열 때 또 뜬다', () => {
    const storage = memoryStorage({ [SEEN_VERSION_KEY]: '0.1' })
    open(storage)

    click('큐로 나눈 비동기 작업')
    fireEvent.click(within(screen.getByRole('group', { name: '이름 메뉴' })).getByRole('button', { name: 'API 서버 + DB' }))
    expect(notice()).toHaveTextContent('API 서버 + DB 열림')
    expect(screen.queryByRole('button', { name: '보기' })).not.toBeInTheDocument()

    open(storage)
    expect(notice()).toHaveTextContent(NOTICE)
  })

  it('AC-18·AC-11 처음 온 사람에게는 알림도 "새로"도 없고, 다시 열어도 없다', () => {
    const storage = memoryStorage()
    open(storage)
    expectNoNotice()
    expect(storage.getItem(SEEN_VERSION_KEY)).toBe(CURRENT)
    click(VERSION_BUTTON)
    expect(freshMarks()).toHaveLength(0)

    open(storage)
    expectNoNotice()
  })

  it('AC-19 v0.1 을 쓰던 브라우저(문서만 있다)에서는 "0.1" 을 적고 알린다. 닫지 않고 다시 열면 또 뜬다', () => {
    const storage = memoryStorage(SAVED_BY_V01)
    open(storage)
    expect(notice()).toHaveTextContent(NOTICE)
    expect(storage.getItem(SEEN_VERSION_KEY)).toBe('0.1')

    open(storage)
    expect(notice()).toHaveTextContent(NOTICE)
  })

  it('AC-20 저장된 것을 읽지 못했으면 그 알림만 보이고 본 버전을 적지 않으며, 새 버전 알림은 다음에 열 때 뜬다', () => {
    for (const before of ['0.1', null]) {
      const storage = memoryStorage(BROKEN_SAVE)
      if (before !== null) storage.setItem(SEEN_VERSION_KEY, before)
      open(storage)
      expect(notice()).toHaveTextContent('저장된 것을 읽지 못해 예시를 열었습니다')
      expect(screen.queryByRole('button', { name: '보기' })).not.toBeInTheDocument()
      expect(storage.getItem(SEEN_VERSION_KEY)).toBe(before)

      open(storage)
      expect(notice()).toHaveTextContent(NOTICE)
    }
  })

  it('AC-21 저장소가 없거나 쓸 수 없으면 옛것을 본 브라우저여도 알림이 없고, 버전 단추로 창이 열린다', () => {
    const oldDocument = failingStorage(SAVED_BY_V01)
    for (const storage of [null, failingStorage(), oldDocument, failingStorage({ [SEEN_VERSION_KEY]: '0.0' })]) {
      open(storage)
      expectNoNotice({ misfit: storage === oldDocument })
      click(VERSION_BUTTON)
      expect(screen.getByRole('dialog', { name: '새로운 기능' })).toBeInTheDocument()
    }
    // 마지막 것(0.0 을 본 브라우저): 적지는 못해도 닫았다 다시 열면 "새로"가 없다
    expect(freshMarks()).toHaveLength(RELEASE_NOTES.length)
    fireEvent.click(closeButton())
    click(VERSION_BUTTON)
    expect(freshMarks()).toHaveLength(0)
  })

  it('AC-22 더 새것을 본 브라우저면 알림이 없고 창을 열어도 본 버전을 고치지 않는다', () => {
    const storage = memoryStorage({ [SEEN_VERSION_KEY]: '99.0' })
    open(storage)
    expectNoNotice()
    click(VERSION_BUTTON)
    expect(storage.getItem(SEEN_VERSION_KEY)).toBe('99.0')
  })

  it('AC-22 본 버전이 알 수 없는 값이면 알림이 없고 지금 버전으로 고쳐 적는다', () => {
    const storage = memoryStorage({ ...SAVED_BY_V01, [SEEN_VERSION_KEY]: '모름' })
    open(storage)
    expectNoNotice({ misfit: true })
    expect(storage.getItem(SEEN_VERSION_KEY)).toBe(CURRENT)
  })
})
