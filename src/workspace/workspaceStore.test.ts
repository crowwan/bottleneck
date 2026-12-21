// @vitest-environment node
// 작업 공간 저장소: 고치면 문서에 반영하고 0.5초 뒤 저장, 바로 저장, 저장 실패 알림 (SPEC-004 "저절로 저장", "예외와 경계 상황")
import { describe, expect, it } from 'vitest'
import { createEditor, edit, undo, type Editor } from '../edit/editor'
import type { Architecture } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { manualTimer } from '../test/frames'
import { failingStorage, memoryStorage, type MemoryStorage } from '../test/storage'
import { documentFromExample } from './document'
import { SAVE_DELAY_MS } from './deferredSaver'
import { CURRENT_KEY, loadWorkspace, type KeyValueStorage } from './storage'
import { createWorkspaceStore } from './workspaceStore'

const ASYNC_QUEUE = documentFromExample(exampleById('asyncQueue'))

function setup(storage: KeyValueStorage | null = memoryStorage()) {
  const timer = manualTimer()
  let failures = 0
  const store = createWorkspaceStore({
    initial: { current: ASYNC_QUEUE, kept: null },
    storage,
    timer,
    onSaveFailed: () => {
      failures += 1
    },
  })
  return { store, timer, failures: () => failures }
}

// 기준 예시에 요소 하나를 놓은 편집 상태
function placed(editor: Editor = createEditor(ASYNC_QUEUE.architecture)): Editor {
  const result = edit(editor, { type: 'addElement', kind: 'compute', x: 0, y: 900 })
  if (!result.ok) throw new Error('놓지 못했다')
  return result.editor
}

function savedElementCount(storage: MemoryStorage): number | null {
  const loaded = loadWorkspace(storage)
  return storage.items.has(CURRENT_KEY) ? loaded.workspace.current.architecture.elements.length : null
}

describe('SPEC-004 저장과 예시 — 작업 공간 저장소', () => {
  it('AC-1 편집 상태의 아키텍처가 바뀌면 지금 문서가 고친 것이 되고, 0.5초 조용하면 저장소에 쓴다', () => {
    const storage = memoryStorage()
    const { store, timer } = setup(storage)
    const next = placed().present

    store.changeArchitecture(next)
    expect(store.get().workspace.current).toEqual({ ...ASYNC_QUEUE, architecture: next, modified: true })
    timer.advance(SAVE_DELAY_MS - 1)
    expect(savedElementCount(storage)).toBeNull()

    timer.advance(1)
    expect(savedElementCount(storage)).toBe(9)
    expect(loadWorkspace(storage).workspace.current.modified).toBe(true)
  })

  it('같은 아키텍처가 오면 아무것도 바뀌지 않는다(구독자에 알리지 않고 저장하지 않는다)', () => {
    const storage = memoryStorage()
    const { store, timer } = setup(storage)
    let notified = 0
    store.subscribe(() => {
      notified += 1
    })
    const before = store.get()

    store.changeArchitecture(ASYNC_QUEUE.architecture)
    timer.advance(SAVE_DELAY_MS)
    expect(store.get()).toBe(before)
    expect(notified).toBe(0)
    expect(storage.writes).toBe(0)
  })

  it('되돌리기로 처음 값에 돌아가도 고친 것이 켜진 채다(되돌린 값은 문서의 직전 값과 다른 객체)', () => {
    const { store } = setup()
    const changed = placed()
    store.changeArchitecture(changed.present)
    const back: Architecture = undo(changed).present

    store.changeArchitecture(back)
    expect(back).toBe(ASYNC_QUEUE.architecture)
    expect(store.get().workspace.current.architecture).toBe(back)
    expect(store.get().workspace.current.modified).toBe(true)
  })

  it('AC-3 0.5초 전에 바로 저장(flush)을 부르면 기다리던 것을 바로 쓴다', () => {
    const storage = memoryStorage()
    const { store, timer } = setup(storage)
    store.changeArchitecture(placed().present)

    store.flush()
    expect(savedElementCount(storage)).toBe(9)
    expect(timer.pending).toBe(0)
  })

  it('AC-39 지금 작업 공간을 바로 저장해(saveNow) 읽지 못한 값을 덮어쓴다', () => {
    const storage = memoryStorage({ [CURRENT_KEY]: '{깨짐' })
    const { store } = setup(storage)

    store.saveNow()
    expect(loadWorkspace(storage)).toEqual({ workspace: { current: ASYNC_QUEUE, kept: null }, unreadable: false })
  })

  it('AC-38 저장이 실패하면 저장 상태가 "못 하고 있음"이 되고 실패를 한 번 알린다. 고치기는 계속 된다', () => {
    const { store, timer, failures } = setup(failingStorage())
    expect(store.get().saveState).toBe('saved')
    const first = placed()

    store.changeArchitecture(first.present)
    timer.advance(SAVE_DELAY_MS)
    expect(store.get().saveState).toBe('failing')
    expect(failures()).toBe(1)

    const second = placed(first)
    store.changeArchitecture(second.present)
    timer.advance(SAVE_DELAY_MS)
    expect(store.get().workspace.current.architecture).toBe(second.present)
    expect(failures()).toBe(1)
  })

  it('AC-38 실패하다가 저장이 되면 "저장됨"으로 돌아오고, 다시 실패하면 다시 알린다', () => {
    const storage = failingStorage()
    const { store, timer, failures } = setup(storage)
    const first = placed()
    store.changeArchitecture(first.present)
    timer.advance(SAVE_DELAY_MS)

    storage.failing = false
    const second = placed(first)
    store.changeArchitecture(second.present)
    timer.advance(SAVE_DELAY_MS)
    expect(store.get().saveState).toBe('saved')

    storage.failing = true
    store.changeArchitecture(placed(second).present)
    timer.advance(SAVE_DELAY_MS)
    expect(store.get().saveState).toBe('failing')
    expect(failures()).toBe(2)
  })

  it('AC-38 저장소가 아예 없으면(null) 첫 저장에서 실패를 알린다', () => {
    const { store, timer, failures } = setup(null)
    store.changeArchitecture(placed().present)
    timer.advance(SAVE_DELAY_MS)
    expect(store.get().saveState).toBe('failing')
    expect(failures()).toBe(1)
  })
})
