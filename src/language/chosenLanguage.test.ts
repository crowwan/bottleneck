import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { failingStorage, memoryStorage } from '../test/storage'
import { chooseLanguage, LANGUAGE_KEY, openLanguage } from './chosenLanguage'
import { getLanguage } from './language'

const visit = (path: string): void => history.replaceState(null, '', path)
const address = (): string => location.pathname + location.search + location.hash

beforeEach(() => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ko-KR', 'en'])
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  visit('/')
})

describe('SPEC-021 영어로 보기 — 고른 언어를 적기', () => {
  it('AC-2 ?lang=en 으로 열면 영어이고, 고른 것으로 적고 주소에서 lang 만 지운다', () => {
    const storage = memoryStorage()
    visit('/?a=1&lang=en#b')
    openLanguage(storage)
    expect([getLanguage(), storage.items.get(LANGUAGE_KEY), address()]).toEqual(['en', 'en', '/?a=1#b'])
  })

  it('AC-2 다른 값은 없는 것으로 친다: 적지 않고 브라우저의 언어로 연다', () => {
    const storage = memoryStorage()
    visit('/?lang=fr')
    openLanguage(storage)
    expect([getLanguage(), storage.items.has(LANGUAGE_KEY)]).toEqual(['ko', false])
  })

  it('AC-1 고른 적이 없으면 브라우저의 언어로 열고 적지 않는다', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE', 'ko'])
    const storage = memoryStorage()
    openLanguage(storage)
    expect([getLanguage(), storage.items.has(LANGUAGE_KEY)]).toEqual(['en', false])
  })

  it('AC-3 바꾼 언어를 적어 다시 열어도 그 언어다', () => {
    const storage = memoryStorage()
    openLanguage(storage)
    chooseLanguage('en', storage)
    openLanguage(storage)
    expect([getLanguage(), address()]).toEqual(['en', '/'])
  })

  it.each([
    ['저장소가 없음', () => null],
    ['쓰기가 던짐', () => failingStorage()],
  ])('AC-7 저장소를 쓸 수 없으면 주소의 lang 에 적고, 열 때 지우지 않는다: %s', (_, make) => {
    const storage = make()
    openLanguage(storage)
    chooseLanguage('en', storage)
    expect([getLanguage(), address()]).toEqual(['en', '/?lang=en'])
    openLanguage(storage)
    expect([getLanguage(), address()]).toEqual(['en', '/?lang=en'])
    chooseLanguage('ko', storage)
    expect([getLanguage(), address()]).toEqual(['ko', '/?lang=ko'])
  })

  it('배포 빌드(VITE_ENGLISH 없음)는 ?lang 과 적어 둔 언어를 받지 않고 늘 한국어이며, 주소와 저장소를 건드리지 않는다', () => {
    vi.stubEnv('DEV', false)
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
    const storage = memoryStorage({ [LANGUAGE_KEY]: 'en' })
    visit('/?lang=en')
    openLanguage(storage)
    expect([getLanguage(), address(), storage.writes]).toEqual(['ko', '/?lang=en', 0])

    vi.stubEnv('VITE_ENGLISH', '1')
    openLanguage(storage)
    expect([getLanguage(), address()]).toEqual(['en', '/'])
  })
})
