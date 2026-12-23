// SPEC-013 위 줄의 비용 단추(#277): 도는 계산에 이은 앱에서 값이 바뀌는 때와 표기, 단추가 없는 때.
// 세는 때의 규칙은 src/cost/costStore.test.ts, 위 줄의 자리와 넘침은 e2e/cost.spec.ts 가 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { createConnection, type Architecture } from './sim/architecture'
import { BLANK_ARCHITECTURE, exampleById } from './sim/examples'
import { createElement } from './sim/products'
import { source } from './sim/testing'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'

function renderApp({ architecture = exampleById('asyncQueue').architecture, wide = true }: { architecture?: Architecture; wide?: boolean } = {}): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ name: '비용', modified: false, architecture }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(wide)}
      storage={memoryStorage()}
      saveTimer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return frames
}

// 1배로 0.1초씩
function run(frames: ManualFrames, seconds: number): void {
  act(() => {
    for (let i = 0; i < Math.round(seconds * 10); i += 1) frames.advance(100)
  })
}

const findCost = () => within(screen.getByRole('banner')).queryByRole('button', { name: /^비용 시간당 / })

function costText(): string {
  return findCost()?.textContent?.replace('▾', '').trim() ?? ''
}

function pick(name: string): void {
  fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: new RegExp(`^${name},`) }))
}

function press(name: string): void {
  fireEvent.click(screen.getByRole('button', { name }))
}

// ALB 하나로 시간당 값을 맞춘다: 0.0225 + 초당 요청 × 0.000288
function albCosting(hourly: number): Architecture {
  const requests = (hourly - 0.0225) / 0.000288
  const alb = createElement('alb', { id: 'alb', name: 'ALB', x: 200, y: 0 })
  if (alb.kind !== 'loadBalancer') throw new Error('ALB 는 로드 밸런서다')
  return {
    ...BLANK_ARCHITECTURE,
    elements: [source('user', requests), { ...alb, settings: { ...alb.settings, limit: requests * 2 } }],
    connections: [createConnection('c1', 'user', 'alb')],
  }
}

describe('SPEC-013 위 줄의 비용 단추', () => {
  it('AC-9 위 줄에 시간당 값이 보이고 이름에 한 달 값이 있다. 흐름이 돌면 오른다', () => {
    const frames = renderApp()
    expect(costText()).toBe('비용 시간당 $0.82')
    expect(findCost()).toHaveAccessibleName('비용 시간당 $0.82, 한 달 $597. 내역 보기')
    run(frames, 3)
    expect(costText()).toBe('비용 시간당 $1.61')
  })

  it('AC-9 AC-10 멈춘 동안 제품을 바꾸거나 지우거나 놓으면 바로 바뀌고, 되돌리면 앞의 값이다', () => {
    const frames = renderApp()
    run(frames, 3)
    press('멈춤')
    pick('DB')
    fireEvent.change(screen.getByRole('combobox', { name: '제품' }), { target: { value: 'rdsLarge' } })
    expect(costText()).toBe('비용 시간당 $1.98')

    fireEvent.keyDown(document.body, { key: 'Delete' })
    expect(costText()).toBe('비용 시간당 $1.51')

    press('캐시')
    expect(costText()).toBe('비용 시간당 $1.70')

    for (let i = 0; i < 3; i += 1) press('되돌리기')
    expect(costText()).toBe('비용 시간당 $1.61')
  })

  it('AC-10 도는 동안에는 1초를 넘을 때만 바뀐다', () => {
    const frames = renderApp()
    run(frames, 0.9)
    expect(costText()).toBe('비용 시간당 $0.82')
    run(frames, 0.1)
    expect(costText()).not.toBe('비용 시간당 $0.82')
  })

  it.each([
    [12.34, '$12.3'],
    [123.4, '$123'],
    [1234, '$1,234'],
  ])('AC-11 시간당 %s 는 %s 로 보인다', (hourly, text) => {
    const frames = renderApp({ architecture: albCosting(hourly) })
    expect(costText()).toBe('비용 시간당 $0.02')
    run(frames, 2)
    expect(costText()).toBe(`비용 시간당 ${text}`)
  })

  it('AC-11 요소가 없으면 $0 이고 단추는 그대로 있다', () => {
    renderApp({ architecture: BLANK_ARCHITECTURE })
    expect(costText()).toBe('비용 시간당 $0')
  })

  it('폭 1024 미만에서는 글자가 짧고 이름은 그대로다', () => {
    renderApp({ wide: false })
    expect(costText()).toBe('$0.82/시간')
    expect(findCost()).toHaveAccessibleName('비용 시간당 $0.82, 한 달 $597. 내역 보기')
  })

  it('AC-12 문제 목록이 보이는 동안에는 단추가 없다', () => {
    const { architecture } = exampleById('asyncQueue')
    const [connection] = architecture.connections
    renderApp({ architecture: { ...architecture, connections: [{ ...connection, to: '없는 요소' }] } })
    expect(screen.getByRole('region', { name: /그릴 수 없다$/ })).toBeInTheDocument()
    expect(findCost()).toBeNull()
  })
})
