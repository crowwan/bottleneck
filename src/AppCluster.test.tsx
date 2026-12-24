// SPEC-006 클러스터 칸(#141): 앱에서 고른 것·화면 폭에 따라 카드(좁은 화면은 그래프 띠)에 칸이 생기고 사라지는 것과, 도는 계산을 따라 바뀌는 것.
// 그릴 값의 규칙은 src/cluster/clusterView.test.ts, 실제 자리와 넘침은 e2e/cluster.spec.ts 가 본다
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture, ComputeSettings, SimElement } from './sim/architecture'
import { exampleById, type ExampleId } from './sim/examples'
import { createElement } from './sim/products'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { openGraph, openGroup } from './test/frame'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

type Options = { id?: ExampleId; wide?: boolean; compute?: (settings: ComputeSettings) => ComputeSettings; change?: (architecture: Architecture) => Architecture }

// compute 는 예시의 컴퓨트 설정을, change 는 그 뒤의 아키텍처를 바꾼다
function renderApp({ id = 'autoscaleApi', wide = true, compute = (settings) => settings, change = (architecture) => architecture }: Options = {}): ManualFrames {
  const document = documentFromExample(exampleById(id))
  const elements = document.architecture.elements.map(
    (element): SimElement => (element.kind === 'compute' ? { ...element, settings: compute(element.settings) } : element),
  )
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...document, architecture: change({ ...document.architecture, elements }) }}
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
  return frames
}

function withPodMax(max: number) {
  return (settings: ComputeSettings): ComputeSettings => ({ ...settings, autoscale: settings.autoscale && { ...settings.autoscale, max } })
}

function withNodeMax(max: number) {
  return (architecture: Architecture): Architecture => ({ ...architecture, cluster: { nodes: { ...architecture.cluster.nodes, max } } })
}

// 16배로 계산의 시각 seconds 초(0.6 의 배수로 올림)가 지나게 한다. 한 프레임 37.5ms = 12걸음(상한)
function runFor(frames: ManualFrames, seconds: number): void {
  act(() => {
    frames.advance(0)
    for (let frame = 0; frame < Math.ceil(seconds / 0.6); frame += 1) frames.advance(37.5)
  })
}

// 조건이 될 때까지 0.6초씩. 예시의 값이 바뀌어도 정확한 시각에 기대지 않는다. 5분 시험 안에 되지 않으면 실패
function runUntil(frames: ManualFrames, condition: () => boolean): void {
  act(() => frames.advance(0))
  for (let frame = 0; frame < 500; frame += 1) {
    if (condition()) return
    act(() => frames.advance(37.5))
  }
  throw new Error('5분 안에 그 모습이 되지 않았다')
}

// 고르고, 카드에 묶음 "클러스터"(SPEC-014)가 있으면 펼친다
function pick(name: string): void {
  fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: new RegExp(`^${name},`) }))
  if (within(card()).queryByRole('button', { name: '클러스터' })) openGroup('클러스터')
}

function pickCluster(): void {
  fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('button', { name: /^EKS 클러스터/ }))
  openGroup('클러스터')
}

function card(): HTMLElement {
  return screen.getByRole('region', { name: '고른 것' })
}

function strip(): HTMLElement {
  return screen.getByRole('region', { name: '그래프' })
}

function findCluster(): HTMLElement | null {
  return screen.queryByRole('img', { name: /^EKS 클러스터\. / })
}

function cluster(): HTMLElement {
  return screen.getByRole('img', { name: /^EKS 클러스터\. / })
}

function summary(): string {
  return cluster().getAttribute('aria-label') ?? ''
}

// 상자와 칸에는 역할이 없어(그림 하나) data 속성으로 찾는다. 노드 상자는 영역의 차례(a 의 것 모두, b, c)이고 Pending 이 맨 뒤다
function boxes(): Array<{ box?: string; pods: Array<string | undefined> }> {
  return [...cluster().querySelectorAll<HTMLElement>('[data-box]')].map((box) => ({
    box: box.dataset.box,
    pods: [...box.querySelectorAll<HTMLElement>('[data-pod]')].map((pod) => pod.dataset.pod),
  }))
}

describe('SPEC-006 클러스터 칸 — 앱', () => {
  it('AC-17 EKS 컴퓨트를 고르면 카드의 묶음 안에 칸이 생기고(SPEC-014), 다른 것을 고르거나 풀면 사라진다', () => {
    renderApp()
    expect(findCluster()).toBeNull()

    pick('API 서버')
    expect(card()).toContainElement(cluster())
    for (const other of ['DB', 'ALB', '사용자']) {
      pick(other)
      expect(findCluster()).toBeNull()
      pick('API 서버')
      expect(cluster()).toBeInTheDocument()
    }
    fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('img', { name: /^호출: API 서버에서 DB까지/ }))
    expect(findCluster()).toBeNull()
    pick('API 서버')
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(findCluster()).toBeNull()
  })

  it('AC-17 Lambda 를 고르면 없고, 자동 확장을 끈 EKS 를 고르면 있다', () => {
    renderApp({ id: 'asyncQueue' })
    pick('작업 처리')
    expect(screen.getByRole('textbox', { name: '이름' })).toHaveValue('작업 처리')
    expect(findCluster()).toBeNull()

    pick('API 서버')
    expect(summary()).toBe('EKS 클러스터. 노드 4. CPU 93%, 메모리 54%. API 서버 파드 Running 16')
  })

  it('AC-18 AC-19 AC-21 도는 동안 자리 없음이 쌓이고 노드가 떠 파드가 놓이는 것이 칸에 그대로 보인다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 6)
    expect(boxes()).toEqual([{ box: 'ready', pods: ['running', 'running', 'running'] }])
    expect(cluster().querySelector('[data-down="true"]')).toBeNull()

    runUntil(frames, () => boxes().some(({ box }) => box === 'waiting'))
    expect(boxes().map(({ box }) => box)).toEqual(['ready', 'starting', 'waiting'])
    expect(boxes()[1].pods).toEqual([])
    expect(boxes()[2].pods).toEqual(['waiting', 'waiting', 'waiting'])
    expect(within(cluster()).getByText('Pending 3')).toBeInTheDocument()
    expect(cluster().querySelector('[data-down="true"]')).not.toBeNull()

    runUntil(frames, () => boxes()[1].box === 'ready')
    expect(within(cluster()).getByText('노드 2')).toBeInTheDocument()
    expect(boxes()[1].pods[0]).toBe('starting')
  })

  it('AC-20 파드 최대에 걸리면 "파드 최대", 노드 최대에 걸리면 "노드 최대"가 붙는다', () => {
    const frames = renderApp({ compute: withPodMax(3) })
    pick('API 서버')
    runFor(frames, 6)
    expect(within(cluster()).getByText('파드 3 · 노드 1')).toBeInTheDocument()
    expect(within(cluster()).queryByText('파드 최대')).toBeNull()
    runUntil(frames, () => within(cluster()).queryByText('파드 최대') !== null)
    expect(summary()).toMatch(/\. 파드 최대$/)
  })

  it('AC-20 노드 최대에 걸리면 자리 없음이 쌓인 채 "노드 최대"가 붙는다', () => {
    const frames = renderApp({ change: withNodeMax(1) })
    pick('API 서버')
    runUntil(frames, () => within(cluster()).queryByText('노드 최대') !== null)
    expect(boxes().map(({ box }) => box)).toEqual(['ready', 'waiting'])
  })

  it('SPEC-012 AC-22 빈 노드에도 들어가지 않는 요청량이면 파드가 모두 Pending 이고 "노드보다 큰 파드"가 붙는다. 클러스터를 골라도 같다', () => {
    const frames = renderApp({ compute: (settings) => ({ ...settings, requests: { cpu: 2000, memory: 1024 } }) })
    pick('API 서버')
    runFor(frames, 6)
    for (const choose of [() => pick('API 서버'), pickCluster]) {
      choose()
      expect(within(cluster()).getByText('Pending 3')).toBeInTheDocument()
      expect(within(cluster()).getByText('노드보다 큰 파드')).toBeInTheDocument()
      expect(summary()).toMatch(/\. 노드보다 큰 파드$/)
    }
  })

  it('SPEC-012 AC-14 AC-22 패널에서 요청량을 빈 노드보다 크게 넣으면 패널의 "놓이지 않는다"와 칸의 "노드보다 큰 파드"가 같이 나오고, 되돌리면 같이 사라진다', () => {
    const frames = renderApp()
    pick('API 서버')
    openGroup('요청량')
    const panel = within(screen.getByRole('region', { name: '고른 것' }))
    const shown = () => [panel.queryByText(/에는 놓이지 않는다/) !== null, within(cluster()).queryByText('노드보다 큰 파드') !== null]
    const setCpu = (text: string) => {
      const field = panel.getByRole('textbox', { name: 'requests.cpu' })
      fireEvent.change(field, { target: { value: text } })
      fireEvent.keyDown(field, { key: 'Enter' })
      runFor(frames, 0.6)
    }
    // 경계: 1,930m 이 m7g.large 의 줄 수 있는 양이다
    setCpu('1930')
    expect(shown()).toEqual([false, false])
    setCpu('1931')
    expect(shown()).toEqual([true, true])
    expect(within(cluster()).getByText('Pending 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    runFor(frames, 0.6)
    expect(shown()).toEqual([false, false])
  })

  it('AC-19 자리 없는 파드가 아주 많아도(개수 100만) 칸을 다 그리지 않고 정확한 수가 보인다', () => {
    renderApp({ id: 'apiDb', compute: (settings) => ({ ...settings, count: 1_000_000 }) })
    pick('API 서버')
    expect(within(cluster()).getByText('Pending 999,960')).toBeInTheDocument()
    expect(cluster().querySelectorAll('[data-pod]').length).toBeLessThan(100)
  })

  it('AC-22 SPEC-014 묶음을 접으면 안 보이고 펼치면 다시 보인다. 그래프 판을 여닫는 것과는 상관없다', () => {
    renderApp()
    pick('API 서버')
    fireEvent.click(within(card()).getByRole('button', { name: '클러스터' }))
    expect(findCluster()).toBeNull()
    fireEvent.click(within(card()).getByRole('button', { name: '클러스터' }))
    openGraph()
    expect(cluster()).toBeInTheDocument()
    expect(strip()).not.toContainElement(cluster())
  })

  it('AC-22 고른 컴퓨트를 지우면 사라지고, 되돌려 다시 고르면 처음 상태의 칸이다', () => {
    const frames = renderApp()
    pick('API 서버')
    const first = summary()
    runUntil(frames, () => boxes().length > 1)
    fireEvent.keyDown(document.body, { key: 'Delete' })
    expect(findCluster()).toBeNull()

    runFor(frames, 0.6)
    // 멈춘 채 되돌려도(결과에 아직 없다) 빈 자리가 아니라 처음 상태다
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(findCluster()).toBeNull()
    pick('API 서버')
    expect(summary()).toBe(first)
  })

  it('AC-22 멈춘 채 지웠다가 걸음 없이 바로 되돌려도 처음 상태의 칸이고, 이어 가면 처음 상태에서 다시 시작한다', () => {
    const frames = renderApp()
    pick('API 서버')
    const first = summary()
    runUntil(frames, () => boxes().length > 1)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    fireEvent.keyDown(document.body, { key: 'Delete' })
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))

    pick('API 서버')
    expect(summary()).toBe(first)
    fireEvent.click(screen.getByRole('button', { name: '이어 가기' }))
    runFor(frames, 0.6)
    expect(summary()).toBe(first)
  })

  it('SPEC-010 AC-24 AC-25 EKS 컴퓨트가 둘이면 어느 것을 골라도 클러스터의 모든 노드와 파드가 보이고, 머리의 파드 수는 고른 것의 것이며 다른 것의 파드는 옅다. 큐 뒤의 EKS 도 칸이 있다', () => {
    renderApp({
      id: 'asyncQueue',
      change: (architecture) => ({
        ...architecture,
        elements: architecture.elements.map((element) => (element.id === 'worker' ? { ...createElement('eks', element), name: element.name } : element)),
      }),
    })
    // API 서버의 16 과 작업 처리의 8 이 노드 여섯에
    pick('API 서버')
    const both = 'EKS 클러스터. 노드 6. CPU 93%, 메모리 54%. API 서버 파드 Running 16. 작업 처리 파드 Running 8'
    const othersOf = () => cluster().querySelectorAll('[data-box] [data-other]').length
    expect(summary()).toBe(both)
    expect(within(cluster()).getByText('파드 16 · 노드 6')).toBeInTheDocument()
    expect(boxes()).toHaveLength(6)
    expect(othersOf()).toBe(8)
    pick('작업 처리')
    expect(summary()).toBe(both)
    expect(within(cluster()).getByText('파드 8 · 노드 6')).toBeInTheDocument()
    expect(othersOf()).toBe(16)
    expect(boxes()).toHaveLength(6)
  })

  it('문제 목록 화면에는 자동 확장을 켠 EKS 가 있어도 칸이 없다', () => {
    const document = documentFromExample(exampleById('autoscaleApi'))
    const [connection] = document.architecture.connections
    const broken = { ...document.architecture, connections: [{ ...connection, to: '없는 요소' }] }
    render(<App initialDocument={{ ...document, architecture: broken }} screenWidth={manualScreenWidth(false)} storage={memoryStorage()} />)
    expect(screen.getByRole('region', { name: '기준 예시를 그릴 수 없다' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /^EKS 클러스터\. / })).toBeNull()
  })

  it('멈춘 동안 설정을 바꾸면 칸은 그대로이고 이어 가면 바뀐다. 다시 골라도 같다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 6)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    const before = summary()
    const count = screen.getByRole('textbox', { name: 'replicas' })
    fireEvent.change(count, { target: { value: '6' } })
    fireEvent.keyDown(count, { key: 'Enter' })
    expect(summary()).toBe(before)
    pick('DB')
    pick('API 서버')
    expect(summary()).toBe(before)

    fireEvent.click(screen.getByRole('button', { name: '이어 가기' }))
    runFor(frames, 0.6)
    expect(summary()).toBe('EKS 클러스터. 노드 2. CPU 70%, 메모리 41%. API 서버 파드 Running 6')
  })

  it('시험이 끝나 멈춘 동안에도 칸은 멈춘 순간의 모습으로 남는다', () => {
    const frames = renderApp()
    pick('API 서버')
    runFor(frames, 306)
    expect(screen.getByRole('button', { name: '끝 값으로 이어 가기' })).toBeInTheDocument()
    const last = summary()
    expect(last).not.toBe('EKS 클러스터. 노드 1. CPU 70%, 메모리 41%. API 서버 파드 Running 3')
    act(() => frames.advance(1000))
    expect(summary()).toBe(last)
  })

  it('AC-25 SPEC-010 좁은 화면은 펼치면 고르지 않아도 클러스터를 고른 것 같은 칸이 그래프 아래에 있고, 그래프는 트래픽과 올 모양뿐이다', () => {
    renderApp({ wide: false })
    expect(findCluster()).toBeNull()
    fireEvent.click(within(strip()).getByRole('button', { name: '그래프' }))
    expect(summary()).toBe('EKS 클러스터. 노드 1. CPU 70%, 메모리 41%. API 서버 파드 Running 3')
    expect(within(cluster()).getByText('EKS 클러스터')).toBeInTheDocument()
    expect(within(strip()).getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' }).compareDocumentPosition(cluster())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(within(within(strip()).getByRole('list', { name: '범례' })).getAllByRole('listitem')).toHaveLength(2)
  })

  it('AC-25 SPEC-010 좁은 화면에 Deployment 가 있으면 자동 확장을 꺼도 칸이 있고, 하나도 없으면 없다', () => {
    renderApp({ id: 'asyncQueue', wide: false })
    fireEvent.click(within(strip()).getByRole('button', { name: '그래프' }))
    expect(summary()).toBe('EKS 클러스터. 노드 4. CPU 93%, 메모리 54%. API 서버 파드 Running 16')
    cleanup()

    renderApp({ wide: false, change: (architecture) => ({ ...architecture, elements: architecture.elements.filter(({ kind }) => kind !== 'compute'), connections: [] }) })
    fireEvent.click(within(strip()).getByRole('button', { name: '그래프' }))
    expect(within(strip()).getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })).toBeInTheDocument()
    expect(findCluster()).toBeNull()
  })
})

describe('SPEC-008 쉬는 중인 컴퓨트의 클러스터 칸 — 앱', () => {
  function worker(): HTMLElement {
    return within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: /^워커,/ })
  }

  it('AC-31 "쉬다가 깨어나는 워커"를 열면 워커가 "쉬는 중"이고, 칸의 머리는 "파드 0 · 노드 3"이다. 노드 둘은 API 서버의 파드가 채우고 하나는 비어 있다', () => {
    const frames = renderApp({ id: 'idleWorker' })
    expect(worker()).toHaveAccessibleName(/쉬는 중/)
    runFor(frames, 6)
    pick('워커')

    expect(worker()).toHaveAccessibleName(/쉬는 중/)
    expect(within(cluster()).getByText('파드 0 · 노드 3')).toBeInTheDocument()
    const full = { box: 'ready', pods: ['running', 'running', 'running', 'running'] }
    expect(boxes()).toEqual([full, full, { box: 'ready', pods: [] }])
    expect(summary()).toBe('EKS 클러스터. 노드 3. CPU 62%, 메모리 36%. API 서버 파드 Running 8. 워커 파드 0')
  })

  it('AC-8 큐에 쌓이면 "늘리는 중"으로 바뀌고 칸에 뜨는 중인 파드가 생긴다', () => {
    const frames = renderApp({ id: 'idleWorker' })
    pick('워커')
    runUntil(frames, () => boxes().some(({ pods }) => pods.includes('starting')))

    expect(worker()).toHaveAccessibleName(/늘리는 중/)
    expect(within(cluster()).getByText('파드 0 · 노드 3')).toBeInTheDocument()
  })
})

describe('SPEC-010 클러스터를 골랐을 때 — 앱', () => {
  const panel = () => screen.getByRole('region', { name: '고른 것' })
  const nodeMax = () => within(panel()).getByRole('textbox', { name: '노드 최대' })
  const frameHead = () => within(screen.getByRole('region', { name: '캔버스' })).getByRole('button', { name: /^EKS 클러스터/ })

  function type(name: string, text: string): void {
    const field = within(panel()).getByRole('textbox', { name })
    fireEvent.change(field, { target: { value: text } })
    fireEvent.keyDown(field, { key: 'Enter' })
  }

  it('AC-24 AC-25 AC-27 틀의 머리를 누르면 칸이 열려 모든 파드가 진하고, 머리는 전체 수다. 풀면 사라진다', () => {
    renderApp({ id: 'idleWorker', compute: (settings) => ({ ...settings, count: 6 }) })
    pick('워커')
    expect(cluster().querySelectorAll('[data-box] [data-other]').length).toBeGreaterThan(0)
    pickCluster()

    expect(within(cluster()).getByText('파드 12 · 노드 3')).toBeInTheDocument()
    expect(cluster().querySelectorAll('[data-other]')).toHaveLength(0)
    expect(within(cluster()).queryByText('다른 워크로드')).toBeNull()
    expect(boxes().flatMap(({ pods }) => pods).filter((pod) => pod === 'running')).toHaveLength(12)

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(findCluster()).toBeNull()
  })

  it('AC-27 파드 최대에 걸린 Deployment 를 고르면 "파드 최대", 클러스터를 고르면 까닭이 없다', () => {
    const frames = renderApp({ compute: withPodMax(3) })
    pick('API 서버')
    runUntil(frames, () => within(cluster()).queryByText('파드 최대') !== null)

    pickCluster()
    expect(within(cluster()).queryByText('파드 최대')).toBeNull()
    expect(summary()).not.toMatch(/최대/)
  })

  it('AC-27 노드 최대에 걸리면 틀의 머리와 칸의 머리에 같은 때에 "노드 최대"가 붙는다', () => {
    const frames = renderApp({ change: withNodeMax(2) })
    pickCluster()
    const marks = () => [/노드 최대/.test(frameHead().getAttribute('aria-label') ?? ''), within(cluster()).queryByText('노드 최대') !== null]
    expect(marks()).toEqual([false, false])
    runUntil(frames, () => {
      const [frame, cell] = marks()
      expect(frame).toBe(cell)
      return cell
    })
  })

  it('AC-16 AC-27 멈춘 채 놓은 Deployment 를 고른 동안 틀의 머리와 칸의 머리가 같은 노드 수를 말한다', () => {
    const frames = renderApp()
    runFor(frames, 6)
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    fireEvent.click(within(screen.getByRole('group', { name: '요소 놓기' })).getByRole('button', { name: /컴퓨트/ }))
    openGroup('클러스터')

    expect(within(cluster()).getByText('파드 8 · 노드 3')).toBeInTheDocument()
    expect(frameHead()).toHaveAccessibleName('EKS 클러스터, 노드 3')
    pickCluster()
    // 전체로 보면 이어 가기 전까지 앞의 모습이다. 문서의 Deployment 는 둘이다
    expect(within(cluster()).getByText('파드 3 · 노드 1')).toBeInTheDocument()
    expect(frameHead()).toHaveAccessibleName('EKS 클러스터, 노드 1, 고름')
    expect(within(panel()).getByText('Deployment 2개 · 파드 3')).toBeInTheDocument()
  })

  it('AC-34 패널에 제목, 도는 계산을 따라가는 Deployment 와 파드의 수, 접힌 "노드 확장"이 있고(SPEC-014) 지우기·복제가 없다', () => {
    const frames = renderApp()
    pickCluster()
    expect(within(panel()).getByRole('heading', { name: 'EKS 클러스터' })).toBeInTheDocument()
    expect(within(panel()).getByText('Deployment 1개 · 파드 3')).toBeInTheDocument()
    expect(within(panel()).getByRole('button', { name: '노드 확장' })).toHaveAttribute('aria-expanded', 'false')
    expect(within(panel()).queryByRole('button', { name: /지우기|복제/ })).toBeNull()

    runUntil(frames, () => within(panel()).queryByText('Deployment 1개 · 파드 4') !== null)
    expect(within(cluster()).getByText(/^파드 4 · /)).toBeInTheDocument()
  })

  it('AC-35 Deployment 의 패널에는 "노드 확장"이 없고, "클러스터 설정"을 누르면 클러스터가 골라져 패널의 제목이 포커스를 받는다', () => {
    renderApp()
    pick('API 서버')
    expect(within(panel()).queryByRole('group', { name: '노드 확장' })).toBeNull()
    expect(within(panel()).getByText('노드 — 클러스터에서 정합니다')).toBeInTheDocument()

    fireEvent.click(within(panel()).getByRole('button', { name: '클러스터 설정' }))
    expect(frameHead()).toHaveAccessibleName(/, 고름$/)
    expect(within(panel()).getByRole('heading', { name: 'EKS 클러스터' })).toHaveFocus()
    openGroup('노드 확장')
    expect(nodeMax()).toBeInTheDocument()
    expect(cluster()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
  })

  it('틀의 머리를 눌러 고르면 포커스를 제목으로 옮기지 않는다', () => {
    renderApp()
    frameHead().focus()
    pickCluster()
    expect(frameHead()).toHaveFocus()
  })

  it('AC-36 클러스터의 값을 고치면 되돌리기 한 단계이고, 되돌리면 클러스터를 고른 채 값과 결과가 돌아온다', () => {
    // API 서버 8 과 워커 8 이 노드 넷을 채운다. 노드 최소를 낮춰 노드 최대를 3 까지 내릴 수 있게 둔다
    const frames = renderApp({
      id: 'idleWorker',
      compute: (settings) => ({ ...settings, count: 8 }),
      change: (architecture) => ({ ...architecture, cluster: { nodes: { ...architecture.cluster.nodes, min: 1 } } }),
    })
    pickCluster()
    openGroup('노드 확장')
    const before = summary()
    type('노드 최대', '3')
    runFor(frames, 0.6)
    expect(summary()).toBe('EKS 클러스터. 노드 3. CPU 93%, 메모리 54%. API 서버 파드 Running 8. 워커 파드 Running 4, Pending 4. 노드 최대')

    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
    expect(frameHead()).toHaveAccessibleName(/, 고름$/)
    expect(nodeMax()).toHaveValue('20')
    runFor(frames, 0.6)
    expect(summary()).not.toContain('노드 최대')
    // 처음부터 돌리면 고치기 전과 같은 결과다(돌던 중에는 노드가 다시 뜨는 시간을 거친다)
    fireEvent.click(screen.getByRole('button', { name: '처음부터' }))
    runFor(frames, 0.6)
    expect(summary()).toBe(before)
  })
})

describe('SPEC-010 도는 중에 제품과 개수를 바꾸면 — 앱', () => {
  function changeProduct(product: string): void {
    fireEvent.change(screen.getByRole('combobox', { name: '제품' }), { target: { value: product } })
  }

  const slots = () => boxes().map(({ box, pods }) => `${box}:${pods.length}`)

  it('AC-13 제품을 EKS 로 바꾸면 도는 중에 클러스터에 들어오고, Lambda 로 바꾸면 그 파드가 바로 사라진다. API 서버의 파드는 그대로다', () => {
    const frames = renderApp({ id: 'asyncQueue' })
    runFor(frames, 6)
    pick('작업 처리')
    expect(findCluster()).toBeNull()

    changeProduct('eks')
    openGroup('클러스터')
    runFor(frames, 0.6)
    expect(summary()).toBe('EKS 클러스터. 노드 6. CPU 93%, 메모리 54%. API 서버 파드 Running 16. 작업 처리 파드 Running 8')
    pick('API 서버')
    expect(summary()).toBe('EKS 클러스터. 노드 6. CPU 93%, 메모리 54%. API 서버 파드 Running 16. 작업 처리 파드 Running 8')
    expect(slots()).toEqual(['ready:4', 'ready:4', 'ready:4', 'ready:4', 'ready:4', 'ready:4'])

    pick('작업 처리')
    changeProduct('lambda')
    runFor(frames, 0.6)
    expect(findCluster()).toBeNull()
    pick('API 서버')
    // 비운 노드 둘은 빈 노드를 지우기까지(기본값 0초)가 지나 사라졌다
    expect(summary()).toBe('EKS 클러스터. 노드 4. CPU 93%, 메모리 54%. API 서버 파드 Running 16')
    expect(slots()).toEqual(['ready:4', 'ready:4', 'ready:4', 'ready:4'])
  })

  it('AC-13 멈춘 채 EKS 로 바꾸면 다른 Deployment 가 늘던 모습에 들어온 칸이 바로 보이고, 이어 간 첫 걸음도 그 모습이다', () => {
    const frames = renderApp({
      change: (architecture) => ({ ...architecture, elements: [...architecture.elements, createElement('lambda', { id: 'extra', name: '정산', x: 0, y: 400 })] }),
    })
    pick('API 서버')
    runUntil(frames, () => boxes().some(({ box }) => box === 'starting'))
    const before = slots()
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    pick('정산')
    changeProduct('eks')
    const shown = [summary(), ...slots()]
    // API 서버의 노드 둘(뜨는 중인 것까지)은 그대로 있다
    expect(before[1]).toBe('starting:0')
    expect(shown).toContain('starting:0')
    expect(summary()).toMatch(/\. 정산 파드 Running 8/)

    // 1배로 한 걸음(50ms)
    fireEvent.click(screen.getByRole('radio', { name: '1배' }))
    fireEvent.click(screen.getByRole('button', { name: '이어 가기' }))
    act(() => frames.advance(0))
    act(() => frames.advance(50))
    expect([summary(), ...slots()]).toEqual(shown)
  })

  it('AC-8 도는 중에 한 Deployment 의 개수를 바꿔도 다른 Deployment 가 늘던 것은 그대로다', () => {
    const frames = renderApp({
      change: (architecture) => ({ ...architecture, elements: [...architecture.elements, createElement('eks', { id: 'extra', name: '정산', x: 0, y: 400 })] }),
    })
    pick('API 서버')
    runUntil(frames, () => boxes().some(({ box }) => box === 'starting'))
    const podsOf = () => /API 서버 파드 ([^.]*)/.exec(summary())?.[1] ?? ''
    const before = podsOf()
    expect(before).toContain('Pending')

    pick('정산')
    const count = screen.getByRole('textbox', { name: 'replicas' })
    // 8 → 12: 있던 여덟 자리와, 바로 더 두는 노드 하나를 다 채운다(남는 자리가 있으면 기다리던 API 서버의 파드가 놓인다)
    fireEvent.change(count, { target: { value: '12' } })
    fireEvent.keyDown(count, { key: 'Enter' })
    runFor(frames, 0.6)
    expect(summary()).toContain('정산 파드 Running 12')
    pick('API 서버')
    expect(boxes().some(({ box }) => box === 'starting')).toBe(true)
    expect(podsOf()).toBe(before)
  })
})
