// 캔버스의 넘침(SPEC-015): 이름표가 넘치는 길에만 있는지, 선에 올리면 뜨는 정보. 실제 자리와 굵기는 e2e/road.spec.ts 가 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createSimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import { exampleById, type ExampleId } from '../sim/examples'
import { manualFrames, manualMotion, manualVisibility } from '../test/frames'
import { Canvas } from './Canvas'

function renderExample(id: ExampleId, requestsPerSecond: number, seconds: number) {
  const { architecture: example } = exampleById(id)
  const architecture: Architecture = {
    ...example,
    elements: example.elements.map((element) => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element)),
  }
  const frames = manualFrames()
  const loop = createSimLoop(architecture, { frames, visibility: manualVisibility() })
  const { container } = render(<Canvas architecture={architecture} loop={loop} dotSources={{ frames: manualFrames(), motion: manualMotion(true) }} />)
  act(() => {
    loop.start()
    frames.advance(0)
    for (let quarter = 0; quarter < seconds * 4; quarter += 1) frames.advance(250)
  })
  // 빨간 줄은 역할도 글자도 없는 그림이라 클래스와 연결의 id 로 본다(PLAYBOOK "요소 찾기"의 예외)
  const strips = () => [...container.querySelectorAll('.overflow-layer')].map((layer) => layer.getAttribute('data-connection'))
  return { strips }
}

const labels = () => screen.queryAllByRole('img', { name: /한도/ }).map((label) => label.getAttribute('aria-label'))

function hover(connection: string): void {
  const line = within(screen.getByRole('img', { name: connection })).getByTestId('connection')
  fireEvent.pointerMove(line, { pointerType: 'mouse', clientX: 100, clientY: 120 })
}

describe('SPEC-015 넘침 — 캔버스', () => {
  it('AC-7 · AC-8 · AC-9 "API 서버 + DB"가 넘치면 DB 로 가는 길에만 빨간 줄과 이름표가 있다', () => {
    const { strips } = renderExample('apiDb', 500, 20)

    expect(strips()).toEqual(['c3'])
    expect(labels()).toEqual(['초당 500 · 한도 400'])
    // 보이는 것은 두 줄이고 글자 덩어리는 하나다
    const label = screen.getByRole('img', { name: '초당 500 · 한도 400' })
    expect([...label.childNodes].map((node) => node.textContent)).toEqual(['초당 500\n한도 400'])
  })

  it('AC-9 넘침이 없으면 길에 글자도 빨간 줄도 없다', () => {
    const { strips } = renderExample('apiDb', 200, 20)

    expect(strips()).toEqual([])
    expect(labels()).toEqual([])
  })

  it('AC-10 길에 올리면 흐르는 양이, 넘치는 길이면 못 받는 양도 뜬다', () => {
    renderExample('apiDb', 500, 20)

    hover('호출: 사용자에서 ALB까지')
    expect(within(screen.getByRole('tooltip')).getByText('초당 500')).toBeVisible()

    hover('호출: API 서버에서 DB까지')
    const tip = within(screen.getByRole('tooltip'))
    expect(tip.getByText('API 서버 → DB')).toBeVisible()
    expect(tip.getByText('초당 500 · 100 은 못 받음')).toBeVisible()
  })

  it('AC-11 넣기 · 꺼내기 길에는 큐 뒤가 무너져도 넘침이 없고, 올리면 흐르는 양만 뜬다', () => {
    const { strips } = renderExample('asyncQueue', 1000, 60)

    expect(strips()).toEqual([])
    for (const connection of ['넣기: API 서버에서 큐까지', '꺼내기: 큐에서 작업 처리까지']) {
      hover(connection)
      expect(within(screen.getByRole('tooltip')).getByText(/^초당 [\d.,]+$/)).toBeVisible()
    }
  })
})
