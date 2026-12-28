// 브라우저 저장소 읽고 쓰기 (SPEC-004 "저절로 저장", "예외와 경계 상황")
// 쓰는 법: 처음 열 때 loadWorkspace(저장소), 저장은 saveWorkspace(저장소, 작업 공간) — 보통 deferredSaver 를 거친다.
// 저장소는 넣어 받는다(브라우저에서는 localStorage, 없으면 null). 읽기·쓰기 모두 던지지 않고 값으로 돌려준다
// 키 둘(지금 문서, 방금 것), 값은 { modified, tidyDeclined?, file }: file 은 저장 형식(판 4, SPEC-008) 글자 그대로. 판 1(v0.1)·판 2(SPEC-005)·판 3(SPEC-006)으로 저장된 것도 알림 없이 읽힌다.
// 계산 상태·고른 것·화면 자리·되돌리기 기록은 문서에 없으므로 저장되지 않는다(AC-6)
import { BLANK_NAMES, exampleById } from '../sim/examples'
import { serializeArchitecture } from '../sim/format'
import { DEFAULT_NAME_LANGUAGE, type NameLanguage } from '../sim/names'
import { documentFromExample, readSavedText, type WorkDocument } from './document'
import type { Workspace } from './workspace'

export type KeyValueStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export const CURRENT_KEY = 'bottleneck.current'
export const KEPT_KEY = 'bottleneck.kept'

export type SaveResult = { readonly ok: true } | { readonly ok: false }

export type LoadResult = {
  readonly workspace: Workspace
  // 저장된 지금 문서가 있었지만 읽지 못해 기준 예시를 열었는가(알림 "저장된 것을 읽지 못해 예시를 열었습니다")
  readonly unreadable: boolean
}

// 지금 문서와 방금 것을 쓴다. 방금 것이 없으면 그 키를 지운다. 하나라도 던지면 실패
export function saveWorkspace(storage: KeyValueStorage | null, workspace: Workspace): SaveResult {
  return writeSafely(storage, (to) => {
    to.setItem(CURRENT_KEY, storedText(workspace.current))
    if (workspace.kept === null) to.removeItem(KEPT_KEY)
    else to.setItem(KEPT_KEY, storedText(workspace.kept))
  })
}

// 저장된 작업 공간을 읽는다. 저장된 것이 없거나 읽지 못하면 기준 예시 "큐로 나눈 비동기 작업"을 연다.
// 저장소가 없거나 읽기가 던지면 처음 방문처럼(저장이 안 되는 것은 쓸 때 알린다). 방금 것을 읽지 못하면 없는 것으로 본다.
// language: 여는 예시와, 이름 없이 저장된 문서에 붙일 이름의 언어. 저장된 이름은 그대로 읽는다
export function loadWorkspace(storage: KeyValueStorage | null, language: NameLanguage = DEFAULT_NAME_LANGUAGE): LoadResult {
  const current = readStored(storage, CURRENT_KEY, language)
  const kept = readStored(storage, KEPT_KEY, language)
  const keptDocument = kept.status === 'found' ? kept.document : null
  if (current.status === 'found') return { workspace: { current: current.document, kept: keptDocument }, unreadable: false }
  return {
    workspace: { current: documentFromExample(exampleById('asyncQueue', language)), kept: keptDocument },
    unreadable: current.status === 'unreadable',
  }
}

// 저장된 지금 문서가 있는가(읽을 수 있는지는 묻지 않는다). 앱을 써 본 브라우저인지 가린다(SPEC-007 "새 버전 알림").
// 저장소가 없거나 읽기가 던지면 없는 것
export function hasSavedDocument(storage: KeyValueStorage | null): boolean {
  return getItemSafely(storage, CURRENT_KEY) !== null
}

type StoredRead =
  | { readonly status: 'found'; readonly document: WorkDocument }
  | { readonly status: 'empty' }
  | { readonly status: 'unreadable' }

function storedText(document: WorkDocument): string {
  return JSON.stringify({ modified: document.modified, tidyDeclined: document.tidyDeclined, file: serializeArchitecture(document.architecture, document.name) })
}

function readStored(storage: KeyValueStorage | null, key: string, language: NameLanguage): StoredRead {
  const text = getItemSafely(storage, key)
  if (text === null) return { status: 'empty' }
  const value = parseJson(text)
  if (!isRecord(value) || typeof value.modified !== 'boolean' || typeof value.file !== 'string') {
    return { status: 'unreadable' }
  }
  const read = readSavedText(value.file)
  if (!read.ok) return { status: 'unreadable' }
  return {
    status: 'found',
    document: {
      name: read.name ?? BLANK_NAMES[language],
      architecture: read.architecture,
      modified: value.modified,
      ...(value.tidyDeclined === true && { tidyDeclined: true }),
    },
  }
}

// 던지지 않는 읽기: 저장소가 없거나 읽기가 던지면 없는 것(null). 본 버전(src/release/seen.ts)도 쓴다
export function getItemSafely(storage: KeyValueStorage | null, key: string): string | null {
  if (storage === null) return null
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

// 던지지 않는 쓰기: 저장소가 없거나 쓰다가 하나라도 던지면 실패. 본 버전(src/release/seen.ts)도 쓴다
export function writeSafely(storage: KeyValueStorage | null, write: (storage: KeyValueStorage) => void): SaveResult {
  if (storage === null) return { ok: false }
  try {
    write(storage)
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
