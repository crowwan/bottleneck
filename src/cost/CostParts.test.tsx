import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CostBreakdown, type CostRow } from './CostBreakdown'
import { CostButton } from './CostButton'

const noop = () => undefined

describe('SPEC-013 비용 단추', () => {
  it('"$0.50/시간"이 보이고, 이름에 비용이라는 말과 시간당 · 한 달 값이 있다', () => {
    render(<CostButton hourly={0.5} monthly={366} expanded={false} onToggle={noop} />)
    const button = screen.getByRole('button', { name: '비용 시간당 $0.50, 한 달 $366. 내역 보기' })
    expect(button).toHaveTextContent('$0.50/시간')
    expect(button).not.toHaveTextContent('비용')
  })

  it('펼침을 알리고 누르면 한 번 부른다', () => {
    const onToggle = vi.fn()
    const { rerender } = render(<CostButton hourly={0} monthly={0} expanded={false} onToggle={onToggle} />)
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(screen.getByRole('button'))
    expect(onToggle).toHaveBeenCalledTimes(1)

    rerender(<CostButton hourly={0} monthly={0} expanded controls="cost" onToggle={onToggle} />)
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button')).toHaveAttribute('aria-controls', 'cost')
  })

  it('값이 바뀔 때 읽지 않게 알림 영역 안에 있지 않다', () => {
    const { container } = render(<CostButton hourly={0.5} monthly={366} expanded={false} onToggle={noop} />)
    expect(container.querySelector('[aria-live], [role="status"], [role="alert"], output')).toBeNull()
  })
})

const ROWS: readonly CostRow[] = [
  { id: 'cluster', name: 'EKS 클러스터', product: null, hourly: 0.3, how: '클러스터 $0.10 + m7g.large × 2' },
  { id: 'db', name: 'DB', product: 'RDS 작게', hourly: 0.1, how: 'db.t4g.medium 1대' },
]

function renderRows(rows: readonly CostRow[], hourly: number) {
  return render(<CostBreakdown groups={rows.length === 0 ? [] : [{ id: 'r0', name: null, hourly, rows }]} hourly={hourly} monthly={hourly * 730} checkedOn="2026-12-23" />)
}

describe('SPEC-013 비용 내역', () => {
  it('받은 차례대로 요소마다 한 줄이고 이름 · 제품 · 시간당 값 · 센 법이 있다', () => {
    renderRows(ROWS, 0.4)
    const items = within(screen.getByRole('group', { name: '비용 내역' })).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual(['EKS 클러스터 $0.30클러스터 $0.10 + m7g.large × 2', 'DB RDS 작게 $0.10db.t4g.medium 1대'])
  })

  it('합의 시간당 · 한 달 값, 뺀 것, 확인한 날짜의 줄이 있다', () => {
    renderRows(ROWS, 0.4)
    expect(screen.getByText('시간당 $0.40 · 한 달 $292')).toBeInTheDocument()
    expect(screen.getByText(/^어림입니다\./)).toBeInTheDocument()
    expect(screen.getByText('서울 리전 온디맨드 요금, 2026-12-23 확인')).toBeInTheDocument()
  })

  it('막대는 합에서 차지하는 몫이고, 합이 0 이면 비어 있다', () => {
    const widths = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLElement>('.cost-share-fill'), (fill) => parseFloat(fill.style.width))
    const { container, unmount } = renderRows(ROWS, 0.4)
    const [cluster, db] = widths(container)
    expect(cluster).toBeCloseTo(75)
    expect(db).toBeCloseTo(25)
    unmount()

    const idle = renderRows([{ ...ROWS[1], hourly: 0 }], 0)
    expect(widths(idle.container)).toEqual([0])
  })

  it('줄 목록은 키보드로 스크롤할 수 있게 포커스를 받는다', () => {
    renderRows(ROWS, 0.4)
    const list = screen.getByRole('list', { name: '요소마다의 비용' })
    list.focus()
    expect(list).toHaveFocus()
  })

  it('값을 세는 요소가 없으면 한 줄로 알리고 합은 $0 이다', () => {
    renderRows([], 0)
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(screen.getByText('값을 세는 요소가 없습니다')).toBeInTheDocument()
    expect(screen.getByText('시간당 $0 · 한 달 $0')).toBeInTheDocument()
  })
})

describe('SPEC-018 리전마다 그리기 — 비용 내역', () => {
  const GROUPS = [
    { id: 'r0', name: '서울', hourly: 0.4, rows: ROWS },
    { id: 'r1', name: '버지니아', hourly: 0.1, rows: [ROWS[1]] },
  ]

  it('AC-19 리전마다 머리(이름과 합) 아래에 그 줄들이 있고, 막대는 모두의 합에서 차지하는 몫이다', () => {
    const { container } = render(<CostBreakdown groups={GROUPS} hourly={0.5} monthly={365} checkedOn="2026-12-23" />)
    const texts = ['서울', '버지니아'].map((name) => {
      const list = screen.getByRole('list', { name: `${name} 요소마다의 비용` })
      return [list.previousElementSibling?.textContent, within(list).getAllByRole('listitem').length]
    })
    expect(texts).toEqual([['서울 $0.40', 2], ['버지니아 $0.10', 1]])
    expect(Array.from(container.querySelectorAll<HTMLElement>('.cost-share-fill'), (fill) => Math.round(parseFloat(fill.style.width)))).toEqual([60, 20, 20])
    expect(screen.getByText('시간당 $0.50 · 한 달 $365')).toBeInTheDocument()
  })

  it('AC-19 스크롤하고 포커스를 받는 곳은 묶음 전체를 감싼 하나다', () => {
    const { container } = render(<CostBreakdown groups={GROUPS} hourly={0.5} monthly={365} checkedOn="2026-12-23" />)
    expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(1)
    expect(container.querySelector('.cost-rows')).toHaveAttribute('tabindex', '0')
  })
})
