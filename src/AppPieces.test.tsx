// SPEC-014 요약 조각 · 조작 조각 · 트래픽 판(#306). 한 줄에 드는지, 굵기와 채운 면처럼 실제 모양이 필요한 것은 e2e/pieces.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { exampleById } from './sim/examples'
import { createElement } from './sim/products'
import { openTraffic, queryTraffic } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames, type ManualScreenWidth } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const FIRST = documentFromExample(exampleById('asyncQueue'))
const TWO_SOURCES: Architecture = {
  ...FIRST.architecture,
  elements: [...FIRST.architecture.elements, createElement('user', { id: 'second', name: '배치', x: 0, y: 600 })],
}
const NO_SOURCE: Architecture = { ...FIRST.architecture, elements: [], connections: [] }
// 없는 요소로 가는 연결이 있어 검사를 통과하지 못하는 아키텍처
const BROKEN: Architecture = {
  ...FIRST.architecture,
  connections: FIRST.architecture.connections.map((connection, index) => (index === 0 ? { ...connection, to: 'nowhere' } : connection)),
}

type Options = { architecture?: Architecture; screenWidth?: ManualScreenWidth }

function renderApp({ architecture = FIRST.architecture, screenWidth = manualScreenWidth(true) }: Options = {}): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...FIRST, architecture }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={screenWidth}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return frames
}

const summary = () => screen.getByRole('region', { name: '요약' })
const controls = () => screen.getByRole('region', { name: '조작' })
const trafficButton = () => within(controls()).getByRole('button', { name: '모양 · 길이' })
const undo = () => fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))

// 숫자 칸에 값을 넣고 Enter
function enter(field: HTMLElement, text: string): void {
  fireEvent.change(field, { target: { value: text } })
  fireEvent.keyDown(field, { key: 'Enter' })
}

// 조작 조각의 숫자 칸과 슬라이더(트래픽 판의 것은 빼고). 판은 조각 안에 뜨므로 앞의 것이 조각의 것이다
const pieceNumber = () => within(controls()).getAllByRole('textbox')[0]
const pieceSlider = () => within(controls()).getAllByRole('slider')[0]

describe('SPEC-014 요약 조각', () => {
  it('AC-14 맨 앞이 먼저 무너진 곳이고, 없으면 "모두 버팀"이다', () => {
    const frames = renderApp()
    const answer = within(summary()).getByRole('status')
    expect(answer).toHaveTextContent(/^모두 버팀$/)
    expect(summary()).toHaveTextContent(/^모두 버팀/)

    enter(pieceNumber(), '1500')
    fireEvent.click(screen.getByRole('radio', { name: '16배' }))
    act(() => {
      for (let frame = 0; frame < 100; frame += 1) frames.advance(37.5)
    })
    expect(answer).toHaveTextContent(/^먼저 무너진 곳 DB$/)
    expect(summary()).toHaveTextContent(/^먼저 무너진 곳 DB응답 시간 .+오류율 .+\$[\d.]+\/시간/)
  })

  it('AC-15 폭 1024 미만에서는 응답 시간과 오류율이 없고 답과 비용만 있다', () => {
    renderApp({ screenWidth: manualScreenWidth(true, false) })
    expect(within(summary()).getByRole('status')).toHaveTextContent('모두 버팀')
    expect(within(summary()).getByRole('button', { name: /^비용/ })).toBeInTheDocument()
    expect(within(summary()).queryByText('응답 시간')).not.toBeInTheDocument()
    expect(within(summary()).queryByText('오류율')).not.toBeInTheDocument()
  })

  it('문제 목록 화면은 돌 계산이 없어 버텼다고 하지 않고 값마다 "—"다', () => {
    renderApp({ architecture: BROKEN })
    expect(summary()).toHaveTextContent('먼저 무너진 곳 —응답 시간 —오류율 —')
  })
})

describe('SPEC-014 조작 조각', () => {
  it('왼쪽부터 멈춤 · 처음부터 · 지난 시간 · 빠르기 · 트래픽 · "모양 · 길이" 차례다. 지난 시간은 시험 길이와 같이 보인다', () => {
    renderApp()
    const piece = within(controls())
    const order = [
      piece.getByRole('button', { name: '멈춤' }),
      piece.getByRole('button', { name: '처음부터' }),
      piece.getByRole('timer', { name: '지난 시간' }),
      piece.getByRole('radiogroup', { name: '빠르기' }),
      piece.getByRole('slider', { name: '사용자 트래픽' }),
      piece.getByRole('textbox', { name: '사용자 초당 요청 수' }),
      trafficButton(),
    ]
    order.slice(1).forEach((next, index) => expect(order[index].compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0))
    expect(controls()).toHaveTextContent('0:00 / 5:00')
    // 모양과 시험 길이는 판에만 있다
    expect(piece.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('폭 1024 미만에서는 슬라이더 없이 숫자 칸만 있다', () => {
    renderApp({ screenWidth: manualScreenWidth(true, false) })
    expect(within(controls()).queryByRole('slider')).not.toBeInTheDocument()
    expect(within(controls()).getByRole('textbox', { name: '사용자 초당 요청 수' })).toHaveValue('500')
  })

  it('AC-19 발생원이 둘이면 조각에는 첫 발생원의 것만 있고, 둘째는 트래픽 판에서 고친다', () => {
    renderApp({ architecture: TWO_SOURCES })
    expect(within(controls()).getAllByRole('slider').map((slider) => slider.getAttribute('aria-label'))).toEqual(['사용자 트래픽'])
    expect(within(controls()).getAllByRole('textbox')).toHaveLength(1)

    const sheet = within(openTraffic())
    enter(sheet.getByRole('textbox', { name: '배치 초당 요청 수' }), '700')
    expect(sheet.getByRole('slider', { name: '배치 트래픽' })).toHaveValue('700')
    expect(pieceNumber()).toHaveValue('500')
  })

  it('발생원이 없으면 트래픽 자리는 비고, 판에는 시험 길이만 있다', () => {
    renderApp({ architecture: NO_SOURCE })
    expect(within(controls()).queryByRole('slider')).not.toBeInTheDocument()
    expect(within(controls()).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(openTraffic()).getAllByRole('combobox')).toEqual([screen.getByRole('combobox', { name: '시험 길이' })])
  })

  it('문제 목록 화면에서는 같은 한 줄이 꺼져 있고 트래픽 판도 열리지 않는다', () => {
    renderApp({ architecture: BROKEN })
    const names = within(controls()).getAllByRole('button').map((button) => button.textContent)
    expect(names).toHaveLength(3)
    for (const button of within(controls()).getAllByRole('button')) expect(button).toBeDisabled()
    for (const radio of within(controls()).getAllByRole('radio')) expect(radio).toBeDisabled()
    expect(trafficButton()).toBeDisabled()
  })
})

describe('SPEC-014 트래픽 판', () => {
  it('AC-17 단추를 누르면 발생원마다의 슬라이더 · 숫자 칸 · 모양과 시험 길이가 있는 판이 뜨고, 포커스가 판으로 간다', () => {
    renderApp({ architecture: TWO_SOURCES })
    expect(trafficButton()).toHaveAttribute('aria-expanded', 'false')

    const sheet = openTraffic()
    expect(trafficButton()).toHaveAttribute('aria-expanded', 'true')
    expect(trafficButton()).toHaveAttribute('aria-controls', sheet.id)
    expect(sheet).toHaveFocus()
    for (const name of ['사용자', '배치']) {
      expect(within(sheet).getByRole('slider', { name: `${name} 트래픽` })).toBeInTheDocument()
      expect(within(sheet).getByRole('textbox', { name: `${name} 초당 요청 수` })).toBeInTheDocument()
      expect(within(sheet).getByRole('combobox', { name: `${name} 모양` })).toBeInTheDocument()
    }
    expect(within(sheet).getAllByRole('combobox').at(-1)).toBe(within(sheet).getByRole('combobox', { name: '시험 길이' }))

    fireEvent.click(trafficButton())
    expect(queryTraffic()).toBeNull()
    expect(trafficButton()).toHaveFocus()
  })

  it('AC-17 Esc 로 닫히고 포커스가 단추로 돌아온다. 고른 것은 풀리지 않고, 판 안의 Delete 는 고른 것을 지우지 않는다', () => {
    renderApp()
    fireEvent.click(screen.getByRole('group', { name: /^DB,/ }))
    const slider = within(openTraffic()).getByRole('slider')
    slider.focus()
    fireEvent.keyDown(slider, { code: 'Delete', key: 'Delete' })
    expect(screen.getByRole('group', { name: /^DB,/ })).toBeInTheDocument()

    fireEvent.keyDown(slider, { code: 'Escape', key: 'Escape' })
    expect(queryTraffic()).toBeNull()
    expect(trafficButton()).toHaveFocus()
    expect(screen.getByRole('region', { name: '고른 것' })).toBeInTheDocument()
  })

  it('AC-17 밖을 누르면 닫히고 포커스가 단추로 돌아온다. 누른 곳이 포커스를 받는 것이면 그대로 둔다', () => {
    renderApp()
    openTraffic()
    fireEvent.pointerDown(document.body)
    expect(queryTraffic()).toBeNull()
    fireEvent.pointerUp(document.body)
    expect(trafficButton()).toHaveFocus()

    openTraffic()
    const reset = screen.getByRole('button', { name: '처음부터' })
    fireEvent.pointerDown(reset)
    reset.focus()
    fireEvent.pointerUp(reset)
    expect(queryTraffic()).toBeNull()
    expect(reset).toHaveFocus()
  })

  it('AC-18 조각과 판의 숫자 칸 · 슬라이더가 같은 값이다. 한쪽에서 늘린 슬라이더의 끝도 같다', () => {
    renderApp()
    const sheet = within(openTraffic())
    enter(pieceNumber(), '3000')
    expect(sheet.getByRole('textbox')).toHaveValue('3000')
    expect(sheet.getByRole('slider')).toHaveValue('3000')

    enter(sheet.getByRole('textbox'), '700')
    expect(pieceNumber()).toHaveValue('700')
    expect(pieceSlider()).toHaveValue('700')
    for (const slider of within(controls()).getAllByRole('slider')) expect(slider).toHaveAttribute('max', '3000')
  })

  it('치던 숫자의 Esc 는 글자만 버리고, 한 번 더 누르면 판이 닫힌다', () => {
    renderApp()
    const field = within(openTraffic()).getByRole('textbox')
    field.focus()
    fireEvent.change(field, { target: { value: '900' } })
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(field).toHaveValue('500')
    expect(queryTraffic()).not.toBeNull()

    fireEvent.keyDown(field, { key: 'Escape' })
    expect(queryTraffic()).toBeNull()
    expect(pieceNumber()).toHaveValue('500')
  })

  it('치던 숫자는 밖을 눌러 닫을 때 반영된다', () => {
    renderApp()
    const field = within(openTraffic()).getByRole('textbox')
    field.focus()
    fireEvent.change(field, { target: { value: '900' } })
    fireEvent.pointerDown(document.body)
    expect(pieceNumber()).toHaveValue('900')
  })

  it.each([
    ['조각', () => pieceSlider()],
    ['판', () => within(openTraffic()).getByRole('slider')],
  ])('슬라이더를 끌고 놓은 것이 되돌리기 한 단계다: %s', (_name, sliderOf) => {
    renderApp()
    const slider = sliderOf()
    for (const value of ['600', '800', '1000']) fireEvent.change(slider, { target: { value } })
    fireEvent.pointerUp(slider)
    expect(pieceNumber()).toHaveValue('1000')

    undo()
    expect(pieceNumber()).toHaveValue('500')
  })

  it('판의 시험 길이를 바꾸면 조각의 글자가 따라 바뀐다', () => {
    renderApp()
    fireEvent.change(within(openTraffic()).getByRole('combobox', { name: '시험 길이' }), { target: { value: '600' } })
    expect(controls()).toHaveTextContent('0:00 / 10:00')
  })

  it('판을 연 채 폭이 760 아래로 좁아지면 닫힌 것으로 친다(좁은 화면의 단축키가 막히지 않는다)', () => {
    const screenWidth = manualScreenWidth(true)
    renderApp({ screenWidth })
    openTraffic()
    act(() => screenWidth.set(false))
    fireEvent.keyDown(document.body, { code: 'Space', key: ' ' })
    expect(screen.getByRole('button', { name: '이어 가기' })).toBeInTheDocument()

    act(() => screenWidth.set(true))
    expect(queryTraffic()).toBeNull()
  })
})
