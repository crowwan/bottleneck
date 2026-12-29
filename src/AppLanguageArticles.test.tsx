// SPEC-021 알아보기와 "새로운 기능"의 영어 글(#391): 창 둘, 카드의 묶음 "알아보기", 새 버전 알림. 실제 배치와 링크는 e2e/language-articles.spec.ts
// 다른 영역의 글자가 어느 언어이든 되게, 이 이슈의 글자와 두 언어가 같은 이름(ALB)으로만 찾는다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { shortcutGroups } from './controls/shortcuts'
import { setLanguage, type Language } from './language/language'
import { ENTRIES } from './learn/entries'
import { LEARN_FOLD_KEY } from './panel/useGroupFolds'
import { RELEASE_NOTES } from './release/notes'
import { SEEN_VERSION_KEY } from './release/seen'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage, type MemoryStorage } from './test/storage'

const HANGUL = /[가-힣]/
const TO_ENGLISH = 'Switch to English'
const TO_KOREAN = '한국어로 바꾸기'

function renderApp(language: Language, { items = {}, wide = true }: { items?: Record<string, string>; wide?: boolean } = {}): MemoryStorage {
  setLanguage(language)
  const frames = manualFrames()
  const storage = memoryStorage(items)
  render(
    <App
      version={`${RELEASE_NOTES[0].version}.0`}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={storage}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return storage
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const pickAlb = () => fireEvent.click(screen.getByRole('group', { name: /^ALB,/ }))

// 보이는 글자와 읽히는 이름 · 뜨는 이름 가운데 한글이 든 것
function koreanIn(root: HTMLElement): string[] {
  const named = [root, ...root.querySelectorAll('*')].flatMap((element) => [element.getAttribute('aria-label'), element.getAttribute('title'), element.getAttribute('label')])
  return [root.textContent, ...named].filter((text) => text !== null).filter((text) => HANGUL.test(text))
}

describe('SPEC-021 영어로 보기 — 알아보기 창', () => {
  it('AC-20 묶음 · 항목 목록 · 30개의 글 · 칸의 머리 · 창의 단추에 한글이 없다', () => {
    renderApp('en')
    press('Learn')
    const dialog = screen.getByRole('dialog', { name: 'Learn' })
    const list = within(dialog).getByRole('navigation', { name: 'Articles' })
    expect(within(list).getAllByRole('list').map((group) => within(group).getAllByRole('button').length)).toEqual([9, 2, 12, 7])
    for (const group of ['Elements', 'Connections', 'Kubernetes', 'Networking']) expect(within(list).getByRole('list', { name: group })).toBeInTheDocument()

    for (const { name, role, doc } of ENTRIES) {
      fireEvent.click(within(list).getByRole('button', { name }))
      const text = within(within(dialog).getByRole('group', { name: 'Content' }))
      expect(text.getByRole('heading', { level: 3 })).toHaveTextContent(name)
      expect(text.getAllByRole('heading', { level: 4 }).map((head) => head.textContent)).toEqual(['What it does', 'When to use it', 'Watch out for', 'In this app', 'Related', 'Docs'])
      expect(dialog).toHaveTextContent(role.replaceAll('`', '')) // 백틱 짝은 코드로 그린다
      expect(text.getByRole('link', { name: `${doc.label}, new tab` })).toHaveAttribute('href', doc.url)
      expect(koreanIn(dialog), name).toEqual([])
    }
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('AC-20 좁은 화면의 고르는 칸에도 한글이 없다', () => {
    renderApp('en', { wide: false })
    press('Learn')
    const dialog = screen.getByRole('dialog', { name: 'Learn' })
    expect(within(within(dialog).getByRole('combobox', { name: 'Articles' })).getAllByRole('option')).toHaveLength(30)
    expect(koreanIn(dialog)).toEqual([])
  })
})

describe('SPEC-021 영어로 보기 — 단축키 목록의 "알아보기"', () => {
  it('AC-20 키 I 의 줄이 목록을 만들 때의 언어를 따른다', () => {
    const labelOfI = () => shortcutGroups({ mac: true, wide: false }).flatMap(({ rows }) => rows).find(({ keys }) => keys[0][0] === 'I')?.label
    expect(labelOfI()).toBe('알아보기')
    setLanguage('en')
    expect(labelOfI()).toBe('Learn')
  })
})

describe('SPEC-021 영어로 보기 — 카드의 묶음 "알아보기"', () => {
  it('AC-4 AC-20 펼친 채 언어를 바꾸면 펼친 채로 글자가 바뀌고, 한국어로 되돌려도 펼쳐져 있다', () => {
    const storage = renderApp('ko')
    pickAlb()
    fireEvent.click(screen.getByRole('button', { name: '알아보기', expanded: false }))
    expect(storage.items.get(LEARN_FOLD_KEY)).toBe('open')

    press(TO_ENGLISH)

    expect(screen.getByRole('button', { name: 'Learn', expanded: true })).toBeInTheDocument()
    const group = screen.getByRole('group', { name: 'Learn' })
    expect(within(group).getAllByRole('term').map((term) => term.textContent)).toEqual(['What it does', 'When to use it'])
    expect(within(group).getByText(/^Provides a single address for clients/)).toBeInTheDocument()
    expect(within(group).getByRole('button', { name: 'More about Load balancer · ALB' })).toHaveTextContent(/^More$/)
    expect(koreanIn(group)).toEqual([])
    expect(storage.items.get(LEARN_FOLD_KEY)).toBe('open')

    press(TO_KOREAN)
    expect(screen.getByRole('button', { name: '알아보기', expanded: true })).toBeInTheDocument()
  })

  it('AC-4 한국어로 펼쳐 둔 것이 영어로 새로 열어도 펼쳐져 있고, 접은 것은 두 언어에서 접혀 있다', () => {
    const storage = renderApp('en', { items: { [LEARN_FOLD_KEY]: 'open' } })
    pickAlb()
    fireEvent.click(screen.getByRole('button', { name: 'Learn', expanded: true }))
    expect(screen.getByRole('button', { name: 'Learn', expanded: false })).toHaveAccessibleDescription('Distributes requests across the servers behind it')
    expect(storage.items.get(LEARN_FOLD_KEY)).toBe('folded')
    press(TO_KOREAN)
    expect(screen.getByRole('button', { name: '알아보기', expanded: false })).toBeInTheDocument()
  })
})

describe('SPEC-021 영어로 보기 — 새로운 기능', () => {
  const CURRENT = `v${RELEASE_NOTES[0].version}`
  const OLD = { [SEEN_VERSION_KEY]: '0.0' }

  it('AC-21 알림의 "View"로 연 창에 v0.1 부터의 글이 영어로 있고 한글이 없다', () => {
    renderApp('en', { items: OLD })
    expect(screen.getByText(`${CURRENT} has new features`)).toBeInTheDocument()

    press('View')

    const dialog = screen.getByRole('dialog', { name: "What's new" })
    const titles = within(dialog).getAllByRole('heading', { level: 3 }).map((title) => title.textContent)
    expect(titles).toEqual(RELEASE_NOTES.map(({ version, name }) => `v${version} · ${name}`))
    expect(titles.at(-1)).toBe('v0.1 · First version')
    expect(within(dialog).getAllByText('New')).toHaveLength(RELEASE_NOTES.length)
    expect(koreanIn(dialog)).toEqual([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.getByRole('button', { name: `What's new, ${CURRENT}` })).toHaveFocus()
  })

  it('AC-5 AC-21 알림이 떠 있는 동안 언어를 바꾸면 알림과 단추가 바뀌고, 바뀐 단추로도 창이 열리며 본 것으로 적힌다', () => {
    const storage = renderApp('ko', { items: OLD })
    press(TO_ENGLISH)
    expect(screen.getByText(`${CURRENT} has new features`)).toBeInTheDocument()
    expect(screen.queryByText(`${CURRENT} 에 새 기능이 있습니다`)).not.toBeInTheDocument()
    expect(storage.items.get(SEEN_VERSION_KEY)).toBe('0.0')

    press('View')

    expect(screen.getByRole('dialog', { name: "What's new" })).toBeInTheDocument()
    expect(storage.items.get(SEEN_VERSION_KEY)).toBe(RELEASE_NOTES[0].version)
  })

  it('AC-5 창을 보아 사라진 알림은 언어를 바꿔도 다시 뜨지 않는다', () => {
    renderApp('ko', { items: OLD })
    press('보기')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '닫기' }))
    press(TO_ENGLISH)
    expect(screen.queryByRole('button', { name: 'View' })).not.toBeInTheDocument()
    expect(screen.queryByText(/has new features$/)).not.toBeInTheDocument()
  })
})
