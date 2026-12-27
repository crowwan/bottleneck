// SPEC-019 리전에 나누기(#364): 앱에서 Route 53 을 놓고 잇고 정책을 바꾸는 것. 몫의 계산은 src/sim/routes.test.ts, 실제 배치는 e2e/route53.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { DEFAULT_CLUSTER, createElement, seoulOnly } from './sim/products'
import type { Architecture } from './sim/architecture'
import { connect } from './sim/testing'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'
import { SAVE_DELAY_MS } from './workspace/deferredSaver'
import { CURRENT_KEY, loadWorkspace } from './workspace/storage'

const place = (id: string, name: string, x: number, y: number) => ({ id, name, x, y })
const [USER, DNS, SEOUL, VIRGINIA] = [
  createElement('user', place('user', '사용자', 0, 0)),
  createElement('route53', place('dns', 'Route 53', 200, 0)),
  createElement('alb', place('seoul', '서울 ALB', 500, 0)),
  createElement('alb', place('virginia', '버지니아 ALB', 500, 900), 'r1'),
]
const SPLIT: Architecture = {
  duration: 300,
  regions: [...seoulOnly(), { id: 'r1', code: 'us-east-1', cluster: DEFAULT_CLUSTER }],
  elements: [USER, DNS, SEOUL, VIRGINIA],
  connections: [connect('user', 'dns'), connect('dns', 'seoul'), connect('dns', 'virginia', { primary: true })],
}

function open(architecture: Architecture) {
  const frames = manualFrames()
  const timer = manualTimer()
  const storage = memoryStorage()
  render(
    <App
      initialDocument={{ name: '나누기', architecture, modified: false }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(true)}
      storage={storage}
      timer={timer}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return { frames, timer, storage }
}

const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
const block = (name: string) => canvas().getByRole('group', { name: new RegExp(`^${name},`) })
const card = () => within(screen.getByRole('region', { name: '고른 것' }))
const policy = () => card().getByRole('combobox', { name: '정책' })

// 1초쯤 돌린다(프레임 하나의 걸음에는 상한이 있다)
function runOneSecond(frames: ManualFrames): void {
  for (let count = 0; count < 20; count += 1) act(() => frames.advance(50))
}

describe('SPEC-019 리전에 나누기 — 놓고 고르기', () => {
  it('AC-1 숫자 키 8 로 놓으면 고른 상태가 되고 카드에 정책 칸이 있다', () => {
    open({ ...SPLIT, regions: seoulOnly(), elements: [USER, SEOUL], connections: [connect('user', 'seoul')] })
    fireEvent.keyDown(document.body, { code: 'Digit8', key: '8' })

    expect(block('Route 53')).toHaveAccessibleName(/고름$/)
    expect(policy()).toHaveDisplayValue('지연 기반')
    expect(within(policy()).getAllByRole('option').map((option) => option.textContent)).toEqual(['지연 기반', '가중치', '장애 조치'])
    // 제품이 하나뿐이고 알아보기의 글은 아직 없다
    expect(card().queryByRole('combobox', { name: '제품' })).not.toBeInTheDocument()
    expect(card().queryByRole('button', { name: '알아보기' })).not.toBeInTheDocument()
  })

  it('AC-3 나가는 연결이 없으면 블록에 "연결 없음", 카드에 까닭이 보이고, 이으면 사라진다. 그대로 저장했다 열어도 열린다', () => {
    const { timer, storage } = open({ ...SPLIT, connections: [connect('user', 'dns')] })
    expect(block('Route 53')).toHaveAccessibleName('Route 53, 연결 없음, 초당 0')
    fireEvent.click(block('Route 53'))
    expect(card().getByText('Route 53 에서 나가는 연결이 없습니다')).toBeInTheDocument()

    fireEvent.change(policy(), { target: { value: 'weighted' } })
    act(() => timer.advance(SAVE_DELAY_MS))
    expect(storage.getItem(CURRENT_KEY)).not.toBeNull()
    const { workspace, unreadable } = loadWorkspace(storage)
    expect(unreadable).toBe(false)
    expect(workspace.current.architecture.elements[1].settings).toMatchObject({ policy: 'weighted' })
  })

  it('AC-3 나가는 연결이 있으면 알리지 않는다', () => {
    open(SPLIT)
    fireEvent.click(block('Route 53'))
    expect(card().queryByText('Route 53 에서 나가는 연결이 없습니다')).not.toBeInTheDocument()
    expect(block('Route 53')).toHaveAccessibleName(/^Route 53, 괜찮음, 초당/)
  })

  it('AC-8 도는 동안 정책을 바꾸면 시각은 이어지고 이어서 새 정책으로 나뉜다', () => {
    const { frames } = open(SPLIT)
    const usages = () => ['서울 ALB', '버지니아 ALB'].map((name) => block(name).getAttribute('aria-label')?.match(/사용률 (\d+%)/)?.[1])
    runOneSecond(frames)
    expect(usages()).toEqual(['10%', '0%'])

    fireEvent.click(block('Route 53'))
    fireEvent.change(policy(), { target: { value: 'weighted' } })
    runOneSecond(frames)
    expect(usages()).toEqual(['5%', '5%'])
    fireEvent.change(policy(), { target: { value: 'failover' } })
    runOneSecond(frames)
    expect(usages()).toEqual(['0%', '10%'])
    expect(screen.getByRole('timer', { name: '지난 시간' })).toHaveTextContent('0:03')
  })

  it('Route 53 에서 나가는 연결을 고르면 비율 · 타임아웃 · 재시도의 칸이 없고, 들어오는 연결에는 있다', () => {
    open(SPLIT)
    fireEvent.click(canvas().getByRole('img', { name: '호출: Route 53에서 서울 ALB까지' }))
    expect(card().queryAllByRole('textbox')).toEqual([])
    fireEvent.click(canvas().getByRole('img', { name: '호출: 사용자에서 Route 53까지' }))
    expect(card().getByRole('button', { name: '호출' })).toBeInTheDocument()
  })
})

describe('SPEC-020 리전 장애 — 상태 확인의 칸', () => {
  const elapsed = () => screen.getByRole('timer', { name: '지난 시간' })

  function openGroup() {
    const opened = open(SPLIT)
    fireEvent.click(block('Route 53'))
    fireEvent.click(card().getByRole('button', { name: '상태 확인' }))
    return opened
  }

  it('접힌 채 "30초 × 3번"이 보이고, 펼쳐 간격을 바꾸면 식이 바뀌며 처음부터 다시 센다. 되돌리기 한 번에 돌아온다', () => {
    const { frames } = open(SPLIT)
    fireEvent.click(block('Route 53'))
    expect(card().getByText('30초 × 3번')).toBeInTheDocument()
    fireEvent.click(card().getByRole('button', { name: '상태 확인' }))
    expect(card().getByRole('switch', { name: '상태 확인' })).toBeChecked()
    expect(card().getByText('넘어가는 데 150초 = 30초 × 3번 + TTL 60초')).toBeInTheDocument()

    for (let count = 0; count < 2; count += 1) runOneSecond(frames)
    expect(elapsed()).toHaveTextContent('0:02')
    fireEvent.change(card().getByRole('combobox', { name: '간격' }), { target: { value: '10' } })
    expect(card().getByText('넘어가는 데 90초 = 10초 × 3번 + TTL 60초')).toBeInTheDocument()
    expect(elapsed()).toHaveTextContent('0:00')

    fireEvent.click(screen.getByRole('button', { name: /^되돌리기/ }))
    expect(card().getByText('넘어가는 데 150초 = 30초 × 3번 + TTL 60초')).toBeInTheDocument()
  })

  it('실패 임계값은 1~10 의 정수만 받고, 끄면 칸이 사라진다', () => {
    openGroup()
    const threshold = card().getByRole('textbox', { name: /^실패 임계값/ })
    fireEvent.change(threshold, { target: { value: '11' } })
    fireEvent.keyDown(threshold, { key: 'Enter' })
    expect(card().getByText('1~10 사이의 정수만 받습니다')).toBeInTheDocument()
    fireEvent.change(threshold, { target: { value: '5' } })
    fireEvent.keyDown(threshold, { key: 'Enter' })
    expect(card().getByText('넘어가는 데 210초 = 30초 × 5번 + TTL 60초')).toBeInTheDocument()

    fireEvent.click(card().getByRole('switch', { name: '상태 확인' }))
    expect(card().queryByRole('combobox', { name: '간격' })).not.toBeInTheDocument()
    expect(card().queryByText(/^넘어가는 데/)).not.toBeInTheDocument()
  })
})
