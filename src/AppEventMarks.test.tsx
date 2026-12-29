// SPEC-023 그래프의 표식과 알아보기 단추(#412): 어디에 서고 무엇이 뜨는가, 키보드, 누르면 고르는 것, 리전 둘, 사라질 때의 포커스.
// 모으기와 글자의 규칙은 src/graph/eventMarkData.test.ts, 실제 자리와 색은 e2e/event-marks.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { setLanguage } from './language/language'
import type { Architecture } from './sim/architecture'
import { exampleById } from './sim/examples'
import { twoRegions } from './test/architectures'
import { openGraph, openGroup, queryCard } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { koreanLeft } from './test/koreanLeft'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const API = exampleById('autoscaleApi').architecture

// 두 리전의 API 서버가 저마다 는다
function growingRegions(): Architecture {
  const base = twoRegions()
  return {
    ...base,
    elements: base.elements.map((element) => {
      if (element.kind === 'source') return { ...element, settings: { ...element.settings, requestsPerSecond: 1500 } }
      if (element.kind !== 'compute' || element.settings.autoscale === null) return element
      return { ...element, settings: { ...element.settings, count: 2, autoscale: { ...element.settings.autoscale, enabled: true, min: 2, max: 40 } } }
    }),
  }
}

function advance(frames: ManualFrames, seconds: number): void {
  act(() => {
    for (let frame = 0; frame < Math.round(seconds / 0.6); frame += 1) frames.advance(37.5)
  })
}

function start(architecture: Architecture, seconds: number, wide = true): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...documentFromExample(exampleById('autoscaleApi')), architecture }}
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
  act(() => frames.advance(0))
  openGraph()
  advance(frames, seconds)
  return frames
}

const layer = () => screen.getByRole('group', { name: 'Events 의 시각' })
const marks = () => within(layer()).queryAllByRole('button')
const mark = (name: RegExp) => within(layer()).getByRole('button', { name })
const tip = () => screen.queryByRole('tooltip')?.textContent ?? null
const key = (name: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key: name, code: name })
const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
function card() {
  const shown = queryCard()
  if (shown === null) throw new Error('카드가 없다')
  return within(shown)
}
const eventsHead = () => card().getByRole('button', { name: 'Events' })

describe('SPEC-023 그래프의 표식', () => {
  it('AC-18 줄이 남은 시각의 자리에 표식이 서고 Warning 이 든 것만 갈린다. 줄이 없는 동안에는 없고, 보이는 글자가 없다', () => {
    const frames = start(API, 60)
    expect(marks()).toEqual([])
    advance(frames, 80)
    expect(marks().map((button) => [button.getAttribute('aria-label')?.split(' ')[0], button.style.left, button.dataset.warning !== undefined])).toEqual([
      ['1:15', '25%', true],
      ['1:30', '30%', true],
      ['1:35', '31.667%', false],
      ['2:15', '45%', true],
    ])
    expect(layer()).toHaveTextContent('')
  })

  it('AC-18 시험 길이를 넘겨 이어 돌면 축과 같이 밀리고 축 밖의 것은 없어진다', () => {
    const frames = start(API, 300)
    const first = mark(/^1:15 /)
    fireEvent.click(screen.getByRole('button', { name: '끝 값으로 이어 가기' }))
    advance(frames, 60)
    expect(Number.parseFloat(first.style.left)).toBeLessThan(6)
    advance(frames, 30)
    expect(screen.queryByRole('button', { name: /^1:15 — / })).toBeNull()
  })

  it('AC-19 올리면 시각과 reason 들이 한 줄로 뜨고 벗어나면 사라진다', () => {
    start(API, 140)
    const first = marks()[0]
    fireEvent.pointerEnter(first, { pointerType: 'mouse', clientX: 10, clientY: 10 })
    expect(tip()).toMatch(/^1:15 — SuccessfulRescale · ScalingReplicaSet · Scheduled.* · FailedScheduling ×\d · 외 \d$/)
    expect(first).toHaveAccessibleName(tip() ?? '')
    fireEvent.pointerLeave(first, { pointerType: 'mouse' })
    expect(tip()).toBeNull()
  })

  it('AC-19 탭 멈춤은 하나이고 ← → 로 옮기면 그 표식의 한 줄이 뜬다. 고른 블록은 움직이지 않고, 나갔다 오면 있던 표식이다', () => {
    start(API, 140)
    fireEvent.click(canvas().getByRole('group', { name: /^API 서버,/ }))
    const stops = () => marks().filter((button) => button.tabIndex === 0)
    expect(stops()).toEqual([marks()[0]])
    act(() => marks()[0].focus())
    key('ArrowLeft')
    expect(marks()[0]).toHaveFocus()
    for (let index = 1; index < marks().length; index += 1) {
      key('ArrowRight')
      expect(marks()[index]).toHaveFocus()
      expect(stops()).toEqual([marks()[index]])
      expect(tip()).toBe(marks()[index].getAttribute('aria-label'))
    }
    key('ArrowRight')
    key('ArrowLeft')
    expect(marks()[marks().length - 2]).toHaveFocus()
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
    act(() => eventsHead().focus())
    expect(tip()).toBeNull()
    expect(stops()).toEqual([marks()[marks().length - 2]])
  })

  it('AC-19 누르면 클러스터가 골라지고 Events 가 펴진다. 이미 펴 있으면 그대로다. 포커스는 표식에 있다', () => {
    start(API, 140)
    expect(queryCard()).toBeNull()
    fireEvent.click(marks()[1])
    expect(card().getByRole('heading', { level: 2 })).toHaveTextContent('EKS 클러스터')
    expect(eventsHead()).toHaveAttribute('aria-expanded', 'true')
    expect(card().getByRole('list', { name: 'Events' })).toBeInTheDocument()
    expect(marks()[1]).toHaveFocus()
    fireEvent.click(marks()[2])
    expect(eventsHead()).toHaveAttribute('aria-expanded', 'true')
  })

  it('AC-19 안쪽 화면에서 누르면 바깥으로 나가지 않고 그 화면의 클러스터 카드에서 펴진다', () => {
    start(API, 140)
    fireEvent.click(canvas().getByRole('button', { name: '클러스터 안으로 들어가기' }))
    openGroup('노드')
    fireEvent.click(within(card().getByRole('list', { name: '노드' })).getByRole('button', { name: /^노드 2 / }))
    expect(card().getByRole('heading')).toHaveTextContent('노드 2')
    fireEvent.click(marks()[0])
    expect(card().getByRole('heading', { level: 2 })).toHaveTextContent('EKS 클러스터')
    expect(eventsHead()).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: '흐름으로' })).toBeInTheDocument()
  })

  it('AC-18 AC-19 리전이 둘이면 리전마다 한 줄이고 앞에 리전 이름이 붙으며, 누른 것의 클러스터가 골라진다. 안쪽 화면에서는 그 클러스터의 것만 있다', () => {
    start(growingRegions(), 60)
    const rowOf = (button: HTMLElement) => button.style.getPropertyValue('--event-row')
    for (const [name, row] of [['서울', '0'], ['버지니아', '1']] as const) {
      const own = marks().filter((button) => button.getAttribute('aria-label')?.startsWith(`${name} 0:`))
      expect(own.length).toBeGreaterThan(1)
      expect(new Set(own.map(rowOf))).toEqual(new Set([row]))
      fireEvent.click(own[0])
      expect(card().getByRole('heading', { level: 2 })).toHaveTextContent(`${name} · EKS 클러스터`)
      expect(eventsHead()).toHaveAttribute('aria-expanded', 'true')
    }
    fireEvent.keyDown(document.body, { key: 'e', code: 'KeyE' })
    expect(marks().length).toBeGreaterThan(1)
    for (const button of marks()) expect(button.getAttribute('aria-label')).toMatch(/^버지니아 /)
  })

  it('Deployment 가 없는 문서의 그래프 판에는 표식의 층이 없다', () => {
    start({ ...API, elements: API.elements.filter(({ kind }) => kind !== 'compute'), connections: [] }, 6)
    expect(screen.queryByRole('group', { name: 'Events 의 시각' })).toBeNull()
  })

  it('좁은 화면의 그래프 띠에는 표식이 없다', () => {
    start(API, 100, false)
    expect(screen.getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Events 의 시각' })).toBeNull()
  })

  it('포커스가 있는 표식이 처음부터로 사라지면 표식의 무리가 포커스를 받고, 다시 생기면 ← → 로 들어간다', () => {
    const frames = start(API, 100)
    act(() => marks()[0].focus())
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'r', code: 'KeyR' })
    expect(marks()).toEqual([])
    expect(layer()).toHaveFocus()
    expect(tip()).toBeNull()
    advance(frames, 100)
    key('ArrowRight')
    expect(marks()[0]).toHaveFocus()
  })

  it('AC-21 언어를 바꾸면 무리의 이름과 뜨는 한 줄이 영어다', () => {
    start(API, 140)
    act(() => setLanguage('en'))
    const group = screen.getByRole('group', { name: 'Events timeline' })
    expect(within(group).getAllByRole('button')[0]).toHaveAccessibleName(/ · \+\d more$/)
    expect(koreanLeft(group)).toEqual([])
  })
})

describe('SPEC-023 카드의 Events — 알아보기 단추와 포커스', () => {
  it('AC-20 묶음의 머리의 단추가 접혀 있어도 있고, 알아보기 창을 "Events"로 연다. Deployment · 클러스터 · 노드의 카드가 같다', () => {
    start(API, 140)
    const opens = () => {
      expect(eventsHead()).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(card().getByRole('button', { name: 'Events 알아보기' }))
      const dialog = screen.getByRole('dialog', { name: '알아보기' })
      expect(within(dialog).getByRole('heading', { level: 3 })).toHaveTextContent('Events')
      fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    }
    fireEvent.click(canvas().getByRole('group', { name: /^API 서버,/ }))
    opens()
    fireEvent.click(canvas().getByRole('button', { name: /^EKS 클러스터/ }))
    opens()
    fireEvent.click(canvas().getByRole('button', { name: '클러스터 안으로 들어가기' }))
    openGroup('노드')
    fireEvent.click(within(card().getByRole('list', { name: '노드' })).getByRole('button', { name: /^노드 2 / }))
    opens()
  })

  it('목록에 포커스가 있는 채로 처음부터를 눌러 줄이 비면 묶음의 머리가 포커스를 받는다', () => {
    const frames = start(API, 100)
    fireEvent.click(canvas().getByRole('group', { name: /^API 서버,/ }))
    openGroup('Events')
    act(() => within(card().getByRole('list', { name: 'Events' })).getAllByRole('listitem')[1].focus())
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'r', code: 'KeyR' })
    expect(card().getByText('No events')).toBeInTheDocument()
    expect(eventsHead()).toHaveFocus()

    // 한 번 돌려준 뒤에는 다른 곳에서 사라진 포커스를 가로채지 않는다
    advance(frames, 100)
    act(() => marks()[0].focus())
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'r', code: 'KeyR' })
    expect(layer()).toHaveFocus()
  })

  it('포커스가 목록 밖에 있으면 줄이 비어도 옮기지 않는다', () => {
    start(API, 100)
    fireEvent.click(canvas().getByRole('group', { name: /^API 서버,/ }))
    openGroup('Events')
    const rows = within(card().getByRole('list', { name: 'Events' })).getAllByRole('listitem')
    act(() => rows[0].focus())
    act(() => rows[0].blur())
    fireEvent.keyDown(document.body, { key: 'r', code: 'KeyR' })
    expect(document.body).toHaveFocus()
  })
})
