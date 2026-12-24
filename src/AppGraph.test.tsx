// SPEC-005 그래프 띠(#117): 앱에서 고른 것에 따라 그래프의 선·이름표·범례가 바뀌는 것과 포인터 값.
// 그릴 값의 규칙은 src/graph/graphView.test.ts, 이름표의 실제 자리는 e2e/graph.spec.ts 가 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'
import type { SimElement } from './sim/architecture'
import { exampleById, type ExampleId } from './sim/examples'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { openGraph, openGroup, openTraffic } from './test/frame'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const TRAFFIC_LEGEND = ['트래픽', '올 모양']

// change 는 예시의 요소를 바꾼다
function renderApp(id: ExampleId = 'autoscaleApi', { wide = true, change = (element) => element }: { wide?: boolean; change?: (element: SimElement) => SimElement } = {}): ManualFrames {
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
  if (wide) openGraph()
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

function graph(): HTMLElement {
  return screen.getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })
}

function legend(): Array<string | null> {
  return within(screen.getByRole('list', { name: '범례' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent)
}

// 선에는 역할도 글자도 없어 어느 선인지(data-line)로 찾는다. 위 칸에 그려진 선
function linesInRate(): Array<string | undefined> {
  return [...graph().querySelectorAll<SVGPathElement>('[data-lane="rate"] [data-line]')].map((path) => path.dataset.line)
}

function pathOf(line: string): string {
  return graph().querySelector(`[data-line="${line}"]`)?.getAttribute('d') ?? ''
}

// 선이 시작하는 시각(초). 축은 0:00~5:00 이고 그림의 폭이 1000 이다
function startOf(line: string): number {
  return Math.round((Number(/^M([\d.]+)/.exec(pathOf(line))?.[1]) / 1000) * 300)
}

function marker(kind: 'now' | 'pointer'): HTMLElement | null {
  return graph().querySelector<HTMLElement>(`[data-marker="${kind}"]`)
}

// jsdom 에는 배치가 없어 그래프의 폭(축 5분 = 300px)을 넣어 준다
function pointAt(seconds: number): void {
  vi.spyOn(graph(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 150))
  fireEvent.pointerMove(graph(), { clientX: seconds })
}

describe('SPEC-005 그래프 띠 — 고른 요소의 선', () => {
  it('AC-19 AC-20 컴퓨트를 고르면 들어오는 양·처리 한도·못 따라간 동안과 "처리 한도 N · 파드 N+M" 이 보이고, 풀면 사라진다', () => {
    const frames = renderApp()
    runFor(frames, 80.4)
    expect(linesInRate()).toEqual(['upcoming', 'traffic'])
    expect(legend()).toEqual(TRAFFIC_LEGEND)

    pick('API 서버')
    expect(linesInRate()).toEqual(['limit', 'behind', 'upcoming', 'traffic', 'incoming'])
    expect(legend()).toEqual([...TRAFFIC_LEGEND, '들어오는 양', '처리 한도', '못 따라간 동안'])
    expect(within(graph()).getByText('초당 600')).toBeInTheDocument()
    expect(within(graph()).getByText('처리 한도 300 · 파드 3+1')).toBeInTheDocument()

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(linesInRate()).toEqual(['upcoming', 'traffic'])
    expect(legend()).toEqual(TRAFFIC_LEGEND)
  })

  it('AC-19 컴퓨트가 아니면 개수가 없고, 넘은 적이 없으면 못 따라간 동안의 면도 없다', () => {
    const frames = renderApp()
    runFor(frames, 80.4)
    pick('DB')

    expect(linesInRate()).toEqual(['limit', 'upcoming', 'traffic', 'incoming'])
    expect(within(graph()).getByText('처리 한도 1,600')).toBeInTheDocument()
  })

  it('처리 한도가 없는 요소를 고르면 들어오는 양만 있고 범례에도 처리 한도가 없다', () => {
    // 한 건에 걸리는 시간이 0 이면 처리 한도가 없다
    const frames = renderApp('autoscaleApi', {
      change: (element) => (element.kind === 'db' ? { ...element, settings: { ...element.settings, workTime: 0 } } : element),
    })
    runFor(frames, 6)
    pick('DB')

    expect(legend()).toEqual([...TRAFFIC_LEGEND, '들어오는 양'])
    expect(pathOf('incoming')).toMatch(/^M.+/)
    expect(pathOf('limit')).toBe('')
    expect(marker('now')?.textContent).toMatch(/^0:06초당 150응답/)
  })

  it('AC-21 큐를 고르면 쌓인 것의 선과 "쌓임 N" 이 보인다', () => {
    const frames = renderApp('asyncQueue')
    runFor(frames, 6)
    pick('큐')

    expect(linesInRate()).toEqual(['upcoming', 'traffic', 'waiting'])
    expect(legend()).toEqual([...TRAFFIC_LEGEND, '쌓인 것'])
    expect(within(graph()).getByText(/^쌓임 [\d,]+$/)).toBeInTheDocument()
  })

  it('발생원이나 연결을 고르면 더 그리지 않는다', () => {
    const frames = renderApp()
    runFor(frames, 6)
    pick('사용자')
    expect(screen.getByRole('textbox', { name: '이름' })).toHaveValue('사용자')
    expect(linesInRate()).toEqual(['upcoming', 'traffic'])

    fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('img', { name: /^호출: API 서버에서 DB까지/ }))
    expect(screen.getByRole('heading', { name: 'API 서버에서 DB까지' })).toBeInTheDocument()
    expect(linesInRate()).toEqual(['upcoming', 'traffic'])
    expect(legend()).toEqual(TRAFFIC_LEGEND)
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
    const past = ['traffic', 'incoming', 'limit'].map(pathOf)
    for (const path of past) expect(path).toMatch(/^M.+/)
    const upcoming = pathOf('upcoming')

    fireEvent.change(within(openTraffic()).getByRole('combobox', { name: '사용자 모양' }), { target: { value: 'step' } })
    expect(pathOf('upcoming')).not.toBe(upcoming)
    expect(['traffic', 'incoming', 'limit'].map(pathOf)).toEqual(past)
  })

  it('AC-27 요소를 지우면 선이 사라지고, 되돌려 다시 골라도 지우기 전과 지운 동안의 점은 없다', () => {
    const frames = renderApp()
    runFor(frames, 30)
    pick('DB')
    expect(startOf('incoming')).toBe(1)

    fireEvent.keyDown(document.body, { key: 'Delete' })
    expect(linesInRate()).toEqual(['upcoming', 'traffic'])
    expect(legend()).toEqual(TRAFFIC_LEGEND)

    runFor(frames, 12)
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(linesInRate()).toEqual(['upcoming', 'traffic'])
    runFor(frames, 6)
    pick('DB')
    expect(startOf('incoming')).toBeGreaterThanOrEqual(42)
    expect(startOf('traffic')).toBe(1)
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
    expect(startOf('traffic')).toBe(1)
  })
})

describe('SPEC-005 그래프 띠 — 포인터 값', () => {
  it('AC-25 올리면 그 시각의 고른 요소 값이 뜨고, 지나지 않은 시각은 올 모양의 값만, 벗어나면 사라진다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    pick('API 서버')
    expect(marker('pointer')).toBeNull()

    pointAt(30)
    expect(marker('pointer')).toHaveTextContent('0:30초당 150처리 한도 300 · 파드 3응답 80ms')
    pointAt(270)
    expect(marker('pointer')?.textContent).toBe('4:30초당 150')

    fireEvent.pointerLeave(graph())
    expect(marker('pointer')).toBeNull()
    expect(marker('now')).not.toBeNull()
  })

  it('가만히 올려 둔 자리의 시각이 지나면 올 모양의 값에서 그때의 값으로 바뀐다', () => {
    const frames = renderApp()
    runFor(frames, 30)
    pointAt(40)
    expect(marker('pointer')?.textContent).toBe('0:40초당 150')

    runFor(frames, 12)
    expect(marker('pointer')?.textContent).toBe('0:40초당 150응답 80ms')
  })

  it('좁은 화면에서는 고르기가 없어 트래픽과 올 모양만 있고, 포인터 값은 뜬다', () => {
    const frames = renderApp('autoscaleApi', { wide: false })
    fireEvent.click(screen.getByRole('button', { name: '그래프' }))
    runFor(frames, 30)
    pick('API 서버')
    expect(linesInRate()).toEqual(['upcoming', 'traffic'])
    expect(legend()).toEqual(TRAFFIC_LEGEND)

    pointAt(20)
    expect(marker('pointer')).toHaveTextContent('0:20초당 150응답 80ms')
  })
})

// 노드가 뜬 시각에는 역할이 없어(그림 하나) 클래스로 찾는다. 자리는 축의 비율이다
function nodeUps(): Array<[label: string | null, left: string]> {
  return [...graph().querySelectorAll<HTMLElement>('.graph-node-up')].map((up) => [up.textContent, up.style.left])
}

describe('SPEC-006 그래프 띠 — 파드·자리 없음과 노드가 뜬 시각', () => {
  function clusterSummary(): string | null {
    return screen.getByRole('img', { name: /^EKS 클러스터\./ }).getAttribute('aria-label')
  }

  it('AC-28 EKS 를 고르면 "파드 N+M" 이고, 자리 없는 파드가 있는 동안 "Pending N" 이 붙었다가 없어지면 사라진다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 80.4)
    expect(marker('now')).toHaveTextContent('초당 600처리 한도 300 · 파드 3+1Pending 3응답')
    runFor(frames, 39.6) // 2:00
    expect(marker('now')).toHaveTextContent('초당 600처리 한도 400 · 파드 4Pending 5응답')
    runFor(frames, 167.4) // 4:47
    expect(marker('now')).toHaveTextContent('초당 150처리 한도 900 · 파드 9응답')
  })

  it('AC-28 Lambda 를 고르면 "개수 N" 이고 노드가 뜬 시각이 없다', () => {
    const frames = renderApp('asyncQueue')
    runFor(frames, 6)
    pick('작업 처리')

    expect(marker('now')).toHaveTextContent(/처리 한도 [\d,]+ · 개수 \d+/)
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

  it('SPEC-010 AC-31 클러스터를 고르면 범례와 이름표는 고른 것이 없을 때와 같고 노드가 뜬 시각이 더해진다. 풀면 사라진다', () => {
    const frames = renderApp()
    runFor(frames, 300)
    const nothing = { lines: linesInRate(), legend: legend(), marker: marker('now')?.textContent }
    expect(nodeUps()).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: /^EKS 클러스터/ }))
    expect({ lines: linesInRate(), legend: legend(), marker: marker('now')?.textContent }).toEqual(nothing)
    expect(nodeUps()).toEqual([['노드 2', '45%'], ['', '50%']])

    fireEvent.keyDown(document.body, { key: 'Escape' })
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
    expect(marker('pointer')).toHaveTextContent('2:00초당 600처리 한도 400 · 파드 4Pending 5응답')
    expect(clusterSummary()).toBe(before)
    pointAt(30)
    expect(marker('pointer')).toHaveTextContent('0:30초당 150처리 한도 300 · 파드 3응답')
    expect(clusterSummary()).toBe(before)
  })
})

describe('SPEC-008 그래프 띠 — 앞 시험과 견주어 보기', () => {
  const PICKED_LEGEND = [...TRAFFIC_LEGEND, '들어오는 양', '처리 한도', '못 따라간 동안']

  function restart(): void {
    fireEvent.click(screen.getByRole('button', { name: '처음부터' }))
  }

  function behindTime(): string | null {
    return within(screen.getByRole('region', { name: '그래프' })).queryByText(/^못 따라간 동안 /)?.textContent ?? null
  }

  it('AC-23 10초 넘게 돌린 뒤 처음부터를 누르고 요소를 고르면 앞 시험의 처리 한도 선과 범례의 "앞 시험"이 있다. 고르지 않으면 없다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    pick('API 서버')
    const limit = pathOf('limit')
    expect(legend()).toEqual(PICKED_LEGEND)

    restart()
    expect(pathOf('previous')).toBe(limit)
    expect(legend()).toEqual([...PICKED_LEGEND, '앞 시험'])

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(linesInRate()).not.toContain('previous')
    expect(legend()).toEqual(TRAFFIC_LEGEND)
    expect(behindTime()).toBeNull()
  })

  it('AC-24 띠의 머리에 못 따라간 동안이 도는 대로 늘고, 처음부터 뒤에는 앞 시험의 길이가 붙는다. 접어도 보인다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 30)
    expect(behindTime()).toBe('못 따라간 동안 없음')
    runFor(frames, 60) // 1:00 에 뛰어 30초째
    expect(behindTime()).toBe('못 따라간 동안 0:30')

    restart()
    expect(behindTime()).toBe('못 따라간 동안 없음 · 앞 시험 0:30')
    fireEvent.click(screen.getByRole('button', { name: '그래프' }))
    runFor(frames, 75)
    expect(behindTime()).toBe('못 따라간 동안 0:15 · 앞 시험 0:30')
  })

  it('AC-25 10초가 안 되어 다시 시작하면 앞 시험이 바뀌지 않는다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 9)
    restart()
    expect(legend()).toEqual(PICKED_LEGEND)

    runFor(frames, 90)
    restart()
    const previous = pathOf('previous')
    runFor(frames, 9)
    restart()
    expect(pathOf('previous')).toBe(previous)
    expect(behindTime()).toBe('못 따라간 동안 없음 · 앞 시험 0:30')
  })

  it('AC-26 다른 것을 열면 앞 시험이 없다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    restart()
    pick('API 서버')
    expect(legend()).toContain('앞 시험')

    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /^자동 확장하는 API/ }))
    fireEvent.click(screen.getByRole('button', { name: 'API 서버 + DB' }))
    runFor(frames, 6)
    pick('API 서버')
    expect(legend()).toEqual(PICKED_LEGEND)
    expect(linesInRate()).not.toContain('previous')
    expect(behindTime()).toBe('못 따라간 동안 없음')
  })

  it('AC-26 앞 시험에 없던 요소를 고르면 점선도 앞 시험의 길이도 없다', () => {
    const frames = renderApp()
    runFor(frames, 90)
    restart()
    fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: /컴퓨트/ }))
    runFor(frames, 6)

    expect(legend()).toEqual(PICKED_LEGEND)
    expect(linesInRate()).not.toContain('previous')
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
