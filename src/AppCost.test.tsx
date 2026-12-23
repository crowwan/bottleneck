// SPEC-013 위 줄의 비용 단추(#277)와 내역(#278): 도는 계산에 이은 앱에서 값이 바뀌는 때와 표기, 단추가 없는 때, 내역의 줄과 여닫기.
// 세는 때의 규칙은 src/cost/costStore.test.ts, 자리와 넘침 · 스크롤 · 키보드의 흐름은 e2e/cost.spec.ts 가 본다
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
      timer={manualTimer()}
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

const getCost = () => within(screen.getByRole('banner')).getByRole('button', { name: /^비용 시간당 / })
const findBreakdown = () => screen.queryByRole('group', { name: '비용 내역' })

// 내역의 줄마다 [이름과 제품, 값, 센 법]
function rowTexts(): string[][] {
  return within(screen.getByRole('list', { name: '요소마다의 비용' }))
    .getAllByRole('listitem')
    .map((row) => {
      const [head, how] = within(row).getAllByRole('paragraph')
      const price = /\$[\d.,]+$/.exec(head.textContent)?.[0] ?? ''
      return [head.textContent.slice(0, -price.length).trim(), price, how.textContent]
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

describe('SPEC-013 비용 내역', () => {
  it('AC-15 AC-16 AC-17 값이 있는 요소마다 요소 목록의 차례로 한 줄이고, 센 법과 합이 스펙의 손 계산과 같다', () => {
    const frames = renderApp()
    run(frames, 3)
    fireEvent.click(getCost())
    expect(rowTexts()).toEqual([
      ['ALB', '$0.17', '$0.0225 + 지나간 양 18 LCU (요청 하나 10KB)'],
      ['EKS 클러스터', '$0.50', '클러스터 $0.10 + m7g.large × 4'],
      ['캐시 ElastiCache', '$0.19', 'cache.m7g.large 1대'],
      ['DB RDS 작게', '$0.10', 'db.t4g.medium 1대'],
      ['큐 SQS', '$0.04', '초당 10건 × 3'],
      ['작업 처리 Lambda', '$0.61', '초당 10건 · 0.5GB × 2초'],
    ])
    expect(costText()).toBe('비용 시간당 $1.61')
    expect(screen.getByText('시간당 $1.61 · 한 달 $1,177')).toBeInTheDocument()
    expect(screen.getByText(/^어림입니다\. 데이터 전송/)).toBeInTheDocument()
    expect(screen.getByText('서울 리전 온디맨드 요금, 2026-12-23 확인')).toBeInTheDocument()
  })

  it('AC-14 단추로 열고 닫고, Esc 로도 닫힌다. 열면 줄 목록이, 닫으면 단추가 포커스를 받는다', () => {
    renderApp()
    expect(findBreakdown()).toBeNull()
    fireEvent.click(getCost())
    expect(findBreakdown()).toBeInTheDocument()
    expect(getCost()).toHaveAttribute('aria-expanded', 'true')
    expect(getCost()).toHaveAttribute('aria-controls', findBreakdown()?.id)
    const list = screen.getByRole('list', { name: '요소마다의 비용' })
    expect(list).toHaveFocus()

    fireEvent.keyDown(list, { key: 'Escape' })
    expect(findBreakdown()).toBeNull()
    expect(getCost()).toHaveFocus()
    expect(getCost()).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(getCost())
    fireEvent.click(getCost())
    expect(findBreakdown()).toBeNull()
    expect(getCost()).toHaveFocus()
  })

  it('AC-14 내역 안을 누르면 그대로고 밖을 누르면 닫힌다', () => {
    renderApp()
    fireEvent.click(getCost())
    fireEvent.pointerDown(screen.getByText(/^어림입니다/))
    expect(findBreakdown()).toBeInTheDocument()
    fireEvent.pointerDown(screen.getByRole('region', { name: '캔버스' }))
    expect(findBreakdown()).toBeNull()
  })

  it('AC-14 내역의 Esc · Delete · Backspace 는 고른 요소를 풀거나 지우지 않고, 앱의 새 단축키도 받지 않는다', () => {
    renderApp()
    pick('DB')
    fireEvent.click(getCost())
    const list = screen.getByRole('list', { name: '요소마다의 비용' })
    for (const key of ['Delete', 'Backspace']) fireEvent.keyDown(list, { key, code: key })
    fireEvent.keyDown(list, { key: ' ', code: 'Space' })
    expect(screen.getByRole('button', { name: '멈춤' })).toBeInTheDocument()
    fireEvent.keyDown(list, { key: 'Escape', code: 'Escape' })
    expect(within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: /^DB,.*고름/ })).toBeInTheDocument()
  })

  it('이름 메뉴와 내역은 한 번에 하나만 열린다', () => {
    renderApp()
    const nameButton = screen.getByRole('button', { name: '비용' })
    fireEvent.click(getCost())
    fireEvent.click(nameButton)
    expect(screen.getByRole('group', { name: '이름 메뉴' })).toBeInTheDocument()
    expect(findBreakdown()).toBeNull()
    fireEvent.click(getCost())
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).toBeNull()
    expect(findBreakdown()).toBeInTheDocument()
  })

  it('AC-17 AC-18 열린 동안에도 계산이 돌고, 줄과 합이 위 줄의 값과 같이 바뀐다. 줄 목록과 포커스는 그대로다', () => {
    const frames = renderApp()
    fireEvent.click(getCost())
    const list = screen.getByRole('list', { name: '요소마다의 비용' })
    expect(rowTexts()[0]).toEqual(['ALB', '$0.02', '$0.0225 + 지나간 양 0 LCU (요청 하나 10KB)'])
    expect(screen.getByText('시간당 $0.82 · 한 달 $597')).toBeInTheDocument()

    run(frames, 3)
    expect(rowTexts()[0]).toEqual(['ALB', '$0.17', '$0.0225 + 지나간 양 18 LCU (요청 하나 10KB)'])
    expect(costText()).toBe('비용 시간당 $1.61')
    expect(screen.getByText('시간당 $1.61 · 한 달 $1,177')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: '요소마다의 비용' })).toBe(list)
    expect(list).toHaveFocus()
  })

  it('AC-17 세는 요소가 없으면 한 줄로 알리고 합은 $0 이다. 포커스는 단추에 남아 Esc 로 닫힌다', () => {
    renderApp({ architecture: BLANK_ARCHITECTURE })
    fireEvent.click(getCost())
    expect(screen.getByText('값을 세는 요소가 없습니다')).toBeInTheDocument()
    expect(screen.getByText('시간당 $0 · 한 달 $0')).toBeInTheDocument()
    expect(getCost()).toHaveFocus()
    fireEvent.keyDown(getCost(), { key: 'Escape' })
    expect(findBreakdown()).toBeNull()
  })

  it('열린 동안 되돌려 줄이 모두 없어지면 포커스가 단추로 가서 Esc 로 닫을 수 있다', () => {
    renderApp({ architecture: BLANK_ARCHITECTURE })
    press('캐시')
    fireEvent.click(getCost())
    fireEvent.keyDown(screen.getByRole('list', { name: '요소마다의 비용' }), { key: 'z', code: 'KeyZ', metaKey: true })
    expect(screen.getByText('값을 세는 요소가 없습니다')).toBeInTheDocument()
    expect(getCost()).toHaveFocus()
  })
})
