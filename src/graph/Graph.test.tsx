import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Graph } from './Graph'
import type { BehindTime, GraphData, GraphMarkerData } from './graphData'
import { GraphStrip } from './GraphStrip'
import { ShapeSelect } from './ShapeSelect'

const TRAFFIC_ONLY: GraphData = {
  axis: { start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] },
  max: 1500,
  traffic: [[0, 300], [150, 300]],
  upcoming: [[150, 300], [300, 300]],
  picked: null,
  response: { lines: [[[0, 0.1], [150, 0.1]]], max: 1, down: [] },
  nodeUps: [],
}
const NOW: GraphMarkerData = { at: 150, rate: ['초당 300'], response: '응답 100ms', down: false }

function graph(): HTMLElement {
  return screen.getByRole('img', { name: '시간 그래프' })
}

// 선과 면에는 역할도 글자도 없어 어느 선인지(data-line)로 찾는다
function linesIn(): Array<string | undefined> {
  return [...graph().querySelectorAll<SVGPathElement>('[data-line]')].map((path) => path.dataset.line)
}

function marker(kind: 'now' | 'pointer'): HTMLElement | null {
  return graph().querySelector<HTMLElement>(`[data-marker="${kind}"]`)
}

describe('SPEC-005 그래프', () => {
  it('AC-17 축의 눈금에 시각이 적히고, 지금 선의 자리가 지난 시간 ÷ 시험 길이다', () => {
    render(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={{ ...NOW, at: 75 }} />)

    for (const time of ['0:00', '1:00', '2:00', '3:00', '4:00', '5:00']) expect(within(graph()).getByText(time)).toBeInTheDocument()
    expect(marker('now')).toHaveStyle({ transform: 'translateX(25%)' })
    expect(within(graph()).getByText('1:15')).toBeInTheDocument()
  })

  it('AC-18 고른 요소가 없으면 위 칸에 트래픽의 지난 선과 올 모양만 있다', () => {
    render(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} />)

    expect(linesIn()).toEqual(['upcoming', 'traffic', 'response'])
  })

  it('AC-19 AC-20 처리 한도가 있는 요소면 들어오는 양·처리 한도 선과 못 따라간 구간마다의 면, 이름표가 있다', () => {
    const picked: GraphData['picked'] = {
      kind: 'load',
      incoming: [[0, 900], [150, 900]],
      limit: [[0, 500], [50, 1000], [100, 500]],
      behind: [{ from: 0, to: 50 }, { from: 100, to: 150 }],
    }
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, picked }} now={{ ...NOW, rate: ['초당 900', '처리 한도 500 · 개수 5'] }} />)

    expect(linesIn()).toEqual(['limit', 'behind', 'behind', 'upcoming', 'traffic', 'incoming', 'response'])
    expect(within(graph()).getByText('처리 한도 500 · 개수 5')).toBeInTheDocument()
  })

  it('AC-21 큐면 쌓인 것의 선이 제 눈금으로 있다', () => {
    const waiting = [[0, 0], [150, 50]] as const
    const { rerender } = render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, picked: { kind: 'queue', waiting, max: 50 } }} now={NOW} />)
    const path = () => graph().querySelector('[data-line="waiting"]')?.getAttribute('d')
    const full = path()

    expect(linesIn()).toEqual(['upcoming', 'traffic', 'waiting', 'response'])
    rerender(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, picked: { kind: 'queue', waiting, max: 100 } }} now={NOW} />)
    expect(path()).not.toBe(full)
  })

  it('AC-23 무너진 구간마다 응답 시간 선이 덧그려지고, 무너진 때의 응답 글자가 문제 색 표시를 갖는다', () => {
    const response = { ...TRAFFIC_ONLY.response, down: [{ from: 10, to: 20 }, { from: 60, to: 150 }] }
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, response }} now={{ ...NOW, response: '응답 3.0초', down: true }} />)

    expect(linesIn().filter((line) => line === 'response-down')).toHaveLength(2)
    expect(within(graph()).getByText('응답 3.0초')).toHaveAttribute('data-down', 'true')
  })

  it('AC-25 포인터 값을 받으면 그 시각의 선과 이름표가 생기고, 없으면 사라진다. 지나지 않은 시각은 응답 글자가 없다', () => {
    const pointer: GraphMarkerData = { at: 270, rate: ['초당 1,111'], response: null, down: false }
    const { rerender } = render(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} pointer={pointer} />)

    expect(marker('pointer')).toHaveStyle({ transform: 'translateX(90%)' })
    expect(marker('pointer')?.children).toHaveLength(2)
    expect(marker('pointer')?.textContent).toBe('4:30초당 1,111')
    rerender(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} pointer={null} />)
    expect(marker('pointer')).toBeNull()
    expect(marker('now')).not.toBeNull()
  })

  it('AC-25 포인터의 자리를 그래프 폭의 비율로 알리고, 벗어나면 null 이다. 밖으로 끌면 양 끝에서 멈춘다', () => {
    const onPointer = vi.fn()
    render(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} onPointer={onPointer} />)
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
    const pointer: GraphMarkerData = { at: 60, rate: ['초당 300'], response: '응답 100ms', down: false }
    const data: GraphData = { ...TRAFFIC_ONLY, traffic: [...TRAFFIC_ONLY.traffic] }
    const { rerender } = render(<Graph label="시간 그래프" data={data} now={NOW} pointer={pointer} />)
    const redraw = vi.spyOn(data.traffic, 'map')

    rerender(<Graph label="시간 그래프" data={data} now={NOW} pointer={{ ...pointer, at: 61 }} />)
    expect(marker('pointer')?.textContent).toContain('1:01')
    expect(redraw).not.toHaveBeenCalled()
  })

  it('응답 시간의 선이 여럿이면 끊어 그린다', () => {
    const response = { ...TRAFFIC_ONLY.response, lines: [[[0, 0.1], [50, 0.1]], [[100, 0.1], [150, 0.1]]] } as const
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, response }} now={NOW} />)

    expect(graph().querySelector('[data-line="response"]')?.getAttribute('d')?.match(/[ML]/g)).toEqual(['M', 'L', 'M', 'L'])
  })

  it('AC-28 지금 선이 오른쪽 끝에 있으면 이름표가 왼쪽에 놓인다', () => {
    const { rerender } = render(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} />)
    expect(marker('now')).toHaveAttribute('data-side', 'right')

    rerender(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={{ ...NOW, at: 300 }} />)
    expect(marker('now')).toHaveAttribute('data-side', 'left')
  })

  it('AC-31 지금 시각만 바뀌면 선과 눈금은 그대로 두고 지금 선만 고친다', () => {
    const { rerender } = render(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={{ ...NOW, at: 150 }} />)
    const observer = new MutationObserver(() => undefined)
    observer.observe(graph(), { attributes: true, childList: true, characterData: true, subtree: true })

    // 선의 경로를 다시 구하면 점 목록을 다시 훑는다
    const redraw = vi.spyOn(TRAFFIC_ONLY.traffic, 'map')

    // 같은 초 안이라 글자도 그대로다
    rerender(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={{ ...NOW, at: 150.5 }} />)

    const changes = observer.takeRecords()
    observer.disconnect()
    expect(redraw).not.toHaveBeenCalled()
    // 자리(transform)와 이름표가 쓰는 비율(--marker-at), 둘 다 style 이다
    expect(new Set(changes.map(({ target }) => target))).toEqual(new Set([marker('now')]))
    expect(new Set(changes.map(({ attributeName }) => attributeName))).toEqual(new Set(['style']))
  })

  it('AC-26 아직 돌지 않았으면(점 없음, 지금 없음) 눈금과 올 모양만 남고 깨지지 않는다', () => {
    const empty: GraphData = { ...TRAFFIC_ONLY, max: 0, traffic: [], response: { lines: [], max: 0, down: [] } }
    render(<Graph label="시간 그래프" data={empty} now={null} />)

    expect(marker('now')).toBeNull()
    expect(graph().innerHTML).not.toMatch(/NaN|Infinity/)
  })
})

describe('SPEC-006 그래프의 노드가 뜬 시각', () => {
  // 글자가 없는 선도 있어 선은 클래스로 찾는다
  const lines = () => [...graph().querySelectorAll<HTMLElement>('.graph-node-up')]

  it('AC-29 노드가 뜬 시각마다 그 자리에 선과 글자가 있고, 글자가 null 이면 선만 있다. 글자는 받은 쪽에 놓인다', () => {
    const nodeUps = [{ at: 15, label: '노드 2', side: 'right' }, { at: 18, label: null, side: 'right' }, { at: 285, label: '노드 4', side: 'left' }] as const
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, nodeUps }} now={NOW} />)

    expect(lines().map((line) => [line.style.left, line.textContent, line.dataset.side])).toEqual([
      ['5%', '노드 2', 'right'],
      ['6%', '', 'right'],
      ['95%', '노드 4', 'left'],
    ])
  })

  it('AC-29 목록이 비면 표시가 없다', () => {
    render(<Graph label="시간 그래프" data={TRAFFIC_ONLY} now={NOW} />)

    expect(lines()).toEqual([])
  })

  it('지금 이름표가 노드 글자보다 뒤에 그려져, 겹치면 지금 이름표가 위다', () => {
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, nodeUps: [{ at: 150, label: '노드 2', side: 'left' }] }} now={NOW} />)

    expect(lines()[0].compareDocumentPosition(within(graph()).getByText('2:30'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})

describe('SPEC-005 그래프 띠', () => {
  const legend = [{ line: 'traffic', label: '트래픽' }, { line: 'behind', label: '못 따라간 동안' }] as const

  it('AC-16 접는 단추가 펼침을 알리고, 누르면 알린다. 접히면 머리 줄만 남고 그래프를 그리지 않는다', () => {
    const onToggle = vi.fn()
    const { rerender } = render(<GraphStrip open onToggle={onToggle} legend={legend}>안의 그래프</GraphStrip>)
    const strip = within(screen.getByRole('region', { name: '그래프' }))
    const toggle = strip.getByRole('button', { name: '그래프' })

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(strip.getByText('안의 그래프')).toHaveAttribute('id', toggle.getAttribute('aria-controls'))
    fireEvent.click(toggle)
    expect(onToggle).toHaveBeenCalledTimes(1)

    rerender(<GraphStrip open={false} onToggle={onToggle} legend={legend}>안의 그래프</GraphStrip>)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).not.toHaveAttribute('aria-controls')
    expect(strip.queryByText('안의 그래프')).not.toBeInTheDocument()
  })

  it('범례는 받은 항목만 순서대로 보인다', () => {
    render(<GraphStrip open onToggle={() => undefined} legend={legend}>그래프</GraphStrip>)
    const items = within(screen.getByRole('list', { name: '범례' })).getAllByRole('listitem')

    expect(items.map((item) => item.textContent)).toEqual(['트래픽', '못 따라간 동안'])
  })
})

describe('SPEC-006 그래프 띠의 몸통', () => {
  it('AC-22 그래프 뒤에 클러스터 칸을 받으면 몸통에 차례로 놓이고, 접으면 둘 다 그리지 않는다', () => {
    const body = [<p key="graph">그래프 자리</p>, <p key="cluster">클러스터 자리</p>]
    const { rerender } = render(<GraphStrip open onToggle={() => undefined} legend={[]}>{body}</GraphStrip>)
    const controlled = document.getElementById(screen.getByRole('button', { name: '그래프' }).getAttribute('aria-controls') ?? '')

    expect([...(controlled?.children ?? [])].map((child) => child.textContent)).toEqual(['그래프 자리', '클러스터 자리'])
    rerender(<GraphStrip open={false} onToggle={() => undefined} legend={[]}>{body}</GraphStrip>)
    expect(screen.queryByText('그래프 자리')).not.toBeInTheDocument()
    expect(screen.queryByText('클러스터 자리')).not.toBeInTheDocument()
  })

  it('AC-24 받지 않으면 나란히, stacked 면 아래로 놓는 표시가 몸통에 붙는다', () => {
    const { rerender } = render(<GraphStrip open onToggle={() => undefined} legend={[]}>몸통</GraphStrip>)
    expect(screen.getByText('몸통')).toHaveAttribute('data-stacked', 'false')

    rerender(<GraphStrip open onToggle={() => undefined} legend={[]} stacked>몸통</GraphStrip>)
    expect(screen.getByText('몸통')).toHaveAttribute('data-stacked', 'true')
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
  const picked: GraphData['picked'] = { kind: 'load', incoming: [[0, 900], [150, 900]], limit, behind: [{ from: 0, to: 50 }] }
  const path = (line: string) => graph().querySelector(`[data-line="${line}"]`)?.getAttribute('d')

  it('AC-23 처리 한도가 있는 요소면 앞 시험의 처리 한도를 같은 눈금의 계단으로 그린다', () => {
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, picked, previous: limit }} now={NOW} />)

    expect(path('previous')).toMatch(/^M[^L]+H[^L]+V/)
    expect(path('previous')).toBe(path('limit'))
  })

  it('AC-23 못 따라간 동안의 면 위에, 그 면의 빨간 테두리 아래에 그린다', () => {
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, picked, previous: limit }} now={NOW} />)

    expect(linesIn()).toEqual(['limit', 'behind', 'previous', 'behind-edge', 'upcoming', 'traffic', 'incoming', 'response'])
    expect(path('behind-edge')).toBe(path('behind'))
  })

  it('AC-23 큐면 앞 시험의 쌓인 것을 큐의 눈금으로, 곧게 이어 그린다', () => {
    const waiting = [[0, 0], [150, 50]] as const
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, picked: { kind: 'queue', waiting, max: 50 }, previous: waiting }} now={NOW} />)

    expect(linesIn()).toEqual(['previous', 'upcoming', 'traffic', 'waiting', 'response'])
    expect(path('previous')).toBe(path('waiting'))
  })

  it('AC-26 앞 시험을 받지 않으면 선이 없다', () => {
    render(<Graph label="시간 그래프" data={{ ...TRAFFIC_ONLY, picked }} now={NOW} />)

    expect(linesIn()).toEqual(['limit', 'behind', 'upcoming', 'traffic', 'incoming', 'response'])
  })
})

describe('SPEC-008 띠 머리의 못 따라간 동안', () => {
  const strip = (behindTime?: BehindTime | null, open = true) => (
    <GraphStrip open={open} onToggle={() => undefined} legend={[{ line: 'previous', label: '앞 시험' }]} behindTime={behindTime}>그래프</GraphStrip>
  )

  it('AC-24 받은 길이를 범례 뒤에 적고, 접혀도 남는다', () => {
    const { rerender } = render(strip({ now: 105, previous: 180 }))
    const text = screen.getByText('못 따라간 동안 1:45 · 앞 시험 3:00')

    expect(screen.getByRole('list', { name: '범례' }).compareDocumentPosition(text)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    rerender(strip({ now: 105, previous: 180 }, false))
    expect(screen.getByText('못 따라간 동안 1:45 · 앞 시험 3:00')).toBeInTheDocument()
  })

  it('AC-24 고른 요소가 없으면(받지 않으면) 글자가 없다', () => {
    const { rerender } = render(strip())
    expect(screen.queryByText(/못 따라간 동안/)).not.toBeInTheDocument()

    rerender(strip(null))
    expect(screen.queryByText(/못 따라간 동안/)).not.toBeInTheDocument()
  })
})
