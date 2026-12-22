// @vitest-environment node
// 작업 공간의 전이 (SPEC-004 "다른 것 열기", AC-22~27)
import { describe, expect, it } from 'vitest'
import type { Architecture } from '../sim/architecture'
import { DEFAULT_CLUSTER } from '../sim/products'
import { BLANK_ARCHITECTURE, exampleById } from '../sim/examples'
import { blankDocument, documentFromExample, type WorkDocument } from './document'
import { changeCurrent, openDocument, restoreKept, type Workspace } from './workspace'

const API_DB = documentFromExample(exampleById('apiDb'))
const CACHED_API = documentFromExample(exampleById('cachedApi'))
const ASYNC_QUEUE = documentFromExample(exampleById('asyncQueue'))

// 요소 하나를 뺀 아키텍처(고친 결과 하나)
function withoutFirstElement(architecture: Architecture): Architecture {
  const [first, ...rest] = architecture.elements
  return {
    duration: 300,
    cluster: DEFAULT_CLUSTER,
    elements: rest,
    connections: architecture.connections.filter(({ from, to }) => from !== first.id && to !== first.id),
  }
}

// 지금 문서를 한 번 고친 작업 공간
function edited(workspace: Workspace): Workspace {
  return changeCurrent(workspace, { architecture: withoutFirstElement(workspace.current.architecture) })
}

function start(current: WorkDocument, kept: WorkDocument | null = null): Workspace {
  return { current, kept }
}

describe('SPEC-004 저장과 예시 — 고친 것', () => {
  it('아키텍처를 바꾸면 지금 문서가 고친 것이 된다', () => {
    const next = edited(start(ASYNC_QUEUE))
    expect(next.current.modified).toBe(true)
    expect(next.current.architecture.elements).toHaveLength(ASYNC_QUEUE.architecture.elements.length - 1)
    expect(next.current.name).toBe(ASYNC_QUEUE.name)
  })

  it('이름을 바꾸면 지금 문서가 고친 것이 된다', () => {
    const next = changeCurrent(start(ASYNC_QUEUE), { name: '내 것' })
    expect(next.current).toEqual({ ...ASYNC_QUEUE, name: '내 것', modified: true })
  })

  it('되돌리기로 처음 아키텍처에 돌아와도 고친 것이 꺼지지 않는다', () => {
    const changed = edited(start(ASYNC_QUEUE))
    const undone = changeCurrent(changed, { architecture: ASYNC_QUEUE.architecture })
    expect(undone.current.architecture).toBe(ASYNC_QUEUE.architecture)
    expect(undone.current.modified).toBe(true)
  })

  it('같은 값으로 바꾸면 아무것도 바뀌지 않는다(고친 것이 켜지지 않는다)', () => {
    const workspace = start(ASYNC_QUEUE)
    expect(changeCurrent(workspace, { architecture: ASYNC_QUEUE.architecture, name: ASYNC_QUEUE.name })).toBe(workspace)
  })

  it('AC-21 빈 캔버스에 요소를 하나 놓으면 고친 것이다', () => {
    const blank = blankDocument()
    const next = changeCurrent(start(blank), { architecture: { ...BLANK_ARCHITECTURE, elements: ASYNC_QUEUE.architecture.elements.slice(0, 1) } })
    expect(next.current.modified).toBe(true)
  })
})

describe('SPEC-004 저장과 예시 — 다른 것 열기', () => {
  it('AC-22 고친 문서에서 예시를 열면 고치던 문서가 방금 것 칸에 들어가고 그렇다고 알려 준다', () => {
    const before = edited(start(ASYNC_QUEUE))
    const { workspace, kept } = openDocument(before, API_DB)
    expect(kept).toBe(true)
    expect(workspace.current).toEqual(API_DB)
    expect(workspace.kept).toBe(before.current)
  })

  it('AC-22 앞에 있던 방금 것은 버려진다(방금 것은 하나뿐)', () => {
    const before = edited(start(ASYNC_QUEUE, { ...CACHED_API, modified: true }))
    const { workspace } = openDocument(before, API_DB)
    expect(workspace.kept).toBe(before.current)
  })

  it('AC-24 손대지 않은 문서에서 다른 것을 열면 방금 것 칸이 그대로다', () => {
    const keptBefore = { ...CACHED_API, modified: true }
    const { workspace, kept } = openDocument(start(ASYNC_QUEUE, keptBefore), API_DB)
    expect(kept).toBe(false)
    expect(workspace.kept).toBe(keptBefore)
    expect(workspace.current).toEqual(API_DB)
  })

  it('손대지 않은 빈 캔버스에서 다른 것을 열면 방금 것이 되지 않는다', () => {
    const { workspace, kept } = openDocument(start(blankDocument()), API_DB)
    expect(kept).toBe(false)
    expect(workspace.kept).toBeNull()
  })

  it('새로 연 문서는 고친 것이 아니다', () => {
    const { workspace } = openDocument(edited(start(ASYNC_QUEUE)), { ...API_DB, modified: true })
    expect(workspace.current.modified).toBe(false)
  })
})

describe('SPEC-004 저장과 예시 — 방금 것 되살리기', () => {
  it('AC-23 방금 것을 되살리면 고치던 문서(고친 아키텍처 그대로)가 돌아온다', () => {
    const editedDoc = edited(start(ASYNC_QUEUE))
    const opened = openDocument(editedDoc, API_DB).workspace
    const restored = restoreKept(opened)
    expect(restored?.workspace.current).toEqual(editedDoc.current)
  })

  it('AC-23 손대지 않은 문서에서 되살리면 방금 것 칸이 빈다', () => {
    const keptDoc = { ...CACHED_API, modified: true }
    const restored = restoreKept(start(API_DB, keptDoc))
    expect(restored).toEqual({ workspace: { current: keptDoc, kept: null }, kept: false })
  })

  it('AC-27 고친 문서에서 방금 것을 되살리면 둘이 자리를 바꾼다', () => {
    const keptDoc = { ...CACHED_API, modified: true }
    const before = edited(start(API_DB, keptDoc))
    const restored = restoreKept(before)
    expect(restored).toEqual({ workspace: { current: keptDoc, kept: before.current }, kept: true })
  })

  it('AC-26 되살린 문서는 고친 것이라 건드리지 않고 다른 예시를 열어도 방금 것 칸에 다시 들어간다', () => {
    const keptDoc = { ...CACHED_API, modified: true }
    const restored = restoreKept(start(API_DB, keptDoc))
    if (restored === null) throw new Error('되살릴 것이 있어야 한다')
    expect(restored.workspace.current.modified).toBe(true)

    const { workspace, kept } = openDocument(restored.workspace, ASYNC_QUEUE)
    expect(kept).toBe(true)
    expect(workspace.kept).toBe(restored.workspace.current)
  })

  it('되살린 문서는 저장된 값이 고친 것이 아니어도 고친 것이 된다', () => {
    const restored = restoreKept(start(API_DB, CACHED_API))
    expect(restored?.workspace.current).toEqual({ ...CACHED_API, modified: true })
  })

  it('방금 것이 없으면 되살리기는 아무 일도 하지 않는다(null)', () => {
    expect(restoreKept(start(API_DB))).toBeNull()
  })
})
