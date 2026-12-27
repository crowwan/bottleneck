// 올리면 뜨는 정보가 앱 화면에서 뜨고 따라오고 사라지는 것(포인터·키보드·터치). 자리 계산은 placeTip.test.ts,
// 실제 배치(포인터 옆 간격, 화면 끝에서 뒤집힘)는 e2e/tip.spec.ts 가 브라우저에서 본다
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from '../App'
import { manualFrames, manualPageHide, manualTimer, manualVisibility, type ManualFrames } from '../test/frames'
import { memoryStorage } from '../test/storage'

// 앱(기준 예시)을 넣어 주는 프레임으로 연다. 초당 양은 조작 줄의 슬라이더로, 빠르기는 빠르기 단추로 고른다.
// 저장소는 빈 메모리 저장소(실제 localStorage 에 쓰지 않는다)
function renderApp(requestsPerSecond = 500, speed: '1배' | '16배' = '1배'): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      frames={frames}
      visibility={manualVisibility()}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  fireEvent.change(screen.getByRole('slider', { name: '사용자 트래픽' }), { target: { value: String(requestsPerSecond) } })
  fireEvent.click(screen.getByRole('radio', { name: speed }))
  act(() => frames.advance(0))
  return frames
}

// 계산의 시각으로 seconds 초(한 프레임은 걸음 상한 안쪽)
function runFor(frames: ManualFrames, seconds: number, speed: number): void {
  const frameMs = 37.5
  const count = Math.ceil((seconds * 1000) / speed / frameMs)
  act(() => {
    for (let frame = 0; frame < count; frame += 1) frames.advance(frameMs)
  })
}

function block(name: string): HTMLElement {
  return screen.getByRole('group', { name: new RegExp(`^${name},`) })
}

function hover(name: string, x = 100, y = 120): void {
  fireEvent.pointerMove(block(name), { pointerType: 'mouse', clientX: x, clientY: y })
}

function terms(): Array<string | null> {
  return within(screen.getByRole('tooltip'))
    .getAllByRole('term')
    .map((term) => term.textContent)
}

// 값 목록에서 이름이 term 인 줄의 값
function valueOf(term: string): string | null {
  const tip = within(screen.getByRole('tooltip'))
  const index = tip.getAllByRole('term').findIndex((candidate) => candidate.textContent === term)
  return tip.getAllByRole('definition')[index]?.textContent ?? null
}

// 떠 있는 층의 자리(transform 의 translate)
function placeOf(): { x: number; y: number } {
  const layer = screen.getByRole('tooltip').parentElement
  const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(layer?.style.transform ?? '')
  if (!match) throw new Error(`자리가 없다: ${layer?.style.transform}`)
  return { x: Number(match[1]), y: Number(match[2]) }
}

describe('SPEC-002 흐름 보기 — 올리면 뜨는 정보', () => {
  it('처음에는 떠 있는 것이 없다', () => {
    renderApp()

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('AC-20 요소에 포인터를 올리면 그 요소의 정보가 뜨고, 블록이 aria-describedby 로 그 정보를 가리킨다', () => {
    renderApp()

    hover('DB')

    const tip = screen.getByRole('tooltip')
    expect(within(tip).getByText('DB', { selector: '.element-tip-name' })).toBeVisible()
    expect(within(tip).getByText('DB · RDS 작게 · 동시 8')).toBeVisible()
    expect(block('DB')).toHaveAttribute('aria-describedby', tip.id)
    expect(block('DB')).toHaveAccessibleDescription(/들어오는 양/)
    expect(block('캐시')).not.toHaveAttribute('aria-describedby')
  })

  it('AC-20 포인터를 움직이면 같은 만큼 따라온다', () => {
    renderApp()
    hover('DB', 100, 120)
    const before = placeOf()

    hover('DB', 140, 150)

    expect(placeOf()).toEqual({ x: before.x + 40, y: before.y + 30 })
  })

  it('AC-20 요소를 벗어나면 사라진다', () => {
    renderApp()
    hover('DB')

    fireEvent.pointerLeave(block('DB'), { pointerType: 'mouse' })

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(block('DB')).not.toHaveAttribute('aria-describedby')
  })

  it('AC-22 종류마다 "값 목록" 표의 줄이 보인다', () => {
    renderApp()
    const expected: Record<string, string[]> = {
      사용자: ['보내는 양', '응답 시간', '오류율', '위치'],
      ALB: ['들어오는 양', '처리 한도', '사용률'],
      'API 서버': ['들어오는 양', '처리 한도', '사용률', '쌓임', '응답 시간', '파드', '노드'],
      큐: ['들어오는 양', '꺼내 가는 양', '쌓임', '대기 시간', '기다려도 되는 시간'],
      캐시: ['들어오는 양', '처리 한도', '사용률', '적중률'],
      DB: ['들어오는 양', '처리 한도', '사용률', '쌓임', '응답 시간'],
      '외부 AI API': ['들어오는 양', '한도', '사용률'],
    }

    for (const [name, rows] of Object.entries(expected)) {
      hover(name)
      expect(terms()).toEqual(rows)
    }
  })

  it('AC-22 떠 있는 동안 계산이 걸으면 값이 바뀐다', () => {
    const frames = renderApp(1000)
    hover('큐')
    runFor(frames, 5, 1)
    const piled = valueOf('쌓임')

    runFor(frames, 5, 1)

    expect(valueOf('쌓임')).not.toBe(piled)
    expect(valueOf('쌓임')).toMatch(/^\d[\d,]*건$/)
  })

  it('AC-23 따라 무너진 요소에는 상태 배지와 "원인" 줄에 원인 요소의 이름이 보인다(초당 1,500 · 60초의 API 서버)', () => {
    const frames = renderApp(1500, '16배')
    runFor(frames, 60, 16)

    hover('API 서버')

    const tip = screen.getByRole('tooltip')
    expect(within(tip).getByText('따라 무너짐')).toBeVisible()
    expect(terms().at(-1)).toBe('원인')
    expect(valueOf('원인')).toBe('DB')
  })

  it('AC-24 키보드로 요소에 포커스를 주면 뜨고, Esc 로 닫히고, 그 블록에 머무는 동안 다시 뜨지 않는다', () => {
    renderApp()

    act(() => block('캐시').focus())
    expect(within(screen.getByRole('tooltip')).getByText('캐시 · ElastiCache')).toBeVisible()
    expect(block('캐시')).toHaveAttribute('aria-describedby', screen.getByRole('tooltip').id)

    fireEvent.keyDown(block('캐시'), { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(block('캐시')).toHaveFocus()

    hover('캐시')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('AC-24 Esc 로 닫은 뒤 포커스가 나갔다 돌아오면 다시 뜨고, 포커스가 나가면 사라진다', () => {
    renderApp()
    act(() => block('캐시').focus())
    fireEvent.keyDown(block('캐시'), { key: 'Escape' })

    act(() => block('DB').focus())
    expect(within(screen.getByRole('tooltip')).getByText('DB · RDS 작게 · 동시 8')).toBeVisible()
    act(() => block('캐시').focus())
    expect(within(screen.getByRole('tooltip')).getByText('캐시 · ElastiCache')).toBeVisible()

    act(() => block('캐시').blur())
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('AC-24 터치로 누르면 뜨고, 손가락을 떼도 남고, 다른 곳을 누르면 사라진다', () => {
    renderApp()

    fireEvent.pointerDown(block('DB'), { pointerType: 'touch', clientX: 100, clientY: 120 })
    fireEvent.pointerLeave(block('DB'), { pointerType: 'touch' })
    expect(within(screen.getByRole('tooltip')).getByText('DB · RDS 작게 · 동시 8')).toBeVisible()

    fireEvent.pointerDown(screen.getByRole('region', { name: '캔버스' }), { pointerType: 'touch', clientX: 5, clientY: 5 })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('AC-24 터치로 누른 채 조금 움직였다 떼도 남는다(터치의 움직임은 포인터 따라가기가 아니다)', () => {
    renderApp()

    fireEvent.pointerDown(block('DB'), { pointerType: 'touch', clientX: 100, clientY: 120 })
    fireEvent.pointerMove(block('DB'), { pointerType: 'touch', clientX: 103, clientY: 121 })
    fireEvent.pointerLeave(block('DB'), { pointerType: 'touch' })

    expect(within(screen.getByRole('tooltip')).getByText('DB · RDS 작게 · 동시 8')).toBeVisible()
  })

  it('AC-24 터치로 다른 요소를 누르면 그 요소로 바뀐다', () => {
    renderApp()
    fireEvent.pointerDown(block('DB'), { pointerType: 'touch', clientX: 100, clientY: 120 })

    fireEvent.pointerDown(block('캐시'), { pointerType: 'touch', clientX: 300, clientY: 120 })

    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
    expect(within(screen.getByRole('tooltip')).getByText('캐시 · ElastiCache')).toBeVisible()
  })

  it('포인터로 뜬 것과 포커스로 뜬 것이 동시에 둘 뜨지 않는다(하나만)', () => {
    renderApp()
    hover('DB')

    act(() => block('캐시').focus())

    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
    expect(within(screen.getByRole('tooltip')).getByText('캐시 · ElastiCache')).toBeVisible()
    expect(block('DB')).not.toHaveAttribute('aria-describedby')
  })
})
