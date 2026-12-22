import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NoticeLine } from './NoticeLine'

describe('SPEC-004 알림 한 줄', () => {
  it('알림 영역(role="status")에 글자 한 줄을 보인다 (AC-37 의 모양)', () => {
    render(<NoticeLine text="API 서버 + DB 열림 · 방금 것은 메뉴에 남았습니다" />)

    expect(screen.getByRole('status')).toHaveTextContent('API 서버 + DB 열림 · 방금 것은 메뉴에 남았습니다')
  })

  it('알릴 것이 없어도 알림 영역은 비운 채 남는다(새 글자가 들어올 때 읽히게)', () => {
    const { rerender } = render(<NoticeLine text={null} />)
    const region = screen.getByRole('status')

    expect(region).toBeEmptyDOMElement()
    rerender(<NoticeLine text="캐시를 둔 API 열림" />)
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent('캐시를 둔 API 열림')
  })

  it('닫기 처리기를 받으면 "알림 닫기" 단추가 있고 누르면 부른다', () => {
    const onClose = vi.fn()
    render(<NoticeLine text="파일을 열지 못했습니다 — bottleneck 파일이 아닙니다" onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('닫기 처리기가 없으면 닫기 단추가 없다', () => {
    render(<NoticeLine text="캐시를 둔 API 열림" />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('알림 영역의 글자에 닫기 단추의 이름이 섞이지 않는다', () => {
    render(<NoticeLine text="파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다" onClose={() => undefined} />)

    expect(screen.getByRole('status')).toHaveTextContent(/^파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다$/)
  })
})

describe('SPEC-007 단추 달린 알림', () => {
  it('글자와 단추 "보기", 닫기가 있고 저마다 처리기를 부른다 (AC-14 의 모양)', () => {
    const run = vi.fn()
    const onClose = vi.fn()
    render(<NoticeLine text="v0.2 에 새 기능이 있습니다" action={{ label: '보기', run }} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: '보기' }))
    expect(run).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '알림 닫기' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(run).toHaveBeenCalledOnce()
  })

  it('알림 영역의 글자에 단추의 글자가 섞이지 않고, 키보드 차례는 단추 다음 닫기다', () => {
    render(<NoticeLine text="v0.2 에 새 기능이 있습니다" action={{ label: '보기', run: () => undefined }} onClose={() => undefined} />)

    expect(screen.getByRole('status')).toHaveTextContent(/^v0\.2 에 새 기능이 있습니다$/)
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent)).toEqual(['보기', '알림 닫기'])
  })

  it('알릴 것이 없으면 단추도 없다', () => {
    render(<NoticeLine text={null} action={{ label: '보기', run: () => undefined }} onClose={() => undefined} />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
