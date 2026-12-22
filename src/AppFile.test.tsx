// SPEC-004 파일로 내보내기와 불러오기(#91): 앱의 이름 메뉴에 붙인 파일 줄과 숨긴 파일 입력, 열지 못한 알림의 닫기.
// 줄 부품과 파일 입력 하나의 규칙은 src/doc/FileRows.test.tsx 가 본다
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { createConnection, type Architecture } from './sim/architecture'
import { BASELINE_ARCHITECTURE } from './sim/baseline'
import { exampleById } from './sim/examples'
import { parseArchitecture, serializeArchitecture } from './sim/format'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualTimer } from './test/frames'
import { memoryStorage, type MemoryStorage } from './test/storage'
import { SAVE_DELAY_MS } from './workspace/deferredSaver'

const FIRST_NAME = '큐로 나눈 비동기 작업'
const API_DB = exampleById('apiDb')

// 순환이 있는 아키텍처(검사에 걸린다)
const CYCLE: Architecture = {
  ...BASELINE_ARCHITECTURE,
  connections: [...BASELINE_ARCHITECTURE.connections, createConnection('loop', 'worker', 'api')],
}

type Rendered = { storage: MemoryStorage; saveTimer: ManualTimer }

// 처음 방문(저장된 것 없음 → "큐로 나눈 비동기 작업")으로 연다. 화면은 넓은 화면이 기본
function renderApp({ wide = true }: { wide?: boolean } = {}): Rendered {
  const frames = manualFrames()
  const storage = memoryStorage()
  const saveTimer = manualTimer()
  render(
    <App
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={storage}
      saveTimer={saveTimer}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return { storage, saveTimer }
}

// 위 줄에서 버전 단추 다음이 이름 단추다
function nameButton(): HTMLElement {
  return within(screen.getByRole('banner')).getAllByRole('button')[1]
}

function docMenu(): HTMLElement {
  return screen.getByRole('group', { name: '이름 메뉴' })
}

function menuRow(name: string): HTMLElement {
  return within(docMenu()).getByRole('button', { name })
}

function canvasRegion(): HTMLElement {
  return screen.getByRole('region', { name: '캔버스' })
}

function blockNames(): string[] {
  return within(canvasRegion())
    .getAllByRole('group')
    .map((block) => block.getAttribute('aria-label')?.split(',')[0] ?? '')
}

function noticeText(): string {
  return within(canvasRegion()).getByRole('status').textContent ?? ''
}

// 메뉴의 "파일 불러오기"를 누르고 고르는 창에서 파일을 고른다(창 대신 숨긴 입력에 바로 넣는다)
function importFile(text: string, fileName: string): void {
  fireEvent.click(nameButton())
  fireEvent.click(menuRow('파일 불러오기'))
  fireEvent.change(screen.getByLabelText('불러올 파일'), { target: { files: [new File([text], fileName, { type: 'application/json' })] } })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('SPEC-004 저장과 예시 — 앱의 파일 줄', () => {
  it.each([
    ['넓은 화면', true],
    ['좁은 화면', false],
  ])('AC-9 %s의 메뉴에 "파일" 묶음(파일로 내보내기·파일 불러오기)이 예시 묶음 뒤에 있다', (_screen, wide) => {
    renderApp({ wide })
    fireEvent.click(nameButton())

    const examples = within(docMenu()).getByRole('group', { name: '예시' })
    const files = within(docMenu()).getByRole('group', { name: '파일' })
    expect(examples.compareDocumentPosition(files) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(files).getAllByRole('button').map((row) => row.textContent)).toEqual(['파일로 내보내기지금 아키텍처를 .json 으로', '파일 불러오기'])
  })

  it('AC-31 파일로 내보내면 〈이름〉.json 이 내려받아지고 내용은 지금 아키텍처와 이름이다. 메뉴는 닫히고 포커스는 이름 단추로', async () => {
    renderApp()
    const blobs: Blob[] = []
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: (blob: Blob) => {
        blobs.push(blob)
        return 'blob:bottleneck'
      },
    })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => undefined })
    const clicked: Array<{ href: string; download: string }> = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.getAttribute('href') ?? '', download: this.download })
    })

    fireEvent.click(nameButton())
    fireEvent.click(menuRow('파일로 내보내기'))

    expect(clicked).toEqual([{ href: 'blob:bottleneck', download: `${FIRST_NAME}.json` }])
    expect(blobs).toHaveLength(1)
    expect(parseArchitecture(await blobs[0].text())).toMatchObject({ ok: true, name: FIRST_NAME, architecture: BASELINE_ARCHITECTURE })
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()
    expect(nameButton()).toHaveFocus()
    // 내보내기는 알림을 띄우지 않는다(스펙 표에 없다)
    expect(noticeText()).toBe('')
  })

  it('"파일 불러오기"를 누르면 메뉴가 닫히고 포커스는 이름 단추로, 숨긴 파일 입력은 메뉴 밖에 남는다', () => {
    renderApp()
    const input = screen.getByLabelText<HTMLInputElement>('불러올 파일')
    const opened = vi.spyOn(input, 'click')

    fireEvent.click(nameButton())
    fireEvent.click(menuRow('파일 불러오기'))
    expect(opened).toHaveBeenCalledOnce()
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).not.toBeInTheDocument()
    expect(nameButton()).toHaveFocus()
    expect(screen.getByLabelText('불러올 파일')).toBe(input)
  })

  it('AC-33 내보낸 파일을 불러오면 같은 아키텍처와 이름이 열리고 알림 "〈이름〉 열림"이 뜬다', async () => {
    renderApp()
    importFile(serializeArchitecture(API_DB.architecture, '우리 서비스'), '우리 서비스.json')

    await waitFor(() => expect(nameButton()).toHaveAccessibleName('우리 서비스'))
    expect(blockNames()).toEqual(API_DB.architecture.elements.map((element) => element.name))
    expect(noticeText()).toBe('우리 서비스 열림')
  })

  it('고친 문서에서 파일을 불러오면 고치던 것은 방금 것 칸에 들어가고 알림에 뒷말이 붙는다(파일도 다른 것 열기의 같은 길)', async () => {
    renderApp()
    fireEvent.click(nameButton())
    const field = within(docMenu()).getByRole('textbox', { name: '이름' })
    fireEvent.change(field, { target: { value: '고치던 것' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.click(nameButton())

    importFile(serializeArchitecture(API_DB.architecture, '우리 서비스'), '우리 서비스.json')
    await waitFor(() => expect(nameButton()).toHaveAccessibleName('우리 서비스'))
    expect(noticeText()).toBe('우리 서비스 열림 · 방금 것은 메뉴에 남았습니다')
    fireEvent.click(nameButton())
    expect(menuRow('방금 것 되살리기')).toHaveAccessibleDescription('고치던 것')
  })

  it('AC-35 name 이 없는 판 1 파일은 파일 이름을 이름으로 연다', async () => {
    renderApp()
    const text = JSON.stringify({ version: 1, elements: API_DB.architecture.elements, connections: API_DB.architecture.connections })
    importFile(text, '주문 서버.json')

    await waitFor(() => expect(nameButton()).toHaveAccessibleName('주문 서버'))
    expect(noticeText()).toBe('주문 서버 열림')
  })

  it('AC-34 순환이 있는 파일은 열리지 않고 캔버스·저장된 것이 그대로이며, 닫기가 있는 알림에 첫 문제가 알림 말투로(id 없이) 있다', async () => {
    const { storage, saveTimer } = renderApp()
    act(() => saveTimer.advance(SAVE_DELAY_MS))
    const saved = new Map(storage.items)
    const before = blockNames()

    importFile(serializeArchitecture(CYCLE, '순환'), '순환.json')

    await waitFor(() => expect(noticeText()).toBe('파일을 열지 못했습니다 — 아키텍처에 문제가 있습니다(연결이 순환을 이룹니다)'))
    expect(nameButton()).toHaveAccessibleName(FIRST_NAME)
    expect(blockNames()).toEqual(before)
    act(() => saveTimer.advance(SAVE_DELAY_MS))
    expect(storage.items).toEqual(saved)
    expect(screen.getByRole('button', { name: '알림 닫기' })).toBeInTheDocument()
  })

  it('열지 못한 알림의 닫기를 누르면 알림이 없어지고 포커스는 이름 단추로 간다(불러오기를 시작한 곳)', async () => {
    renderApp()
    importFile('bottleneck 아님', 'memo.json')
    await waitFor(() => expect(noticeText()).toBe('파일을 열지 못했습니다 — bottleneck 파일이 아닙니다'))

    const close = screen.getByRole('button', { name: '알림 닫기' })
    close.focus()
    fireEvent.click(close)
    expect(noticeText()).toBe('')
    expect(screen.queryByRole('button', { name: '알림 닫기' })).not.toBeInTheDocument()
    expect(nameButton()).toHaveFocus()
  })
})
