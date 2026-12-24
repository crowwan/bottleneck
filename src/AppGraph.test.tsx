// SPEC-014 그래프 나누기(#307, 값의 규칙은 SPEC-005 · 006 · 008): 시험 전체는 그래프 판에, 고른 요소는 카드에. 앱에서 여닫고 고른 것에 따라 바뀌는 것과 포인터 값.
// 그릴 값의 규칙은 src/graph/graphView.test.ts, 이름표의 실제 자리는 e2e/graph.spec.ts 가 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import type { SimElement } from './sim/architecture'
import { exampleById, type ExampleId } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { graphButton, openGraph, openGroup, openTraffic, queryCard } from './test/frame'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

// 넓은 화면은 그래프 판을 펼쳐 둔다(open). change 는 예시의 요소를 바꾼다
function renderApp(id: ExampleId = 'autoscaleApi', { wide = true, open = wide, change = (element) => element }: { wide?: boolean; open?: boolean; change?: (element: SimElement) => SimElement } = {}): ManualFrames {
  const document = documentFromExample(exampleById(id))
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...document, architecture: { ...document.architecture, elements: document.architecture.elements.map(change) } }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  fireEvent.click(screen.getByRole('radio', { name: '16배' }))
  if (open) openGraph()
  return frames
}

// 16배로 계산의 시각 seconds 초(0.6 의 배수로 올림)가 지나게 한다. 한 프레임 37.5ms = 12걸음(상한)
function runFor(frames: ManualFrames, seconds: number): void {
  act(() => {
    frames.advance(0)
    for (let frame = 0; frame < Math.ceil(seconds / 0.6); frame += 1) frames.advance(37.5)
  })
}

function pick(name: string): void {
  fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: new RegExp(`^${name},`) }))
}

// 시험 전체의 그래프: 넓은 화면은 그래프 판, 좁은 화면은 그래프 띠
function overview(): HTMLElement {
  return screen.getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })
}

// 고른 요소의 그래프(카드의 "그래프" 구역). 없으면 null
function queryElementGraph(): HTMLElement | null {
  const card = queryCard()
  const section = card && within(card).queryByRole('group', { name: '그래프' })
  return section && within(section).getByRole('img')
}

function elementGraph(): HTMLElement {
  const graph = queryElementGraph()
  if (graph === null) throw new Error('카드에 그래프가 없다')
  return graph
}

// 선에는 역할도 글자도 없어 어느 선인지(data-line)로 찾는다. 칸에 그려진 선
function linesIn(graph: HTMLElement): Array<string | undefined> {
  return [...graph.querySelectorAll<SVGPathElement>('.graph-lane [data-line]')].map((path) => path.dataset.line)
}

const OVERVIEW_LINES = ['upcoming', 'traffic', 'response']

function pathOf(line: string, graph = elementGraph()): string {
  return graph.querySelector(`.graph-lane [data-line="${line}"]`)?.getAttribute('d') ?? ''
}

// 선이 시작하는 시각(초). 축은 0:00~5:00 이고 그림의 폭이 1000 이다
function startOf(line: string, graph = elementGraph()): number {
  return Math.round((Number(/^M([\d.]+)/.exec(pathOf(line, graph))?.[1]) / 1000) * 300)
}

function marker(kind: 'now' | 'pointer', graph = elementGraph()): HTMLElement | null {
  return graph.querySelector<HTMLElement>(`[data-marker="${kind}"]`)
}

// 보이는 선의 이름: 그래프 판은 지금 이름표에, 카드의 요소 그래프는 그래프 바로 위의 줄에 있다
function namesIn(graph: HTMLElement): Array<string | null> {
  const places = [graph.previousElementSibling, marker('now', graph)]
  return places.flatMap((place) => [...(place?.querySelectorAll('.graph-label-line') ?? [])].map((line) => line.textContent))
}

// jsdom 에는 배치가 없어 그래프의 폭(축 5분 = 300px)을 넣어 준다
function pointAt(seconds: number, graph = elementGraph()): void {
  vi.spyOn(graph, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 150))
  fireEvent.pointerMove(graph, { clientX: seconds })
}

// 요소 그래프 아래의 한 줄
function behindTime(): string | null {
  return within(screen.getByRole('region', { name: '고른 것' })).queryByText(/^못 따라간 동안 /)?.textContent?.replaceAll('\u00a0', ' ') ?? null
}

describe('SPEC-014 그래프 판과 작은 그래프', () => {
  const queryGraphSheet = () => screen.queryByRole('region', { name: '그래프' })

  it('AC-20 처음에는 판이 접혀 있고 조작 조각에 작은 그래프가 있다. 작은 그래프를 누르거나 G 를 누르면 펼쳐지고, 다시 하면 접힌다', () => {
    renderApp('autoscaleApi', { open: false })
    const button = within(screen.getByRole('region', { name: '조작' })).getByRole('button', { name: '그래프' })
    const ways = [() => fireEvent.click(button), () => fireEvent.keyDown(document.body, { code: 'KeyG', key: 'g' })]
    expect(queryGraphSheet()).not.toBeInTheDocument()

    for (const toggle of ways) {
      toggle()
      expect(button).toHaveAttribute('aria-expanded', 'true')
      expect(queryGraphSheet()).toHaveAttribute('id', button.getAttribute('aria-controls'))
      expect(within(screen.getByRole('region', { name: '그래프' })).getByRole('img')).toBe(overview())
      toggle()
      expect(button).toHaveAttribute('aria-expanded', 'false')
      expect(queryGraphSheet()).not.toBeInTheDocument()
    }
  })

  it('AC-21 판에는 트래픽 · 올 모양 · 응답 시간이 있고, 요소 · 큐 · 클러스터 · 여럿을 고르거나 풀어도 선과 이름표가 그대로다', () => {
    const frames = renderApp('asyncQueue')
    runFor(frames, 90)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    expect(linesIn(overview())).toEqual(expect.arrayContaining(OVERVIEW_LINES))
    const before = overview().innerHTML

    for (const name of ['API 서버', '큐', '작업 처리']) {
      pick(name)
      expect(queryElementGraph()).not.toBeNull()
      expect(overview().innerHTML).toBe(before)
    }
    fireEvent.click(screen.getByRole('button', { name: /^EKS 클러스터/ }))
    expect(overview().innerHTML).toBe(before)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(queryCard()).toBeNull()
    expect(overview().innerHTML).toBe(before)
  })

  it('AC-24 작은 그래프의 빨간 줄이 판의 응답 시간 선의 빨간 구간과 같은 동안이다', () => {
    const frames = renderApp()
    const downs = () => [...graphButton().querySelectorAll('[data-line="down"]')].map((path) => path.getAttribute('d') ?? '')
    runFor(frames, 40)
    expect(downs()).toEqual([])

    runFor(frames, 260)
    const [, from, to] = /^M(\d+) 50H(\d+)$/.exec(downs().join()) ?? []
    const down = pathOf('response-down', overview())
    const xs = [...down.matchAll(/[ML]([\d.]+) /g)].map(([, x]) => Math.round(Number(x)))
    expect(Number(from)).toBeGreaterThan(180) // 1:00 에 뛴 뒤
    expect([Number(from), Number(to)]).toEqual([xs[0], xs.at(-1)])
  })

  it('AC-34 판과 카드의 그래프에 범례 줄이 없고, 선의 이름이 지금 이름표에 있다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    pick('API 서버')

    expect(screen.queryByRole('list', { name: '범례' })).not.toBeInTheDocument()
    expect(namesIn(overview())).toEqual(['트래픽', '올 모양'])
    expect(namesIn(elementGraph())).toEqual(['들어오는 양', '처리 한도'])
  })
})

describe('SPEC-014 요소 그래프 — 고른 요소의 선(SPEC-005)', () => {
  it('AC-22 컴퓨트를 고르면 카드에 들어오는 양·처리 한도·못 따라간 동안이 그려지고, 풀면 카드째 사라진다. 그래프 판을 접어도 있다', () => {
    const frames = renderApp('autoscaleApi', { open: false })
    runFor(frames, 80.4)
    expect(queryElementGraph()).toBeNull()

    pick('API 서버')
    expect(linesIn(elementGraph())).toEqual(['limit', 'behind', 'incoming'])
    expect(elementGraph()).toHaveAccessibleName('시간에 따른 들어오는 양과 처리 한도')

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(queryCard()).toBeNull()
  })

  it('AC-22 넘은 적이 없으면 못 따라간 동안의 면이 없다', () => {
    const frames = renderApp()
    runFor(frames, 80.4)
    pick('DB')

    expect(linesIn(elementGraph())).toEqual(['limit', 'incoming'])
    pointAt(80)
    expect(marker('pointer')).toHaveTextContent('처리 한도 1,600')
  })

  it('처리 한도가 없는 요소를 고르면 들어오는 양만 있고 이름표에도 처리 한도가 없으며, 못 따라간 동안의 길이도 없다', () => {
    // 한 건에 걸리는 시간이 0 이면 처리 한도가 없다
    const frames = renderApp('autoscaleApi', {
      change: (element) => (element.kind === 'db' ? { ...element, settings: { ...element.settings, workTime: 0 } } : element),
    })
    runFor(frames, 6)
    pick('DB')

    expect(namesIn(elementGraph())).toEqual(['들어오는 양'])
    expect(pathOf('incoming')).toMatch(/^M.+/)
    expect(pathOf('limit')).toBe('')
    expect(elementGraph()).toHaveAccessibleName('시간에 따른 들어오는 양')
    expect(behindTime()).toBeNull()
  })

  it('AC-22 큐를 고르면 쌓인 것의 선이 있고, 포인터를 올리면 "쌓임 N" 이다', () => {
    const frames = renderApp('asyncQueue')
    runFor(frames, 6)
    pick('큐')

    expect(linesIn(elementGraph())).toEqual(['waiting'])
    expect(namesIn(elementGraph())).toEqual(['쌓임'])
    expect(behindTime()).toBeNull()
    pointAt(5)
    expect(marker('pointer')?.textContent).toMatch(/^0:05쌓임 [\d,]+$/)
  })

  it('AC-22 발생원 · 연결 · 요소 여럿 · 클러스터의 카드에는 그래프가 없다', () => {
    const frames = renderApp()
    runFor(frames, 6)
    pick('사용자')
    expect(screen.getByRole('textbox', { name: '이름' })).toHaveValue('사용자')
    expect(queryElementGraph()).toBeNull()

    fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('img', { name: /^호출: API 서버에서 DB까지/ }))
    expect(screen.getByRole('heading', { name: 'API 서버에서 DB까지' })).toBeInTheDocument()
    expect(queryElementGraph()).toBeNull()

    pick('API 서버')
    fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: /^DB,/ }), { shiftKey: true })
    expect(screen.getByRole('heading', { name: '요소 2개' })).toBeInTheDocument()
    expect(queryElementGraph()).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /^EKS 클러스터/ }))
    expect(screen.getByRole('heading', { name: 'EKS 클러스터' })).toBeInTheDocument()
    expect(queryElementGraph()).toBeNull()
  })

  it('AC-22 멈춘 채 고른 요소를 바꾸면 새 요소의 지난 선이 처음 시각(0:01)부터 그려진다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    pick('API 서버')
    const before = pathOf('incoming')
    expect(startOf('incoming')).toBe(1)

    pick('DB')
    expect(pathOf('incoming')).not.toBe(before)
    expect(startOf('incoming')).toBe(1)
    expect(startOf('limit')).toBe(1)
  })

  it('AC-24 도는 중에 모양을 바꿔도 고른 요소의 지난 선은 그대로이고 올 모양만 바뀐다', () => {
    const frames = renderApp()
    runFor(frames, 30)
    pick('API 서버')
    // 꼭대기가 그대로라 눈금도 그대로다: 지난 선은 경로까지 같다
    const pastLines = () => [pathOf('traffic', overview()), pathOf('incoming'), pathOf('limit')]
    const past = pastLines()
    for (const path of past) expect(path).toMatch(/^M.+/)
    const upcoming = pathOf('upcoming', overview())

    fireEvent.change(within(openTraffic()).getByRole('combobox', { name: '사용자 모양' }), { target: { value: 'step' } })
    expect(pathOf('upcoming', overview())).not.toBe(upcoming)
    expect(pastLines()).toEqual(past)
  })

  it('AC-27 요소를 지우면 그래프가 사라지고, 되돌려 다시 골라도 지우기 전과 지운 동안의 점은 없다', () => {
    const frames = renderApp()
    runFor(frames, 30)
    pick('DB')
    expect(startOf('incoming')).toBe(1)

    fireEvent.keyDown(document.body, { key: 'Delete' })
    expect(queryElementGraph()).toBeNull()

    runFor(frames, 12)
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(queryElementGraph()).toBeNull()
    runFor(frames, 6)
    pick('DB')
    expect(startOf('incoming')).toBeGreaterThanOrEqual(42)
    expect(startOf('traffic', overview())).toBe(1)
  })

  it('AC-27 멈춘 채 지웠다 바로 되돌려도 지우기 전의 점은 없다', () => {
    const frames = renderApp()
    runFor(frames, 30)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    pick('DB')
    fireEvent.keyDown(document.body, { key: 'Delete' })
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    pick('DB')

    expect(pathOf('incoming')).toBe('')
    expect(startOf('traffic', overview())).toBe(1)
  })
})

describe('SPEC-014 두 그래프의 포인터 값(SPEC-005)', () => {
  it('AC-25 요소 그래프에 올리면 그 시각의 고른 요소 값이 뜨고, 지나지 않은 시각은 "—", 벗어나면 사라진다. 판의 그래프는 그대로다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    pick('API 서버')
    expect(marker('pointer')).toBeNull()

    pointAt(30)
    expect(marker('pointer')?.textContent).toBe('0:30들어오는 양 초당 150처리 한도 300 · 파드 3')
    expect(marker('pointer', overview())).toBeNull()
    pointAt(270)
    expect(marker('pointer')?.textContent).toBe('4:30들어오는 양 —')

    fireEvent.pointerLeave(elementGraph())
    expect(marker('pointer')).toBeNull()
    expect(marker('now')).not.toBeNull()
  })

  it('AC-25 판에 올리면 그 시각의 트래픽과 응답 시간이, 지나지 않은 시각은 올 모양의 값만 뜬다. 요소를 골라도 같다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    pick('API 서버')

    pointAt(30, overview())
    expect(marker('pointer', overview())?.textContent).toBe('0:30트래픽 초당 150응답 80ms')
    expect(marker('pointer')).toBeNull()
    pointAt(270, overview())
    expect(marker('pointer', overview())?.textContent).toBe('4:30올 모양 초당 150')
    fireEvent.pointerLeave(overview())
    expect(marker('pointer', overview())).toBeNull()
  })

  it('가만히 올려 둔 자리의 시각이 지나면 올 모양의 값에서 그때의 값으로 바뀐다', () => {
    const frames = renderApp()
    runFor(frames, 30)
    pointAt(40, overview())
    expect(marker('pointer', overview())?.textContent).toBe('0:40올 모양 초당 150')

    runFor(frames, 12)
    expect(marker('pointer', overview())?.textContent).toBe('0:40트래픽 초당 150응답 80ms')
  })

  it('좁은 화면은 전과 같다: 띠에 범례가 있고, 고르기가 없어 트래픽과 올 모양만 있으며, 이름표에는 값만 있다', () => {
    const frames = renderApp('autoscaleApi', { wide: false })
    openGraph()
    runFor(frames, 30)
    pick('API 서버')
    expect(linesIn(overview())).toEqual(OVERVIEW_LINES)
    expect(within(screen.getByRole('list', { name: '범례' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['트래픽', '올 모양'])
    expect(marker('now', overview())?.textContent).toBe('0:30초당 150응답 80ms')

    pointAt(20, overview())
    expect(marker('pointer', overview())?.textContent).toBe('0:20초당 150응답 80ms')
  })
})

// 노드가 뜬 시각에는 역할이 없어(그림 하나) 클래스로 찾는다. 자리는 축의 비율이다
function nodeUps(): Array<[label: string | null, left: string]> {
  return [...elementGraph().querySelectorAll<HTMLElement>('.graph-node-up')].map((up) => [up.textContent, up.style.left])
}

describe('SPEC-006 요소 그래프 — 파드·자리 없음과 노드가 뜬 시각', () => {
  function clusterSummary(): string | null {
    return screen.getByRole('img', { name: /^EKS 클러스터\./ }).getAttribute('aria-label')
  }

  it('AC-28 EKS 를 고르면 자리 없는 파드가 있던 시각의 포인터 값에만 "Pending N" 이 붙는다. 지금 이름표에는 수가 없다(SPEC-014 로 바뀜)', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 286.8)
    const pointed = (at: number) => {
      pointAt(at)
      return marker('pointer')?.textContent
    }
    expect(pointed(80)).toBe('1:20들어오는 양 초당 600처리 한도 300 · 파드 3+1Pending 3')
    expect(pointed(120)).toBe('2:00들어오는 양 초당 600처리 한도 400 · 파드 4Pending 5')
    expect(pointed(286)).toBe('4:46들어오는 양 초당 150처리 한도 900 · 파드 9')
    fireEvent.pointerLeave(elementGraph())
    expect(marker('now')?.textContent).toBe('4:47')
    expect(namesIn(elementGraph())).toEqual(['들어오는 양', '처리 한도'])
  })

  it('AC-28 Lambda 를 고르면 "개수 N" 이고 노드가 뜬 시각이 없다', () => {
    const frames = renderApp('asyncQueue')
    runFor(frames, 6)
    pick('작업 처리')

    pointAt(5)
    expect(marker('pointer')).toHaveTextContent(/처리 한도 [\d,]+ · 개수 \d+$/)
    expect(nodeUps()).toEqual([])
  })

  it('AC-29 노드가 뜬 시각마다 선과 "노드 N"(앞의 글자와 겹치면 선만)이 생기고 처음부터 있던 노드 1 은 없다. 다른 것을 고르거나 처음부터를 누르면 사라진다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 133.8)
    expect(nodeUps()).toEqual([])
    runFor(frames, 166.2)
    // 노드 3 은 15초 뒤라 글자가 노드 2 와 겹쳐 선만 있다
    const all = [['노드 2', '45%'], ['', '50%']]
    expect(nodeUps()).toEqual(all)

    pick('DB')
    expect(nodeUps()).toEqual([])
    pick('API 서버')
    expect(nodeUps()).toEqual(all)
    fireEvent.click(screen.getByRole('button', { name: '처음부터' }))
    expect(nodeUps()).toEqual([])
  })

  it('AC-30 포인터를 올리면 그 시각의 파드·자리 없음이 뜨고, 클러스터 칸은 지금의 모습 그대로다', () => {
    const frames = renderApp()
    pick('API 서버')
    openGroup('클러스터')
    runFor(frames, 144) // 2:24
    const before = clusterSummary()
    expect(before).toBe('EKS 클러스터. 노드 2, 뜨는 중 1. CPU 93%, 메모리 54%. API 서버 파드 Running 4, ContainerCreating 4, Pending 1')

    pointAt(120)
    expect(marker('pointer')).toHaveTextContent('2:00들어오는 양 초당 600처리 한도 400 · 파드 4Pending 5')
    expect(clusterSummary()).toBe(before)
    pointAt(30)
    expect(marker('pointer')).toHaveTextContent('0:30들어오는 양 초당 150처리 한도 300 · 파드 3')
    expect(clusterSummary()).toBe(before)
  })
})

describe('SPEC-014 요소 그래프 — 앞 시험과 견주어 보기(SPEC-008)', () => {
  const NAMES = ['들어오는 양', '처리 한도']

  function restart(): void {
    fireEvent.click(screen.getByRole('button', { name: '처음부터' }))
  }

  it('AC-23 10초 넘게 돌린 뒤 처음부터를 누르고 요소를 고르면 앞 시험의 처리 한도 선과 이름표의 "앞 시험"이 있다. 풀면 없다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    pick('API 서버')
    // 꼭대기가 없어진 만큼 눈금이 줄어 높이는 다르다. 한도가 바뀐 시각(가로 자리)이 같다
    const timesOf = (line: string) => [...pathOf(line).matchAll(/[MH]([\d.]+)/g)].map(([, x]) => x)
    const limit = timesOf('limit')
    expect(limit).toHaveLength(90)
    expect(namesIn(elementGraph())).toEqual(NAMES)

    restart()
    expect(timesOf('previous')).toEqual(limit)
    runFor(frames, 3)
    expect(namesIn(elementGraph())).toEqual([...NAMES, '앞 시험'])

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(queryCard()).toBeNull()
    expect(linesIn(overview())).toEqual(OVERVIEW_LINES)
  })

  it('AC-23 카드의 그래프 아래에 못 따라간 동안이 도는 대로 늘고, 처음부터 뒤에는 앞 시험의 길이가 붙는다. 그래프 판을 접어도 보인다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 30)
    expect(behindTime()).toBe('못 따라간 동안 없음')
    runFor(frames, 60) // 1:00 에 뛰어 30초째
    expect(behindTime()).toBe('못 따라간 동안 30초')

    restart()
    expect(behindTime()).toBe('못 따라간 동안 없음 · 앞 시험 30초')
    fireEvent.click(graphButton())
    runFor(frames, 75)
    expect(behindTime()).toBe('못 따라간 동안 15초 · 앞 시험 30초')
  })

  it('AC-25 10초가 안 되어 다시 시작하면 앞 시험이 바뀌지 않는다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 9)
    restart()
    expect(pathOf('previous')).toBe('')

    runFor(frames, 90)
    restart()
    const previous = pathOf('previous')
    runFor(frames, 9)
    restart()
    expect(pathOf('previous')).toBe(previous)
    expect(behindTime()).toBe('못 따라간 동안 없음 · 앞 시험 30초')
  })

  it('AC-26 다른 것을 열면 앞 시험이 없다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    restart()
    pick('API 서버')
    runFor(frames, 3)
    expect(namesIn(elementGraph())).toContain('앞 시험')

    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /^자동 확장하는 API/ }))
    fireEvent.click(screen.getByRole('button', { name: 'API 서버 + DB' }))
    runFor(frames, 6)
    pick('API 서버')
    expect(namesIn(elementGraph())).toEqual(NAMES)
    expect(linesIn(elementGraph())).not.toContain('previous')
    expect(behindTime()).toBe('못 따라간 동안 없음')
  })

  it('AC-26 앞 시험에 없던 요소를 고르면 점선도 앞 시험의 길이도 없다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    restart()
    fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: /컴퓨트/ }))
    runFor(frames, 6)

    expect(namesIn(elementGraph())).toEqual(NAMES)
    expect(linesIn(elementGraph())).not.toContain('previous')
    expect(behindTime()).toBe('못 따라간 동안 없음')
  })

  it('AC-27 포인터 값과 클러스터 칸은 앞 시험이 있어도 없을 때와 같다', () => {
    const frames = renderApp()
    pick('API 서버')
    openGroup('클러스터')
    const seen = () => {
      runFor(frames, 30)
      return [30, 20, 150].map((at) => {
        pointAt(at)
        return marker('pointer')?.textContent
      }).concat(screen.getByRole('img', { name: /^EKS 클러스터\./ }).getAttribute('aria-label') ?? '')
    }
    const first = seen()
    runFor(frames, 210) // 파드와 노드가 는 뒤
    const grown = screen.getByRole('img', { name: /^EKS 클러스터\./ }).getAttribute('aria-label')
    expect(grown).not.toBe(first.at(-1))

    restart()
    expect(pathOf('previous')).not.toBe('')
    expect(seen()).toEqual(first)
  })
})
