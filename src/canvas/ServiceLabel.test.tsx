// 캔버스의 연결에 붙는 Service 이름표와 올리면 뜨는 정보. 이름표는 글자로, 연결은 이름("호출: ALB에서 API 서버까지")으로 찾는다.
// 실제 자리(블록·선을 덮지 않음, 확대)는 e2e/service.spec.ts 가 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createSimLoop } from '../loop/simLoop'
import { createConnection, FIRST_REGION_ID, type Architecture, type SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, DEFAULT_CLUSTER, PRODUCTS, seoulOnly } from '../sim/products'
import { OLD_LIFECYCLE } from '../sim/testing'
import { manualFrames, manualMotion, manualVisibility } from '../test/frames'
import { Canvas } from './Canvas'

// 1초마다 확인하고 3초 만에 뜨는 파드. 노드 둘(여덟 자리)이 끝이라 원하는 수까지 다 놓이지 못한다
const GROWING_API: SimElement = {
  id: 'api',
  name: 'api',
  x: 200,
  y: 0,
  region: FIRST_REGION_ID,
  product: 'eks',
  kind: 'compute',
  settings: {
    ...PRODUCTS.eks.settings,
    count: 2,
    autoscale: { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 2, max: 12, targetUtilization: 0.7, interval: 1, startupTime: 3 },
  },
}

function growing(requestsPerSecond: number): Architecture {
  const user = createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 })
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  return {
    duration: 300,
    regions: seoulOnly({ nodes: { ...DEFAULT_CLUSTER.nodes, min: 2, max: 2 } }),
    elements: [
      { ...user, settings: { ...user.settings, requestsPerSecond } },
      createElement('lambda', { id: 'hook', name: '웹훅', x: 0, y: 180 }),
      GROWING_API,
    ],
    connections: [createConnection('c1', 'user', 'api'), createConnection('c2', 'hook', 'api')],
  }
}

function renderCanvas(architecture: Architecture) {
  const frames = manualFrames()
  const loop = createSimLoop(architecture, { frames, visibility: manualVisibility() })
  const dotSources = { frames: manualFrames(), motion: manualMotion(true) }
  const { rerender } = render(<Canvas architecture={architecture} loop={loop} dotSources={dotSources} />)
  act(() => {
    loop.start()
    frames.advance(0)
  })
  return {
    loop,
    runFor(seconds: number) {
      act(() => {
        for (let step = 0; step < seconds * 4; step += 1) frames.advance(250)
      })
    },
    change(next: Architecture) {
      act(() => loop.setArchitecture(next))
      rerender(<Canvas architecture={next} loop={loop} dotSources={dotSources} />)
    },
  }
}

function labels(): Array<string | null> {
  return screen.queryAllByText(/^Service \d/).map((label) => label.textContent)
}

// 연결 선 안에서 포인터를 받는 곳(선 자체). 이름은 선을 감싼 그림이 가진다
function lineOf(connection: string): Element {
  return within(screen.getByRole('img', { name: connection })).getByTestId('connection')
}

function hover(connection: string): void {
  fireEvent.pointerMove(lineOf(connection), { pointerType: 'mouse', clientX: 100, clientY: 120 })
}

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — Service 이름표', () => {
  it('AC-21 기준 예시에서는 API 서버로 들어오는 호출 하나에만 붙는다(넣기·꺼내기·Lambda·다른 종류에는 없다)', () => {
    renderCanvas(BASELINE_ARCHITECTURE)

    expect(labels()).toEqual(['Service 16/16'])
  })

  it('AC-21 한 Deployment 로 들어오는 호출이 여럿이면 저마다 붙는다', () => {
    renderCanvas(growing(10))

    expect(labels()).toEqual(['Service 2/2', 'Service 2/2'])
  })

  it('AC-22 걸음을 따라 바뀐다: 만들어진 파드는 M 에 바로 들고, 뜬 뒤에야 N 에 들고, 자리 없는 파드는 M 에만 있다', () => {
    const { runFor } = renderCanvas(growing(5000))

    runFor(2)
    expect(labels()).toEqual(['Service 2/12', 'Service 2/12'])

    // 뜨는 시간 3초가 지나면 노드 둘의 여덟 자리가 다 돌고, 넷은 자리가 없다
    runFor(6)
    expect(labels()).toEqual(['Service 8/12', 'Service 8/12'])
  })

  it('제품을 Lambda 로 바꾸면 걸음을 기다리지 않고 이름표가 사라진다', () => {
    const architecture = growing(10)
    const { change } = renderCanvas(architecture)

    change({ ...architecture, elements: architecture.elements.map((element) => (element.id === 'api' ? createElement('lambda', { id: 'api', name: 'api', x: 200, y: 0 }) : element)) })

    expect(labels()).toEqual([])
  })

  it('AC-23 연결에 올리면 앞·뒤와 방식, Service 의 한 줄이 뜨고 걸음을 따라 바뀌며, 벗어나면 사라진다', () => {
    const { runFor } = renderCanvas(growing(5000))
    hover('호출: 사용자에서 api까지')

    const tip = screen.getByRole('tooltip')
    expect(within(tip).getByText('사용자 → api')).toBeVisible()
    expect(within(tip).getByText('호출')).toBeVisible()
    expect(within(tip).getByText('Service — 파드 2개 가운데 Running 2개가 받는다')).toBeVisible()

    runFor(8)
    expect(within(tip).getByText('Service — 파드 12개 가운데 Running 8개가 받는다')).toBeVisible()

    fireEvent.pointerLeave(lineOf('호출: 사용자에서 api까지'), { pointerType: 'mouse' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('AC-23 Service 가 없는 연결에 올리면 Service 의 줄 없이 흐르는 양만 뜬다(SPEC-015 로 바뀜)', () => {
    renderCanvas(BASELINE_ARCHITECTURE)

    for (const connection of ['호출: 사용자에서 ALB까지', '꺼내기: 큐에서 작업 처리까지']) {
      hover(connection)
      const tip = screen.getByRole('tooltip')
      expect(within(tip).getByText(/^초당 /)).toBeVisible()
      expect(within(tip).queryByText(/Service/)).not.toBeInTheDocument()
    }
  })
})
