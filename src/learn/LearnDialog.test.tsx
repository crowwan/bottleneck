// SPEC-011 알아보기 창. 스크롤 칸의 실제 크기, 닫힌 뒤의 포커스, 창의 크기는 e2e/learn.spec.ts(jsdom 에는 배치가 없다)
import { useState } from 'react'
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { learnWords } from '../language/words/learn'
import { ENTRIES, ENTRY_BY_ID, ENTRY_SECTIONS, type EntryId } from './entries'
import { LearnDialog, type LearnDialogHandle } from './LearnDialog'
import { useLearn } from './useLearn'

function Sample({ start = 'user', wide = true }: { start?: EntryId; wide?: boolean }) {
  const [entryId, setEntryId] = useState<EntryId>(start)
  return <LearnDialog entryId={entryId} onSelect={setEntryId} wide={wide} onClose={() => undefined} />
}

function dialog() {
  return within(screen.getByRole('dialog', { name: '알아보기' }))
}

function list() {
  return within(dialog().getByRole('navigation', { name: '항목' }))
}

function textBox(): HTMLElement {
  return dialog().getByRole('group', { name: '내용' })
}

function title(): HTMLElement {
  return within(textBox()).getByRole('heading', { level: 3 })
}

// 칸의 머리(역할 · 언제 쓰나 …)가 있는 칸
function fieldOf(name: string): HTMLElement {
  const section = within(textBox()).getByRole('heading', { level: 4, name }).closest('section')
  if (section === null) throw new Error(`${name} 칸이 없다`)
  return section
}

describe('SPEC-011 알아보기 창', () => {
  it('AC-17 목록에 네 묶음과 항목 30개가 차례로 있다', () => {
    render(<Sample />)

    const shown = ENTRY_SECTIONS.map(({ group }) => within(list().getByRole('list', { name: learnWords().groups[group] })).getAllByRole('button').map((button) => button.textContent))
    expect(list().getAllByRole('list')).toHaveLength(4)
    expect(shown.map((names) => names.length)).toEqual([9, 2, 12, 7])
    expect(list().getAllByRole('button').map((button) => button.textContent)).toEqual(ENTRIES.map(({ name }) => name))
    expect(shown.flat()).toEqual(ENTRIES.map(({ name }) => name))
  })

  it('AC-17 항목을 누르면 글이 바뀌고 그 항목에만 aria-current 가 있으며, 포커스는 목록에 남고 스크롤은 맨 위로 간다', () => {
    render(<Sample />)
    const target = list().getByRole('button', { name: 'HPA' })
    textBox().scrollTop = 120
    target.focus()
    fireEvent.click(target)

    expect(title()).toHaveTextContent('HPA')
    expect(list().getAllByRole('button').filter((button) => button.hasAttribute('aria-current'))).toEqual([target])
    expect(target).toHaveAttribute('aria-current', 'true')
    expect(target).toHaveFocus()
    expect(textBox().scrollTop).toBe(0)
  })

  it('AC-18 글에 이름 · 곁이름 · 한 줄 · 네 칸 · 이어진 항목 · 공식 문서가 있다', () => {
    for (const entry of ENTRIES) {
      const { unmount } = render(<Sample start={entry.id} />)
      expect(title()).toHaveTextContent(entry.name)
      expect(within(textBox()).getAllByText(entry.sub).length).toBeGreaterThan(0)
      expect(within(textBox()).getAllByText(entry.one).length).toBeGreaterThan(0)
      expect(within(textBox()).getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual([
        '역할',
        '언제 쓰나',
        '주의할 점',
        '이 앱에서는',
        '이어진 항목',
        '공식 문서',
      ])
      for (const [name, text] of [['역할', entry.role], ['언제 쓰나', entry.when], ['주의할 점', entry.care], ['이 앱에서는', entry.here]]) {
        expect(fieldOf(name).textContent).toBe(`${name}${text.replaceAll('`', '')}`)
      }
      expect(within(fieldOf('이어진 항목')).getAllByRole('button').map((button) => button.textContent)).toEqual(entry.related.map((id) => ENTRY_BY_ID[id].name))
      unmount()
    }
  })

  it('백틱으로 적은 곳은 코드로 그린다', () => {
    render(<Sample start="pending" />)
    expect(within(fieldOf('주의할 점')).getByRole('code')).toHaveTextContent(/^kubectl describe pod$/)
  })

  it('AC-19 이어진 항목을 누르면 그 항목으로 바뀌고 스크롤은 맨 위, 포커스는 글의 이름으로 간다. 이어서 돌아와도 같다', () => {
    render(<Sample start="deployment" />)
    for (const name of ['Pod', 'Deployment']) {
      textBox().scrollTop = 120
      fireEvent.click(within(fieldOf('이어진 항목')).getByRole('button', { name }))

      expect(title()).toHaveTextContent(name)
      expect(title()).toHaveFocus()
      expect(textBox().scrollTop).toBe(0)
      expect(list().getByRole('button', { name })).toHaveAttribute('aria-current', 'true')
    }
  })

  it('AC-20 공식 문서는 새 탭으로 열리고 이름에 "새 탭"이 있다', () => {
    render(<Sample start="deployment" />)
    const link = dialog().getByRole('link', { name: 'Kubernetes — Deployments, 새 탭' })

    expect(link).toHaveAttribute('href', ENTRY_BY_ID.deployment.doc.url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('좁은 창에는 목록 대신 고르는 칸 하나가 있고, 고르면 글이 바뀐다', () => {
    render(<Sample wide={false} />)
    const select = dialog().getByRole('combobox', { name: '항목' })

    expect(dialog().queryByRole('navigation')).not.toBeInTheDocument()
    expect(within(select).getAllByRole('group').map((group) => group.getAttribute('label'))).toEqual(['요소', '연결', '쿠버네티스', '네트워크'])
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual(ENTRIES.map(({ name }) => name))

    fireEvent.change(select, { target: { value: 'keda' } })
    expect(select).toHaveValue('keda')
    expect(title()).toHaveTextContent('KEDA')
  })

  it('× 나 밖에서 부른 close() 로 닫으면 닫혔다고 한 번 알린다', () => {
    for (const way of ['×', 'close()']) {
      const onClose = vi.fn()
      const handle: { current: LearnDialogHandle | null } = { current: null }
      const { unmount } = render(<LearnDialog ref={handle} entryId="user" onSelect={vi.fn()} wide onClose={onClose} />)
      if (way === '×') fireEvent.click(dialog().getByRole('button', { name: '닫기' }))
      else handle.current?.close()
      expect(onClose, way).toHaveBeenCalledOnce()
      unmount()
    }
  })
})

describe('SPEC-011 알아보기를 여는 길', () => {
  it('AC-21 그냥 열면 마지막에 본 항목(처음이면 첫 항목), 정해 열면 그 항목이고 그것이 마지막에 본 항목이 된다', () => {
    const onOpen = vi.fn()
    const { result } = renderHook(() => useLearn(onOpen))
    act(() => result.current.open())
    expect(result.current.entryId).toBe('user')

    act(() => result.current.select('queue'))
    act(() => result.current.open())
    expect(result.current.entryId).toBe('queue')

    act(() => result.current.openAt('hpa'))
    expect(result.current.entryId).toBe('hpa')
    act(() => result.current.open())
    expect(result.current.entryId).toBe('hpa')
    expect(onOpen).toHaveBeenCalledTimes(4)
  })
})
