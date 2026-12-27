import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { GraphMarkerData, OutageData, OverviewData } from './graphData'
import { MiniGraph } from './MiniGraph'
import { OverviewGraph } from './OverviewGraph'

const PLAIN: OverviewData = {
  axis: { start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] },
  max: 1500,
  traffic: [[0, 1200], [240, 1200]],
  upcoming: [[240, 1200], [300, 1200]],
  response: { lines: [[[0, 0.1], [240, 0.1]]], max: 1, down: [] },
}
const OUTAGE: OutageData = {
  spans: [{ from: 60, to: 180 }],
  marks: [{ kind: 'judged', at: 150, checks: 3 }, { kind: 'moved', at: 210 }],
}
const DATA: OverviewData = { ...PLAIN, outage: OUTAGE }
const NOW: GraphMarkerData = { at: 240, rate: [{ text: '초당 1,200' }], response: '응답 100ms', down: false }
const JUDGED = '판정 2:30 — 상태 확인이 3번 실패'

function show(data: OverviewData, now: GraphMarkerData | null = NOW, onPointer?: (ratio: number | null) => void) {
  return render(<OverviewGraph label="시간 그래프" data={data} now={now} onPointer={onPointer} />)
}

function graph(): HTMLElement {
  return screen.getByRole('img', { name: '시간 그래프' })
}

// 구간의 면에는 역할이 없어 클래스로 찾는다
function bands(): HTMLElement[] {
  return [...graph().querySelectorAll<HTMLElement>('.graph-outage')]
}

describe('SPEC-020 시험 전체의 그래프의 장애', () => {
  it('AC-14 장애의 구간이 그 시각의 자리에 깔리고 글자는 "장애" 하나다', () => {
    show(DATA)

    expect(bands().map(({ style }) => [style.left, style.width])).toEqual([['20%', '40%']])
    expect(bands()[0]).toHaveTextContent(/^장애$/)
    expect(screen.queryByText(/판정/)).not.toBeInTheDocument()
  })

  it('AC-14 구간은 선보다 뒤에 있어 선을 가리지 않는다', () => {
    show(DATA)

    expect(bands()[0].compareDocumentPosition(graph().querySelector('.graph-lane') ?? document.body)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('AC-14 아직 돌지 않았어도(점 없음, 지금 없음) 구간이 보인다', () => {
    show({ ...PLAIN, traffic: [], response: { lines: [], max: 0, down: [] }, outage: { ...OUTAGE, marks: [] } }, null)

    expect(within(graph()).getByText('장애')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('AC-14 세로선이 받은 것만, 제 시각의 자리에 선다', () => {
    show(DATA)

    expect(screen.getAllByRole('button').map((line) => [line.getAttribute('aria-label'), line.style.left])).toEqual([
      [JUDGED, '50%'],
      ['다 넘어감 3:30 — DNS 캐시가 모두 끝남', '70%'],
    ])
  })

  it('AC-14 세로선에 올리면 이름과 시각이 뜨고 벗어나면 사라진다', () => {
    show(DATA)
    const line = screen.getByRole('button', { name: JUDGED })

    fireEvent.pointerMove(line, { clientX: 10, clientY: 10 })
    expect(screen.getByRole('tooltip')).toHaveTextContent(JUDGED)
    fireEvent.pointerLeave(line)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('AC-14 키보드 포커스로도 뜨고 Esc 로 닫힌다', () => {
    show(DATA)

    act(() => screen.getByRole('button', { name: JUDGED }).focus())
    expect(screen.getByRole('tooltip')).toHaveTextContent(JUDGED)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('세로선 위에서도 포인터의 자리를 그래프 폭의 비율로 알려, 그 시각의 값이 끊기지 않는다', () => {
    const onPointer = vi.fn()
    show(DATA, NOW, onPointer)
    const line = screen.getByRole('button', { name: JUDGED })
    vi.spyOn(screen.getByRole('group', { name: '장애의 시각' }), 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 400, 150))

    fireEvent.pointerMove(line, { clientX: 300 })
    expect(onPointer).toHaveBeenLastCalledWith(0.5)
  })

  it('지금 시각만 바뀌면 구간과 세로선을 다시 그리지 않는다', () => {
    const marks = [...OUTAGE.marks]
    const data: OverviewData = { ...PLAIN, outage: { spans: [...OUTAGE.spans], marks } }
    const { rerender } = show(data)
    const regroup = vi.spyOn(marks, 'filter')
    const redraw = vi.spyOn(PLAIN.traffic, 'map')

    rerender(<OverviewGraph label="시간 그래프" data={data} now={{ ...NOW, at: 240.5 }} />)
    expect(regroup).not.toHaveBeenCalled()
    expect(redraw).not.toHaveBeenCalled()
    redraw.mockRestore()
  })

  it('장애가 없으면 그래프에 아무것도 더해지지 않는다', () => {
    const { container } = show(PLAIN)

    expect(container.children).toHaveLength(1)
    expect(container.firstElementChild).toBe(graph())
    expect(bands()).toEqual([])
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })
})

describe('SPEC-020 작은 그래프의 장애', () => {
  const areas = (container: HTMLElement) => [...container.querySelectorAll('[data-line="outage"]')].map((path) => path.getAttribute('d'))
  const mini = (data: OverviewData) => <MiniGraph data={data} open={false} onToggle={() => undefined} sheetId="graph-sheet" />

  it('AC-14 구간의 면만 있고 글자와 세로선은 없다. 장애가 없으면 면도 없다', () => {
    const { container, rerender } = render(mini(DATA))

    // 5분이 그림의 폭 1000 이다
    expect(areas(container)).toEqual(['M200 0H600V100H200Z'])
    expect(screen.queryByText('장애')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(1)
    rerender(mini(PLAIN))
    expect(areas(container)).toEqual([])
  })
})
