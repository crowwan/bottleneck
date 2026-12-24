import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ElementGraph } from './ElementGraph'
import type { ElementData, GraphMarkerData, OverviewData, PickedLines } from './graphData'
import { GraphStrip } from './GraphStrip'
import { MiniGraph } from './MiniGraph'
import { OverviewGraph } from './OverviewGraph'
import { ShapeSelect } from './ShapeSelect'

const TRAFFIC_ONLY: OverviewData = {
  axis: { start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] },
  max: 1500,
  traffic: [[0, 300], [150, 300]],
  upcoming: [[150, 300], [300, 300]],
  response: { lines: [[[0, 0.1], [150, 0.1]]], max: 1, down: [] },
}
const NOW: GraphMarkerData = { at: 150, rate: [{ text: '초당 300' }], response: '응답 100ms', down: false }
// 고른 요소: 0:00~0:50 과 1:40~2:30 에 못 따라간다
const LOAD: Extract<PickedLines, { kind: 'load' }> = {
  kind: 'load',
  max: 1500,
  incoming: [[0, 900], [150, 900]],
  limit: [[0, 500], [50, 1000], [100, 500]],
  behind: [{ from: 0, to: 50 }, { from: 100, to: 150 }],
}
const ELEMENT: ElementData = { axis: TRAFFIC_ONLY.axis, picked: LOAD, nodeUps: [] }
const ELEMENT_NOW: GraphMarkerData = { at: 150, rate: [{ line: 'incoming', text: '들어오는 양' }, { line: 'limit', text: '처리 한도' }], response: null, down: false }

function graph(): HTMLElement {
  return screen.getByRole('img', { name: '시간 그래프' })
}

// 선과 면에는 역할도 글자도 없어 어느 선인지(data-line)로 찾는다
function linesIn(): Array<string | undefined> {
  return [...graph().querySelectorAll<SVGPathElement>('.graph-lane [data-line]')].map((path) => path.dataset.line)
}

function marker(kind: 'now' | 'pointer'): HTMLElement | null {
  return graph().querySelector<HTMLElement>(`[data-marker="${kind}"]`)
}

describe('SPEC-005 시험 전체의 그래프', () => {
  it('AC-17 축의 눈금에 시각이 적히고, 지금 선의 자리가 지난 시간 ÷ 시험 길이다', () => {
    render(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={{ ...NOW, at: 75 }} />)

    for (const time of ['0:00', '1:00', '2:00', '3:00', '4:00', '5:00']) expect(within(graph()).getByText(time)).toBeInTheDocument()
    expect(marker('now')).toHaveStyle({ transform: 'translateX(25%)' })
    expect(within(graph()).getByText('1:15')).toBeInTheDocument()
  })

  it('AC-18 고른 요소가 없으면 위 칸에 트래픽의 지난 선과 올 모양만 있다', () => {
    render(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} />)

    expect(linesIn()).toEqual(['upcoming', 'traffic', 'response'])
  })

  it('AC-23 무너진 구간마다 응답 시간 선이 덧그려지고, 무너진 때의 응답 글자가 문제 색 표시를 갖는다', () => {
    const response = { ...TRAFFIC_ONLY.response, down: [{ from: 10, to: 20 }, { from: 60, to: 150 }] }
    render(<OverviewGraph label="시간 그래프" data={{ ...TRAFFIC_ONLY, response }} now={{ ...NOW, response: '응답 3.0초', down: true }} />)

    expect(linesIn().filter((line) => line === 'response-down')).toHaveLength(2)
    expect(within(graph()).getByText('응답 3.0초')).toHaveAttribute('data-down', 'true')
  })

  it('AC-25 포인터 값을 받으면 그 시각의 선과 이름표가 생기고, 없으면 사라진다. 지나지 않은 시각은 응답 글자가 없다', () => {
    const pointer: GraphMarkerData = { at: 270, rate: [{ text: '초당 1,111' }], response: null, down: false }
    const { rerender } = render(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} pointer={pointer} />)

    expect(marker('pointer')).toHaveStyle({ transform: 'translateX(90%)' })
    expect(marker('pointer')?.querySelectorAll('.graph-label')).toHaveLength(2)
    expect(marker('pointer')?.textContent).toBe('4:30초당 1,111')
    rerender(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} pointer={null} />)
    expect(marker('pointer')).toBeNull()
    expect(marker('now')).not.toBeNull()
  })

  it('AC-25 포인터의 자리를 그래프 폭의 비율로 알리고, 벗어나면 null 이다. 밖으로 끌면 양 끝에서 멈춘다', () => {
    const onPointer = vi.fn()
    render(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} onPointer={onPointer} />)
    vi.spyOn(graph(), 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 400, 150))

    fireEvent.pointerMove(graph(), { clientX: 200 })
    fireEvent.pointerDown(graph(), { clientX: 300 })
    fireEvent.pointerMove(graph(), { clientX: 900 })
    fireEvent.pointerMove(graph(), { clientX: 20 })
    fireEvent.pointerLeave(graph())
    fireEvent.pointerCancel(graph())
    expect(onPointer.mock.calls).toEqual([[0.25], [0.5], [1], [0], [null], [null]])
  })

  it('AC-25 포인터 값만 바뀌면 선을 다시 그리지 않는다', () => {
    const pointer: GraphMarkerData = { at: 60, rate: [{ text: '초당 300' }], response: '응답 100ms', down: false }
    const data: OverviewData = { ...TRAFFIC_ONLY, traffic: [...TRAFFIC_ONLY.traffic] }
    const { rerender } = render(<OverviewGraph label="시간 그래프" data={data} now={NOW} pointer={pointer} />)
    const redraw = vi.spyOn(data.traffic, 'map')

    rerender(<OverviewGraph label="시간 그래프" data={data} now={NOW} pointer={{ ...pointer, at: 61 }} />)
    expect(marker('pointer')?.textContent).toContain('1:01')
    expect(redraw).not.toHaveBeenCalled()
  })

  it('응답 시간의 선이 여럿이면 끊어 그린다', () => {
    const response = { ...TRAFFIC_ONLY.response, lines: [[[0, 0.1], [50, 0.1]], [[100, 0.1], [150, 0.1]]] } as const
    render(<OverviewGraph label="시간 그래프" data={{ ...TRAFFIC_ONLY, response }} now={NOW} />)

    expect(graph().querySelector('[data-line="response"]')?.getAttribute('d')?.match(/[ML]/g)).toEqual(['M', 'L', 'M', 'L'])
  })

  it('AC-28 지금 선이 오른쪽 끝에 있으면 이름표가 왼쪽에 놓인다', () => {
    const { rerender } = render(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} />)
    expect(marker('now')).toHaveAttribute('data-side', 'right')

    rerender(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={{ ...NOW, at: 300 }} />)
    expect(marker('now')).toHaveAttribute('data-side', 'left')
  })

  it('AC-31 지금 시각만 바뀌면 선과 눈금은 그대로 두고 지금 선만 고친다', () => {
    const { rerender } = render(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={{ ...NOW, at: 140 }} />)
    const observer = new MutationObserver(() => undefined)
    observer.observe(graph(), { attributes: true, childList: true, characterData: true, subtree: true })

    // 선의 경로를 다시 구하면 점 목록을 다시 훑는다
    const redraw = vi.spyOn(TRAFFIC_ONLY.traffic, 'map')

    // 같은 초 안이라 글자도 그대로다
    rerender(<OverviewGraph label="시간 그래프" data={TRAFFIC_ONLY} now={{ ...NOW, at: 140.5 }} />)

    const changes = observer.takeRecords()
    observer.disconnect()
    expect(redraw).not.toHaveBeenCalled()
    // 자리(transform)와 이름표가 쓰는 비율(--marker-at), 둘 다 style 이다
    expect(new Set(changes.map(({ target }) => target))).toEqual(new Set([marker('now')]))
    expect(new Set(changes.map(({ attributeName }) => attributeName))).toEqual(new Set(['style']))
  })

  it('AC-26 아직 돌지 않았으면(점 없음, 지금 없음) 눈금과 올 모양만 남고 깨지지 않는다', () => {
    const empty: OverviewData = { ...TRAFFIC_ONLY, max: 0, traffic: [], response: { lines: [], max: 0, down: [] } }
    render(<OverviewGraph label="시간 그래프" data={empty} now={null} />)

    expect(marker('now')).toBeNull()
    expect(graph().innerHTML).not.toMatch(/NaN|Infinity/)
  })
})

describe('SPEC-014 요소 그래프', () => {
  it('AC-22 처리 한도가 있는 요소면 들어오는 양·처리 한도 선과 못 따라간 구간마다의 면이 있고, 응답 시간의 칸은 없다', () => {
    render(<ElementGraph label="시간 그래프" data={ELEMENT} now={ELEMENT_NOW} />)

    expect(linesIn()).toEqual(['limit', 'behind', 'behind', 'incoming'])
    expect(graph().querySelectorAll('.graph-lane')).toHaveLength(1)
  })

  it('AC-22 큐면 쌓인 것의 선이 받은 눈금으로 있다', () => {
    const waiting = [[0, 0], [150, 50]] as const
    const queue = (max: number) => <ElementGraph label="시간 그래프" data={{ ...ELEMENT, picked: { kind: 'queue', max, waiting } }} now={ELEMENT_NOW} />
    const { rerender } = render(queue(50))
    const path = () => graph().querySelector('[data-line="waiting"]')?.getAttribute('d')
    const full = path()

    expect(linesIn()).toEqual(['waiting'])
    rerender(queue(100))
    expect(path()).not.toBe(full)
  })

  it('AC-34 선의 이름은 그래프 앞의 한 줄이고 지금 이름표에는 시각뿐이다', () => {
    render(<ElementGraph label="시간 그래프" data={ELEMENT} now={ELEMENT_NOW} />)

    for (const name of ['들어오는 양', '처리 한도']) {
      expect(graph().compareDocumentPosition(screen.getByText(name))).toBe(Node.DOCUMENT_POSITION_PRECEDING)
    }
    expect(marker('now')).toHaveTextContent(/^2:30$/)
  })

  it('AC-34 이름표의 선 이름마다 그래프와 같은 선의 견본이 붙고, 선이 아닌 글자에는 없다', () => {
    const rate = [{ line: 'incoming', text: '들어오는 양 초당 900' }, { line: 'limit', text: '처리 한도 500 · 파드 5' }, { text: 'Pending 3' }] as const
    render(<ElementGraph label="시간 그래프" data={ELEMENT} now={ELEMENT_NOW} pointer={{ ...ELEMENT_NOW, rate }} />)
    const keyOf = (text: string) => within(graph()).getByText(text).querySelector<SVGPathElement>('[data-line]')?.dataset.line

    expect(rate.map(({ text }) => keyOf(text))).toEqual(['incoming', 'limit', undefined])
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('AC-23 받은 못 따라간 동안의 길이를 그래프 아래에 적고, 받지 않으면 없다', () => {
    const { rerender } = render(<ElementGraph label="시간 그래프" data={ELEMENT} now={ELEMENT_NOW} behindTime={{ now: 105, previous: 180 }} />)
    const text = screen.getByText('못 따라간 동안 1분 45초 · 앞 시험 3분')

    expect(graph().compareDocumentPosition(text)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    rerender(<ElementGraph label="시간 그래프" data={ELEMENT} now={ELEMENT_NOW} behindTime={null} />)
    expect(screen.queryByText(/못 따라간 동안/)).not.toBeInTheDocument()
  })
})

describe('SPEC-014 작은 그래프', () => {
  const data: OverviewData = { ...TRAFFIC_ONLY, response: { ...TRAFFIC_ONLY.response, down: [{ from: 30, to: 60 }, { from: 90, to: 150 }] } }
  const downs = (container: HTMLElement) => [...container.querySelectorAll('[data-line="down"]')].map((path) => path.getAttribute('d'))

  it('AC-20 "그래프" 단추이고 펼침을 알리며, 누르면 알린다', () => {
    const onToggle = vi.fn()
    const { rerender } = render(<MiniGraph data={TRAFFIC_ONLY} open={false} onToggle={onToggle} sheetId="graph-sheet" />)
    const button = screen.getByRole('button', { name: '그래프', expanded: false })

    expect(button).not.toHaveAttribute('aria-controls')
    fireEvent.click(button)
    expect(onToggle).toHaveBeenCalledTimes(1)
    rerender(<MiniGraph data={TRAFFIC_ONLY} open onToggle={onToggle} sheetId="graph-sheet" />)
    expect(screen.getByRole('button', { name: '그래프', expanded: true })).toHaveAttribute('aria-controls', 'graph-sheet')
  })

  it('트래픽과 올 모양의 선, 지금 선이 있고, 아직 돌지 않았으면 지금 선이 없다', () => {
    const { container, rerender } = render(<MiniGraph data={TRAFFIC_ONLY} open={false} onToggle={() => undefined} sheetId="graph-sheet" />)
    const lines = () => [...container.querySelectorAll<SVGPathElement>('[data-line]')].map((path) => path.dataset.line)

    expect(lines()).toEqual(['upcoming', 'traffic', 'now'])
    rerender(<MiniGraph data={{ ...TRAFFIC_ONLY, traffic: [] }} open={false} onToggle={() => undefined} sheetId="graph-sheet" />)
    expect(lines()).toEqual(['upcoming', 'traffic'])
  })

  it('AC-24 먼저 무너진 곳이 있던 동안마다 그 시각의 자리에 빨간 줄이 있고, 없었으면 없다', () => {
    const { container, rerender } = render(<MiniGraph data={data} open={false} onToggle={() => undefined} sheetId="graph-sheet" />)
    // 5분이 그림의 폭 1000 이다
    expect(downs(container)).toEqual(['M100 50H200', 'M300 50H500'])

    rerender(<MiniGraph data={TRAFFIC_ONLY} open={false} onToggle={() => undefined} sheetId="graph-sheet" />)
    expect(downs(container)).toEqual([])
  })
})

describe('SPEC-006 그래프의 노드가 뜬 시각', () => {
  // 글자가 없는 선도 있어 선은 클래스로 찾는다
  const lines = () => [...graph().querySelectorAll<HTMLElement>('.graph-node-up')]

  it('AC-29 노드가 뜬 시각마다 그 자리에 선과 글자가 있고, 글자가 null 이면 선만 있다. 글자는 받은 쪽에 놓인다', () => {
    const nodeUps = [{ at: 15, label: '노드 2', side: 'right' }, { at: 18, label: null, side: 'right' }, { at: 285, label: '노드 4', side: 'left' }] as const
    render(<ElementGraph label="시간 그래프" data={{ ...ELEMENT, nodeUps }} now={ELEMENT_NOW} />)

    expect(lines().map((line) => [line.style.left, line.textContent, line.dataset.side])).toEqual([
      ['5%', '노드 2', 'right'],
      ['6%', '', 'right'],
      ['95%', '노드 4', 'left'],
    ])
  })

  it('AC-29 목록이 비면 표시가 없다', () => {
    render(<ElementGraph label="시간 그래프" data={ELEMENT} now={ELEMENT_NOW} />)

    expect(lines()).toEqual([])
  })

  it('지금 이름표가 노드 글자보다 뒤에 그려져, 겹치면 지금 이름표가 위다', () => {
    render(<ElementGraph label="시간 그래프" data={{ ...ELEMENT, nodeUps: [{ at: 150, label: '노드 2', side: 'left' }] }} now={ELEMENT_NOW} />)

    expect(lines()[0].compareDocumentPosition(within(graph()).getByText('2:30'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})

describe('SPEC-005 그래프 띠', () => {
  it('AC-16 접는 단추가 펼침을 알리고, 누르면 알린다. 접히면 머리 줄만 남고 그래프를 그리지 않는다', () => {
    const onToggle = vi.fn()
    const { rerender } = render(<GraphStrip open onToggle={onToggle}>안의 그래프</GraphStrip>)
    const strip = within(screen.getByRole('region', { name: '그래프' }))
    const toggle = strip.getByRole('button', { name: '그래프' })

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(strip.getByText('안의 그래프')).toHaveAttribute('id', toggle.getAttribute('aria-controls'))
    fireEvent.click(toggle)
    expect(onToggle).toHaveBeenCalledTimes(1)

    rerender(<GraphStrip open={false} onToggle={onToggle}>안의 그래프</GraphStrip>)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).not.toHaveAttribute('aria-controls')
    expect(strip.queryByText('안의 그래프')).not.toBeInTheDocument()
  })

  it('AC-18 AC-29 범례는 트래픽과 올 모양이고(좁은 화면은 고르기가 없다), 접혀도 보인다', () => {
    render(<GraphStrip open={false} onToggle={() => undefined}>그래프</GraphStrip>)
    const items = within(screen.getByRole('list', { name: '범례' })).getAllByRole('listitem')

    expect(items.map((item) => item.textContent)).toEqual(['트래픽', '올 모양'])
  })
})

describe('SPEC-006 그래프 띠의 몸통', () => {
  it('AC-22 그래프 뒤에 클러스터 칸을 받으면 몸통에 차례로 놓이고, 접으면 둘 다 그리지 않는다', () => {
    const body = [<p key="graph">그래프 자리</p>, <p key="cluster">클러스터 자리</p>]
    const { rerender } = render(<GraphStrip open onToggle={() => undefined}>{body}</GraphStrip>)
    const controlled = document.getElementById(screen.getByRole('button', { name: '그래프' }).getAttribute('aria-controls') ?? '')

    expect([...(controlled?.children ?? [])].map((child) => child.textContent)).toEqual(['그래프 자리', '클러스터 자리'])
    rerender(<GraphStrip open={false} onToggle={() => undefined}>{body}</GraphStrip>)
    expect(screen.queryByText('그래프 자리')).not.toBeInTheDocument()
    expect(screen.queryByText('클러스터 자리')).not.toBeInTheDocument()
  })
})

describe('SPEC-005 모양 고르는 칸', () => {
  const options = [{ value: 'flat', label: '일정' }, { value: 'spike', label: '갑자기' }]

  it('AC-7 받은 이름으로 찾히고 고르면 고른 값을 알린다. 받은 점들이 그림이 되고 그림은 읽히지 않는다', () => {
    const onChange = vi.fn()
    const { container } = render(<ShapeSelect name="사용자 모양" value="flat" options={options} points={[[0, 0.25], [0.2, 1], [1, 1]]} onChange={onChange} />)
    const select = screen.getByRole('combobox', { name: '사용자 모양' })

    expect(select).toHaveValue('flat')
    fireEvent.change(select, { target: { value: 'spike' } })
    expect(onChange).toHaveBeenCalledWith('spike')
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('path')?.getAttribute('d')?.match(/[ML]/g)).toHaveLength(3)
  })
})

describe('SPEC-008 앞 시험의 선', () => {
  const limit = [[0, 500], [50, 1000]] as const
  const picked: PickedLines = { ...LOAD, limit, behind: [{ from: 0, to: 50 }] }
  const path = (line: string) => graph().querySelector(`[data-line="${line}"]`)?.getAttribute('d')

  it('AC-23 처리 한도가 있는 요소면 앞 시험의 처리 한도를 같은 눈금의 계단으로 그린다', () => {
    render(<ElementGraph label="시간 그래프" data={{ ...ELEMENT, picked, previous: limit }} now={ELEMENT_NOW} />)

    expect(path('previous')).toMatch(/^M[^L]+H[^L]+V/)
    expect(path('previous')).toBe(path('limit'))
  })

  it('AC-23 못 따라간 동안의 면 위에, 그 면의 빨간 테두리 아래에 그린다', () => {
    render(<ElementGraph label="시간 그래프" data={{ ...ELEMENT, picked, previous: limit }} now={ELEMENT_NOW} />)

    expect(linesIn()).toEqual(['limit', 'behind', 'previous', 'behind-edge', 'incoming'])
    expect(path('behind-edge')).toBe(path('behind'))
  })

  it('AC-23 큐면 앞 시험의 쌓인 것을 큐의 눈금으로, 곧게 이어 그린다', () => {
    const waiting = [[0, 0], [150, 50]] as const
    render(<ElementGraph label="시간 그래프" data={{ ...ELEMENT, picked: { kind: 'queue', waiting, max: 50 }, previous: waiting }} now={ELEMENT_NOW} />)

    expect(linesIn()).toEqual(['previous', 'waiting'])
    expect(path('previous')).toBe(path('waiting'))
  })

  it('AC-26 앞 시험을 받지 않으면 선이 없다', () => {
    render(<ElementGraph label="시간 그래프" data={{ ...ELEMENT, picked }} now={ELEMENT_NOW} />)

    expect(linesIn()).toEqual(['limit', 'behind', 'incoming'])
  })
})
