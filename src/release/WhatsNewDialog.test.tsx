import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ReleaseNote } from './notes'
import { WhatsNewDialog } from './WhatsNewDialog'

function noteOf(version: string, also: string | null = null): ReleaseNote {
  return { version, name: `이름 ${version}`, date: '2027-01-10', lead: `소개 ${version}`, features: [{ title: `기능 ${version}`, text: `설명 ${version}` }], also }
}

const NOTES = [noteOf('0.10', '덧붙이는 말'), noteOf('0.9'), noteOf('0.1')]

function dialog(): HTMLElement {
  return screen.getByRole('dialog', { name: '새로운 기능' })
}

// "새로"가 붙은 글 묶음의 제목
function freshTitles(): Array<string | null> {
  return within(dialog())
    .getAllByRole('region')
    .filter((note) => within(note).queryByText('새로') !== null)
    .map((note) => within(note).getByRole('heading').textContent)
}

// 누르고 떼기. 떼는 곳이 다르면 브라우저는 둘을 함께 담은 것에 click 을 보낸다
function press(down: Element, clicked: Element = down): void {
  fireEvent.pointerDown(down)
  fireEvent.click(clicked)
}

describe('SPEC-007 새로운 기능 창', () => {
  it('AC-5 열린 창의 이름이 "새로운 기능"이고 글 묶음이 받은 차례(새 버전부터)대로 있다', () => {
    render(<WhatsNewDialog notes={NOTES} seen={null} onClose={() => undefined} />)

    expect(within(dialog()).getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual([
      'v0.10 · 이름 0.10',
      'v0.9 · 이름 0.9',
      'v0.1 · 이름 0.1',
    ])
  })

  it('AC-6 글 묶음마다 릴리스한 날·소개·기능의 이름과 설명이 있고, 덧붙이는 말은 있는 묶음에만 있다', () => {
    render(<WhatsNewDialog notes={NOTES} seen={null} onClose={() => undefined} />)

    for (const { version, name, date, lead } of NOTES) {
      const note = within(dialog()).getByRole('region', { name: `v${version} · ${name}` })
      expect(within(note).getByText(date)).toBeInTheDocument()
      expect(within(note).getByText(lead)).toBeInTheDocument()
      expect(within(note).getByRole('listitem')).toHaveTextContent(`기능 ${version}설명 ${version}`)
      expect(within(note).queryAllByText('덧붙이는 말')).toHaveLength(version === '0.10' ? 1 : 0)
    }
  })

  it('AC-11 본 버전보다 새 글 묶음에만 "새로"가 붙는다. 본 버전이 없거나 알 수 없는 값이면 붙지 않는다', () => {
    for (const [seen, expected] of [
      ['0.9', ['v0.10 · 이름 0.10']],
      ['0.1', ['v0.10 · 이름 0.10', 'v0.9 · 이름 0.9']],
      ['0.10', []],
      [null, []],
      ['알 수 없음', []],
    ] as const) {
      const { unmount } = render(<WhatsNewDialog notes={NOTES} seen={seen} onClose={() => undefined} />)
      expect(freshTitles(), `본 버전 ${seen}`).toEqual(expected)
      unmount()
    }
  })

  it('AC-11 열려 있는 동안 본 버전이 바뀌어도 "새로"는 그대로다', () => {
    const { rerender } = render(<WhatsNewDialog notes={NOTES} seen="0.9" onClose={() => undefined} />)
    rerender(<WhatsNewDialog notes={NOTES} seen="0.10" onClose={() => undefined} />)

    expect(freshTitles()).toEqual(['v0.10 · 이름 0.10'])
  })

  it('AC-7 ×나 창 바깥(dialog 자신)을 누르면 닫혔다고 한 번 알린다', () => {
    for (const target of [() => within(dialog()).getByRole('button', { name: '닫기' }), dialog]) {
      const onClose = vi.fn()
      const { unmount } = render(<WhatsNewDialog notes={NOTES} seen={null} onClose={onClose} />)
      press(target())
      expect(onClose).toHaveBeenCalledOnce()
      unmount()
    }
  })

  it('AC-7 창 안을 누르거나, 안에서 글자를 골라 끌다가 바깥에서 떼면 닫히지 않는다', () => {
    const onClose = vi.fn()
    render(<WhatsNewDialog notes={NOTES} seen={null} onClose={onClose} />)
    const text = within(dialog()).getByText('소개 0.9')

    press(text)
    press(text, dialog())

    expect(onClose).not.toHaveBeenCalled()
    expect(dialog()).toBeInTheDocument()
  })
})
