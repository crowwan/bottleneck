import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CostBreakdown, type CostRow } from './CostBreakdown'
import { CostButton } from './CostButton'

const noop = () => undefined

describe('SPEC-013 비용 단추', () => {
  it('"비용 시간당 $0.50"이 보이고, 이름에 시간당과 한 달 값이 있다', () => {
    render(<CostButton hourly={0.5} monthly={366} short={false} expanded={false} onToggle={noop} />)
    expect(screen.getByRole('button', { name: '비용 시간당 $0.50, 한 달 $366. 내역 보기' })).toHaveTextContent('비용 시간당 $0.50')
  })

  it('짧은 글자는 "$0.50/시간"이고 이름은 그대로다', () => {
    render(<CostButton hourly={0.5} monthly={366} short expanded={false} onToggle={noop} />)
    const button = screen.getByRole('button', { name: '비용 시간당 $0.50, 한 달 $366. 내역 보기' })
    expect(button).toHaveTextContent('$0.50/시간')
    expect(button).not.toHaveTextContent('비용')
  })

  it('펼침을 알리고 누르면 한 번 부른다', () => {
    const onToggle = vi.fn()
    const { rerender } = render(<CostButton hourly={0} monthly={0} short={false} expanded={false} onToggle={onToggle} />)
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(screen.getByRole('button'))
    expect(onToggle).toHaveBeenCalledTimes(1)

    rerender(<CostButton hourly={0} monthly={0} short={false} expanded controls="cost" onToggle={onToggle} />)
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button')).toHaveAttribute('aria-controls', 'cost')
  })

  it('펼칠 내역이 없으면(onToggle 없음) 값은 그대로 읽히고 눌리지 않는다', () => {
    render(<CostButton hourly={0.5} monthly={366} short={false} expanded={false} />)
    const button = screen.getByRole('button', { name: '비용 시간당 $0.50, 한 달 $366. 내역 보기' })
    expect(button).toHaveTextContent('비용 시간당 $0.50')
    expect(button).toBeDisabled()
  })

  it('값이 바뀔 때 읽지 않게 알림 영역 안에 있지 않다', () => {
    const { container } = render(<CostButton hourly={0.5} monthly={366} short={false} expanded={false} onToggle={noop} />)
    expect(container.querySelector('[aria-live], [role="status"], [role="alert"], output')).toBeNull()
  })
})

const ROWS: readonly CostRow[] = [
  { id: 'cluster', name: 'EKS 클러스터', product: null, hourly: 0.3, how: '클러스터 $0.10 + m7g.large × 2' },
  { id: 'db', name: 'DB', product: 'RDS 작게', hourly: 0.1, how: 'db.t4g.medium 1대' },
]

function renderRows(rows: readonly CostRow[], hourly: number) {
  return render(<CostBreakdown rows={rows} hourly={hourly} monthly={hourly * 730} checkedOn="2026-12-23" />)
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
