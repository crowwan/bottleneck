import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createNoticeStore } from '../notice/noticeStore'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { exampleById } from '../sim/examples'
import { parseArchitecture, serializeArchitecture } from '../sim/format'
import { manualTimer } from '../test/frames'
import type { WorkDocument } from '../workspace/document'
import { createWorkspaceStore } from '../workspace/workspaceStore'
import { FileInput, FileRows } from './FileRows'

const API_DB = exampleById('apiDb')

function workspaceOf(current: WorkDocument) {
  return createWorkspaceStore({ initial: { current, kept: null }, storage: null, timer: manualTimer(), onSaveFailed: () => undefined })
}

// 받은 내려받기를 적어 두는 자리(브라우저의 내려받기 대신)
function recordingDownload() {
  const files: Array<{ text: string; fileName: string }> = []
  return { files, download: (text: string, fileName: string) => files.push({ text, fileName }) }
}

function renderRows(current: WorkDocument) {
  const workspace = workspaceOf(current)
  const recorder = recordingDownload()
  const onChoose = vi.fn()
  const onDone = vi.fn()
  render(<FileRows workspace={workspace} onChoose={onChoose} onDone={onDone} download={recorder.download} />)
  return { workspace, files: recorder.files, onChoose, onDone }
}

describe('SPEC-004 저장과 예시 — 파일 줄', () => {
  it('AC-9 "파일" 묶음에 "파일로 내보내기"(설명 "지금 아키텍처를 .json 으로")와 "파일 불러오기"가 있다', () => {
    renderRows({ name: API_DB.name, architecture: API_DB.architecture, modified: false })
    const group = screen.getByRole('group', { name: '파일' })
    expect(within(group).getAllByRole('button')).toHaveLength(2)
    expect(within(group).getByRole('button', { name: '파일로 내보내기' })).toHaveAccessibleDescription('지금 아키텍처를 .json 으로')
    expect(within(group).getByRole('button', { name: '파일 불러오기' })).toBeInTheDocument()
  })

  it('AC-31 내보내면 〈이름〉.json 으로 내려받고, 내용을 읽으면 같은 아키텍처와 이름이다. 메뉴는 닫힌다', () => {
    const { files, onDone } = renderRows({ name: '우리 서비스', architecture: API_DB.architecture, modified: true })
    fireEvent.click(screen.getByRole('button', { name: '파일로 내보내기' }))

    expect(files).toHaveLength(1)
    expect(files[0].fileName).toBe('우리 서비스.json')
    expect(files[0].text).toBe(serializeArchitecture(API_DB.architecture, '우리 서비스'))
    expect(parseArchitecture(files[0].text)).toMatchObject({ ok: true, name: '우리 서비스', architecture: API_DB.architecture })
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('AC-32 이름의 / 같은 글자는 파일 이름에서 - 가 된다(파일 안의 이름은 그대로)', () => {
    const { files } = renderRows({ name: 'API / DB: 1차', architecture: API_DB.architecture, modified: false })
    fireEvent.click(screen.getByRole('button', { name: '파일로 내보내기' }))

    expect(files[0].fileName).toBe('API - DB- 1차.json')
    expect(parseArchitecture(files[0].text)).toMatchObject({ ok: true, name: 'API / DB: 1차' })
  })

  it('내보내도 문서는 그대로다(고친 것 표시도 그대로)', () => {
    const { workspace } = renderRows({ name: '우리 서비스', architecture: API_DB.architecture, modified: true })
    const before = workspace.get()
    fireEvent.click(screen.getByRole('button', { name: '파일로 내보내기' }))
    expect(workspace.get()).toBe(before)
  })

  it('내보내기는 누를 때의 지금 문서를 쓴다(그린 뒤에 바뀐 이름·아키텍처)', () => {
    const { workspace, files } = renderRows({ name: API_DB.name, architecture: API_DB.architecture, modified: false })
    act(() => {
      workspace.changeArchitecture(BASELINE_ARCHITECTURE)
      workspace.rename('바뀐 이름')
    })
    fireEvent.click(screen.getByRole('button', { name: '파일로 내보내기' }))
    expect(files[0]).toEqual({ fileName: '바뀐 이름.json', text: serializeArchitecture(BASELINE_ARCHITECTURE, '바뀐 이름') })
  })

  it('"파일 불러오기"를 누르면 파일 고르는 창을 띄우고 메뉴는 닫힌다', () => {
    const { onChoose, onDone, files } = renderRows({ name: API_DB.name, architecture: API_DB.architecture, modified: false })
    fireEvent.click(screen.getByRole('button', { name: '파일 불러오기' }))
    expect(onChoose).toHaveBeenCalledOnce()
    expect(onDone).toHaveBeenCalledOnce()
    expect(files).toEqual([])
  })
})

// 순환이 있는 아키텍처(검사에 걸린다)
const CYCLE: Architecture = {
  ...BASELINE_ARCHITECTURE,
  connections: [...BASELINE_ARCHITECTURE.connections, createConnection('loop', 'worker', 'api')],
}

function renderInput() {
  const notices = createNoticeStore(manualTimer())
  const onOpen = vi.fn<(document: WorkDocument) => void>()
  render(<FileInput onOpen={onOpen} notices={notices} />)
  return { notices, onOpen, input: screen.getByLabelText<HTMLInputElement>('불러올 파일') }
}

function choose(input: HTMLInputElement, files: File[]): void {
  fireEvent.change(input, { target: { files } })
}

function jsonFile(text: string, name: string): File {
  return new File([text], name, { type: 'application/json' })
}

describe('SPEC-004 저장과 예시 — 파일 불러오기', () => {
  it('숨긴 파일 입력은 .json 만 고르게 하고 화면·탭 순서에 없다', () => {
    const { input } = renderInput()
    expect(input).toHaveAttribute('type', 'file')
    expect(input).toHaveAttribute('accept', '.json,application/json')
    expect(input).not.toBeVisible()
  })

  it('AC-33 내보낸 파일을 고르면 같은 아키텍처와 이름의 문서를 연다(고친 것이 아니다)', async () => {
    const { onOpen, notices } = renderInput()
    choose(screen.getByLabelText('불러올 파일'), [jsonFile(serializeArchitecture(API_DB.architecture, '우리 서비스'), '다른 이름.json')])

    await waitFor(() => expect(onOpen).toHaveBeenCalledOnce())
    expect(onOpen).toHaveBeenCalledWith({ name: '우리 서비스', architecture: API_DB.architecture, modified: false })
    expect(notices.get()).toBeNull()
  })

  it('AC-35 name 이 없는 판 1 파일은 파일 이름에서 .json 을 뺀 것을 이름으로 연다', async () => {
    const { onOpen } = renderInput()
    const text = JSON.stringify({ version: 1, elements: API_DB.architecture.elements, connections: API_DB.architecture.connections })
    choose(screen.getByLabelText('불러올 파일'), [jsonFile(text, '주문 서버.json')])

    await waitFor(() => expect(onOpen).toHaveBeenCalledOnce())
    expect(onOpen.mock.calls[0][0]).toMatchObject({ name: '주문 서버', modified: false })
  })

  it.each([
    ['JSON 이 아닌 파일', 'bottleneck 아님', '파일을 열지 못했습니다 — bottleneck 파일이 아닙니다'],
    ['판 번호가 더 큰 파일', JSON.stringify({ version: 12, name: '새 판', elements: [], connections: [] }), '파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다'],
    ['판 번호가 더 작은 파일', JSON.stringify({ version: 0, elements: [], connections: [] }), '파일을 열지 못했습니다 — bottleneck 파일이 아닙니다'],
    ['순환이 있는 파일', serializeArchitecture(CYCLE, '순환'), '파일을 열지 못했습니다 — 아키텍처에 문제가 있습니다(연결이 순환을 이룹니다)'],
  ])('AC-34 %s 은 열지 않고 닫기가 있는 남는 알림으로 표의 문장을 띄운다', async (_case, text, sentence) => {
    const { onOpen, notices } = renderInput()
    choose(screen.getByLabelText('불러올 파일'), [jsonFile(text, 'x.json')])

    await waitFor(() => expect(notices.get()).toEqual({ text: sentence, closable: true }))
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('파일을 읽지 못하면(읽기가 거절) "bottleneck 파일이 아닙니다" 알림', async () => {
    const { onOpen, notices } = renderInput()
    const broken = jsonFile('{}', 'x.json')
    vi.spyOn(broken, 'text').mockRejectedValue(new Error('읽지 못함'))
    choose(screen.getByLabelText('불러올 파일'), [broken])

    await waitFor(() => expect(notices.get()?.text).toBe('파일을 열지 못했습니다 — bottleneck 파일이 아닙니다'))
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('고른 뒤 입력의 값을 비운다(같은 파일을 다시 골라도 change 가 나게)', async () => {
    const { input, onOpen } = renderInput()
    const file = jsonFile(serializeArchitecture(API_DB.architecture, '우리 서비스'), '우리 서비스.json')
    const clear = vi.spyOn(input, 'value', 'set')
    choose(input, [file])
    expect(clear).toHaveBeenCalledWith('')
    await waitFor(() => expect(onOpen).toHaveBeenCalledTimes(1))

    choose(input, [file])
    await waitFor(() => expect(onOpen).toHaveBeenCalledTimes(2))
  })

  it('파일 고르는 창을 그냥 닫으면(고른 파일 없음) 아무 일도 없다', async () => {
    const { input, onOpen, notices } = renderInput()
    choose(input, [])
    await act(async () => undefined)
    expect(onOpen).not.toHaveBeenCalled()
    expect(notices.get()).toBeNull()
  })
})
