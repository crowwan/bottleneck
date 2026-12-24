import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Card } from './Card'
import { Piece } from './Piece'
import { Sheet } from './Sheet'

describe('SPEC-014 뜬 조각', () => {
  it.each([
    ['doc', '문서'],
    ['summary', '요약'],
    ['palette', '놓기'],
    ['controls', '조작'],
  ] as const)('%s 조각은 "%s" 영역으로 읽히고 받은 것을 그대로 그린다', (place, name) => {
    render(
      <Piece place={place}>
        <button type="button">안의 단추</button>
      </Piece>,
    )
    expect(within(screen.getByRole('region', { name })).getByRole('button', { name: '안의 단추' })).toBeInTheDocument()
  })
})

describe('SPEC-014 카드', () => {
  const names = (container: HTMLElement) => within(container).getAllByRole('group').map((group) => group.getAttribute('aria-label'))

  it('"고른 것" 영역이고, 머리는 스크롤하는 몸 밖에 있다', () => {
    render(<Card head={<h2>API 서버</h2>} now="파드 3" />)
    const card = screen.getByRole('region', { name: '고른 것' })
    const body = within(card).getByRole('group', { name: '내용' })

    expect(within(card).getByRole('heading', { name: 'API 서버' })).toBeInTheDocument()
    expect(within(body).queryByRole('heading')).not.toBeInTheDocument()
    expect(within(body).getByRole('group', { name: '지금' })).toHaveTextContent('파드 3')
  })

  it('AC-25 구역은 넘긴 차례와 상관없이 지금 → 그래프 → 설정 → 알아보기 차례다', () => {
    render(<Card head="DB" learn={<div role="group" aria-label="알아보기" />} settings="제품" graph="선" now="50%" />)
    expect(names(screen.getByRole('region', { name: '고른 것' }))).toEqual(['내용', '지금', '그래프', '설정', '알아보기'])
  })

  it('없는 구역은 건너뛴다', () => {
    render(<Card head="사용자" now="초당 500" />)
    expect(names(screen.getByRole('region', { name: '고른 것' }))).toEqual(['내용', '지금'])
  })

  it('몸은 키보드로 스크롤할 수 있게 포커스를 받는다', () => {
    render(<Card head="DB" now="50%" />)
    const body = screen.getByRole('group', { name: '내용' })
    body.focus()
    expect(body).toHaveFocus()
  })
})

describe('SPEC-014 판', () => {
  it('그래프 판은 "그래프" 영역이다', () => {
    render(<Sheet place="graph">선</Sheet>)
    expect(screen.getByRole('region', { name: '그래프' })).toHaveTextContent('선')
  })

  it('트래픽 판은 조작 조각 안의 묶음이고 영역을 더 만들지 않는다. 여는 단추가 id 로 가리킨다', () => {
    render(
      <Piece place="controls">
        <Sheet place="traffic" id="traffic-sheet">
          시험 길이
        </Sheet>
      </Piece>,
    )
    expect(within(screen.getByRole('region', { name: '조작' })).getByRole('group', { name: '트래픽' })).toHaveAttribute('id', 'traffic-sheet')
    expect(screen.getAllByRole('region')).toHaveLength(1)
  })
})
