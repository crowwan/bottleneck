import { createRef } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ReleaseNote } from './notes'
import { ReleaseNoteView } from './ReleaseNoteView'
import { TitledDialog } from './TitledDialog'
import { VersionButton } from './VersionButton'

const NOTE: ReleaseNote = {
  version: '0.2',
  name: '자동 확장 보기',
  date: '2027-01-10',
  lead: '서버가 얼마나 늦게 따라오는지 볼 수 있습니다.',
  features: [
    { title: '트래픽 모양 고르기', text: '트래픽을 일정하게, 서서히 올려 볼 수 있습니다.' },
    { title: '시간 그래프', text: '들어오는 양이 시간에 따라 그려집니다.' },
  ],
  also: 'v0.1 에서 만든 것은 그대로 열립니다.',
}

describe('SPEC-007 버전 단추', () => {
  it('화면에는 버전만 보이고 이름은 "새로운 기능, v0.2"인 단추다. 누르면 처리기를 부른다 (AC-4 의 모양)', () => {
    const onOpen = vi.fn()
    render(<VersionButton text="v0.2" name="새로운 기능, v0.2" onOpen={onOpen} />)
    const button = screen.getByRole('button', { name: '새로운 기능, v0.2' })

    expect(button).toHaveTextContent(/^v0\.2$/)
    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('받는 쪽이 포커스를 돌려줄 수 있게 단추를 ref 로 내준다', () => {
    const ref = createRef<HTMLButtonElement>()
    render(<VersionButton ref={ref} text="v0.2" name="새로운 기능, v0.2" onOpen={() => undefined} />)

    expect(ref.current).toBe(screen.getByRole('button'))
  })
})

describe('SPEC-007 제목 있는 창', () => {
  it('제목이 창의 이름이고, 머리의 닫기 단추가 처리기를 부른다', () => {
    const onClose = vi.fn()
    render(
      <TitledDialog open title="단축키" onClose={onClose}>
        <p>몸의 글자</p>
      </TitledDialog>,
    )
    const dialog = screen.getByRole('dialog', { name: '단축키' })

    expect(within(dialog).getByRole('heading', { level: 2, name: '단축키' })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('몸만 스크롤한다: 스크롤되는 칸에는 받은 것만 있고 키보드로 닿으며, 머리(제목·닫기)는 그 밖이다 (AC-12 의 모양)', () => {
    render(
      <TitledDialog open title="새로운 기능" onClose={() => undefined}>
        <p>몸의 글자</p>
      </TitledDialog>,
    )
    // 창과 이름이 같으면 화면 읽기 프로그램이 제목을 거듭 읽는다
    const body = screen.getByRole('group', { name: '내용' })

    expect(body).toHaveTextContent(/^몸의 글자$/)
    expect(body).toHaveAttribute('tabindex', '0')
    expect(within(body).queryByRole('button')).not.toBeInTheDocument()
  })

  it('open 을 주지 않으면 닫혀 있다(여는 것은 받는 쪽이 ref 로 한다)', () => {
    const ref = createRef<HTMLDialogElement>()
    render(
      <TitledDialog ref={ref} title="새로운 기능" onClose={() => undefined}>
        <p>몸의 글자</p>
      </TitledDialog>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(ref.current?.open).toBe(false)
  })
})

describe('SPEC-007 글 묶음', () => {
  it('버전 · 이름이 제목이고 릴리스한 날과 한 줄 소개가 있다 (AC-6 의 모양)', () => {
    render(<ReleaseNoteView note={NOTE} fresh={false} />)
    const note = screen.getByRole('region', { name: 'v0.2 · 자동 확장 보기' })

    expect(within(note).getByRole('heading', { level: 3, name: 'v0.2 · 자동 확장 보기' })).toBeInTheDocument()
    expect(within(note).getByText('2027-01-10')).toHaveAttribute('datetime', '2027-01-10')
    expect(within(note).getByText(NOTE.lead)).toBeInTheDocument()
  })

  it('기능마다 이름(굵게)과 설명이 목록의 한 줄이다 (AC-6 의 모양)', () => {
    render(<ReleaseNoteView note={NOTE} fresh={false} />)
    const items = within(screen.getByRole('list')).getAllByRole('listitem')

    expect(items).toHaveLength(NOTE.features.length)
    NOTE.features.forEach(({ title, text }, index) => {
      expect(within(items[index]).getByRole('strong')).toHaveTextContent(title)
      expect(within(items[index]).getByText(text)).toBeInTheDocument()
    })
  })

  it('덧붙이는 말은 있을 때만 그린다 (AC-6 의 모양)', () => {
    const { container, rerender } = render(<ReleaseNoteView note={NOTE} fresh={false} />)
    const paragraphs = () => [...container.querySelectorAll('section > p')].map((paragraph) => paragraph.textContent)

    expect(paragraphs()).toEqual([NOTE.lead, 'v0.1 에서 만든 것은 그대로 열립니다.'])
    rerender(<ReleaseNoteView note={{ ...NOTE, also: null }} fresh={false} />)
    expect(paragraphs()).toEqual([NOTE.lead])
  })

  it('"새로" 표시는 새 글 묶음에만 붙고 제목의 글자에 섞이지 않는다 (AC-11 의 모양)', () => {
    const { rerender } = render(<ReleaseNoteView note={NOTE} fresh />)

    expect(screen.getByText('새로')).toBeInTheDocument()
    expect(screen.getByRole('heading')).toHaveTextContent(/^v0\.2 · 자동 확장 보기$/)
    rerender(<ReleaseNoteView note={NOTE} fresh={false} />)
    expect(screen.queryByText('새로')).not.toBeInTheDocument()
  })
})
