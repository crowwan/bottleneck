// @vitest-environment node
// 본 버전의 읽기·쓰기와 알릴 것인가의 판단 (SPEC-007 "새 버전 알림", "예외와 경계 상황")
import { describe, expect, it } from 'vitest'
import { failingStorage, memoryStorage } from '../test/storage'
import type { KeyValueStorage } from '../workspace/storage'
import { readSeenVersion, SEEN_VERSION_KEY, seenOnOpen, writeSeenVersion } from './seen'

// 읽기도 쓰기도 던지는 저장소(사생활 보호 창)
const THROWING: KeyValueStorage = {
  getItem: () => {
    throw new Error('SecurityError')
  },
  setItem: () => {
    throw new Error('SecurityError')
  },
  removeItem: () => {
    throw new Error('SecurityError')
  },
}

describe('SPEC-007 새로운 기능 보기 — 알릴 것인가의 판단', () => {
  it('AC-14 본 버전이 지금 버전보다 옛것이면 알리고, 사람이 닫을 때까지 본 버전을 고치지 않는다', () => {
    expect(seenOnOpen({ seen: '0.1', current: '0.2', hasSavedDocument: true })).toEqual({ notify: true, write: null })
    expect(seenOnOpen({ seen: '0.1', current: '0.2', hasSavedDocument: false })).toEqual({ notify: true, write: null })
  })

  it('AC-14 옛것인지는 숫자로 견준다(0.9 를 본 사람에게 0.10 을 알린다)', () => {
    expect(seenOnOpen({ seen: '0.9', current: '0.10', hasSavedDocument: true })).toEqual({ notify: true, write: null })
  })

  it('본 버전이 지금 버전과 같으면 알리지 않고 적을 것도 없다', () => {
    expect(seenOnOpen({ seen: '0.2', current: '0.2', hasSavedDocument: true })).toEqual({ notify: false, write: null })
  })

  it('AC-18 처음 온 사람(본 버전도 저장된 문서도 없다)에게는 알리지 않고 지금 버전을 적는다', () => {
    expect(seenOnOpen({ seen: null, current: '0.2', hasSavedDocument: false })).toEqual({ notify: false, write: '0.2' })
  })

  it('AC-19 v0.1 을 쓰던 사람(본 버전은 없고 저장된 문서는 있다)은 "0.1" 을 본 것으로 적고 알린다', () => {
    expect(seenOnOpen({ seen: null, current: '0.2', hasSavedDocument: true })).toEqual({ notify: true, write: '0.1' })
  })

  it('AC-19 지금 버전이 아직 0.1 이면 v0.1 을 쓰던 사람에게도 알리지 않는다', () => {
    expect(seenOnOpen({ seen: null, current: '0.1', hasSavedDocument: true })).toEqual({ notify: false, write: '0.1' })
  })

  it('AC-22 본 버전이 지금 버전보다 새것이면 알리지 않고 본 버전을 고치지 않는다', () => {
    expect(seenOnOpen({ seen: '0.3', current: '0.2', hasSavedDocument: true })).toEqual({ notify: false, write: null })
    expect(seenOnOpen({ seen: '0.10', current: '0.9', hasSavedDocument: true })).toEqual({ notify: false, write: null })
  })

  it('AC-22 본 버전이 알 수 없는 값이면 저장된 문서가 있어도 알리지 않고 지금 버전으로 고쳐 적는다', () => {
    for (const seen of ['', 'v0.1', '0.1.0', 'null']) {
      for (const hasSavedDocument of [true, false]) {
        expect(seenOnOpen({ seen, current: '0.2', hasSavedDocument }), seen).toEqual({ notify: false, write: '0.2' })
      }
    }
  })
})

describe('SPEC-007 새로운 기능 보기 — 본 버전의 읽기와 쓰기', () => {
  it('키 bottleneck.seenVersion 에 버전 글자 그대로 쓰고 다시 읽는다', () => {
    const storage = memoryStorage()
    expect(readSeenVersion(storage)).toBeNull()
    expect(writeSeenVersion(storage, '0.2')).toEqual({ ok: true })
    expect([...storage.items]).toEqual([['bottleneck.seenVersion', '0.2']])
    expect(readSeenVersion(storage)).toBe('0.2')
    expect(SEEN_VERSION_KEY).toBe('bottleneck.seenVersion')
  })

  it('AC-21 저장소가 없거나 읽기가 던지면 없는 것으로 읽는다', () => {
    expect(readSeenVersion(null)).toBeNull()
    expect(readSeenVersion(THROWING)).toBeNull()
  })

  it('AC-21 저장소가 없거나 쓰기가 던지면 던지지 않고 쓰지 못했다고 돌려준다', () => {
    expect(writeSeenVersion(null, '0.2')).toEqual({ ok: false })
    expect(writeSeenVersion(failingStorage(), '0.2')).toEqual({ ok: false })
  })
})
