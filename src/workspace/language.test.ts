// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EXAMPLES, exampleById, examplesIn } from '../sim/examples'
import { serializeArchitecture } from '../sim/format'
import { manualTimer } from '../test/frames'
import { memoryStorage } from '../test/storage'
import { blankDocument, documentFromExample, documentFromFile, isOpenUntouched, untouchedIn, type WorkDocument } from './document'
import { CURRENT_KEY, loadWorkspace } from './storage'
import { createWorkspaceStore } from './workspaceStore'

const inEnglish = (id: (typeof EXAMPLES)[number]['id']): WorkDocument => documentFromExample(exampleById(id, 'en'))

function storeOf(current: WorkDocument) {
  const [storage, timer] = [memoryStorage(), manualTimer()]
  return { storage, timer, store: createWorkspaceStore({ initial: { current, kept: null }, storage, timer, onSaveFailed: () => undefined }) }
}

describe('SPEC-021 영어로 보기 — 손대지 않은 예시', () => {
  it.each(EXAMPLES.map(({ id }) => id))('AC-11 %s 는 어느 언어의 이름으로 열려 있어도 알아보고 그 언어의 것을 돌려준다', (id) => {
    const korean = documentFromExample(exampleById(id))
    expect(untouchedIn(korean, 'en')).toEqual(inEnglish(id))
    expect(untouchedIn(inEnglish(id), 'ko')).toEqual(korean)
    expect(untouchedIn(korean, 'ko')).toEqual(korean)
  })

  it('빈 캔버스도 같다. 고친 것과 사람이 만든 것은 null 이다', () => {
    expect(untouchedIn(blankDocument(), 'en')).toEqual(blankDocument('en'))
    const korean = documentFromExample(exampleById('apiDb'))
    expect(untouchedIn({ ...korean, modified: true }, 'en')).toBeNull()
    expect(untouchedIn({ ...korean, name: '우리 서비스' }, 'en')).toBeNull()
  })

  it('AC-11 changeLanguage 는 고친 것이 되지 않게 갈아 끼우고 바뀐 이름으로 저장한다. 이미 그 언어면 아무 일도 없다', () => {
    const { store, storage } = storeOf(documentFromExample(exampleById('cachedApi')))
    const before = store.get()
    expect(store.changeLanguage('ko')).toBeNull()
    expect(store.get()).toBe(before)

    expect(store.changeLanguage('en')).toEqual(inEnglish('cachedApi'))
    expect(store.get().workspace).toEqual({ current: inEnglish('cachedApi'), kept: null })
    store.flush()
    expect(storage.items.get(CURRENT_KEY)).toContain('API with a cache')
    expect(loadWorkspace(storage).workspace.current).toEqual(inEnglish('cachedApi'))
  })

  it('AC-11 고친 문서는 이름도 요소의 이름도 그대로다', () => {
    const { store } = storeOf(documentFromExample(exampleById('cachedApi')))
    store.rename('캐시 실험')
    const before = store.get()
    expect(store.changeLanguage('en')).toBeNull()
    expect(store.get()).toBe(before)
  })
})

describe('SPEC-021 영어로 보기 — 저장된 문서와 파일', () => {
  it('AC-10 저장된 것이 없으면 넘긴 언어의 예시를, 이름 없는 파일에는 그 언어의 기본 이름을', () => {
    expect(loadWorkspace(memoryStorage(), 'en').workspace.current).toEqual(inEnglish('asyncQueue'))
    const nameless = JSON.stringify({ ...JSON.parse(serializeArchitecture(exampleById('apiDb').architecture, '지움')), name: undefined })
    const read = documentFromFile(nameless, '.json', 'en')
    expect(read.ok && read.document.name).toBe('Untitled architecture')
  })

  it('AC-12 한국어로 저장한 문서는 영어로 열어도 이름이 그대로이고, 다시 내보낸 글자가 같다', () => {
    for (const { name, architecture } of [...EXAMPLES, ...examplesIn('en')]) {
      const text = serializeArchitecture(architecture, name)
      for (const language of ['ko', 'en'] as const) {
        const read = documentFromFile(text, '파일.json', language)
        if (!read.ok) throw new Error(read.failure.code)
        expect(isOpenUntouched(read.document, documentFromExample({ id: 'apiDb', description: '', name, architecture }))).toBe(true)
        expect(serializeArchitecture(read.document.architecture, read.document.name)).toBe(text)
      }
    }
  })
})
