// SPEC-020 리전 장애 보기(#370): 앱에서 장애를 걸고, 걸린 동안이 틀 · 블록 · 카드 · 그래프 · 클러스터 안의 경로에서 읽힌다.
// 값의 규칙은 src/display · src/graph 의 테스트, 실제 색과 굵기 · 프레임은 e2e/region-outage.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { regionOutage, routedRegions } from './test/architectures'
import { openGraph } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'

function open(architecture: Architecture) {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ name: '장애', architecture, modified: false }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(true)}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  // 1배로 계산의 시각을 옮긴다. 프레임 하나가 열 걸음(0.5초)이다
  return { pass: (seconds: number) => act(() => { for (let count = 0; count < seconds * 2; count += 1) frames.advance(500) }) }
}

const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
const card = () => within(screen.getByRole('region', { name: '고른 것' }))
const regionLabel = (name: RegExp) => canvas().getByRole('button', { name })
const pickSeoul = () => fireEvent.click(regionLabel(/^리전 ap-northeast-2/))
const toggle = () => card().getByRole('switch', { name: '장애' })
const field = (name: string) => card().getByRole('textbox', { name })
const elapsed = () => screen.getByRole('timer', { name: '지난 시간' }).textContent

function commit(name: string, value: string): void {
  fireEvent.change(field(name), { target: { value } })
  fireEvent.keyDown(field(name), { key: 'Enter' })
}

describe('SPEC-020 장애를 걸기 — 리전의 카드', () => {
  it('AC-1 켜면 시작 60초 · 길이 120초이고 처음부터 다시 돈다. 끄면 칸이 사라지고, 되돌리기 한 번에 돌아온다', () => {
    const { pass } = open(routedRegions())
    pass(3)
    pickSeoul()
    expect(toggle()).not.toBeChecked()
    expect(card().queryByRole('textbox', { name: '시작' })).not.toBeInTheDocument()
    expect(card().getByText('바꾸면 처음부터 다시 돕니다')).toBeInTheDocument()

    fireEvent.click(toggle())
    expect(toggle()).toBeChecked()
    expect([field('시작'), field('길이')].map((input) => input.getAttribute('value'))).toEqual(['60', '120'])
    pass(0.5)
    expect(elapsed()).toMatch(/^0:00/)

    fireEvent.click(toggle())
    expect(card().queryByRole('textbox', { name: '시작' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(toggle()).toBeChecked()
  })

  it('AC-1 "끝까지"를 켜면 길이 칸이 없고, 끄면 기본 길이로 돌아온다', () => {
    open(regionOutage('latency', { start: 30, length: 50 }))
    pickSeoul()
    const toEnd = card().getByRole('switch', { name: '끝까지' })
    expect(field('길이')).toHaveValue('50')
    fireEvent.click(toEnd)
    expect(toEnd).toBeChecked()
    expect(card().queryByRole('textbox', { name: '길이' })).not.toBeInTheDocument()
    fireEvent.click(toEnd)
    expect(field('길이')).toHaveValue('120')
    expect(field('시작')).toHaveValue('30')
  })

  it('AC-1 받지 않는 값은 그 문서의 시험 길이로 알린다', () => {
    open(regionOutage())
    pickSeoul()
    commit('시작', '301')
    expect(field('시작')).toHaveAccessibleDescription(/0~300 사이의 정수만 받습니다/)
    fireEvent.click(card().getByRole('switch', { name: '끝까지' }))
    commit('길이', '9')
    expect(field('길이')).toHaveAccessibleDescription(/10 이상의 정수만 받습니다/)
  })

  it('AC-16 장애가 시작된 뒤 실패한 요청의 수가 적히고, 고친 뒤에는 사라진다', () => {
    const { pass } = open(regionOutage('latency', { start: 5, length: null }))
    pickSeoul()
    pass(4)
    expect(card().queryByText(/실패한 요청/)).not.toBeInTheDocument()
    pass(10)
    expect(card().getByText(/^이 장애로 실패한 요청 약 3,\d00건$/)).toBeInTheDocument()
    commit('시작', '20')
    pass(1)
    expect(card().queryByText(/실패한 요청/)).not.toBeInTheDocument()
  })
})

describe('SPEC-020 보기 — 장애 동안의 캔버스와 카드', () => {
  it('AC-12 이름표 끝에 "장애"가 붙고 블록이 "리전 장애"로 읽힌다. 다른 리전은 그대로이고, 끝나면 돌아온다', () => {
    const { pass } = open(regionOutage('latency', { start: 5, length: 10 }))
    pass(4)
    expect(regionLabel(/^리전 ap-northeast-2 · 서울$/)).toBeInTheDocument()
    pass(2)
    expect(regionLabel(/^리전 ap-northeast-2 · 서울 · 장애$/)).toBeInTheDocument()
    expect(regionLabel(/^리전 us-east-1 · 버지니아$/)).toBeInTheDocument()
    expect(canvas().getAllByRole('group', { name: /^API 서버, 리전 장애, 사용률 없음$/ })).toHaveLength(1)
    pass(10)
    expect(regionLabel(/^리전 ap-northeast-2 · 서울$/)).toBeInTheDocument()
    expect(canvas().queryByRole('group', { name: /리전 장애/ })).not.toBeInTheDocument()
  })

  it('AC-15 Route 53 의 카드의 줄에서 가는 양에 이어 건강함이 바뀐다', () => {
    const { pass } = open(regionOutage('latency', { start: 5, length: null }))
    fireEvent.click(canvas().getByRole('group', { name: /^Route 53,/ }))
    const seoul = () => within(card().getByRole('list', { name: '리전마다 가는 양' })).getAllByRole('listitem')[0]
    pass(3)
    expect(within(seoul()).getByText('초당 300')).toBeInTheDocument()
    pass(33)
    expect(within(seoul()).getByText('초당 300 · 확인 중 1/3')).toBeInTheDocument()
    pass(60)
    expect(within(seoul()).getByText(/^초당 2\d\d.* · 건강하지 않음$/)).toBeInTheDocument()
  })

  it('AC-14 돌리기 전에는 구간만, 돌면 세로선이 선다', () => {
    const { pass } = open(regionOutage())
    openGraph()
    const graph = () => screen.getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' })
    expect(within(graph()).getByText('장애')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '장애의 시각' })).not.toBeInTheDocument()
    pass(2)
    const marks = within(screen.getByRole('group', { name: '장애의 시각' })).getAllByRole('button')
    expect(marks.map((mark) => mark.getAttribute('aria-label'))).toEqual(['판정 2:30 — 상태 확인이 3번 실패', '다 넘어감 3:30 — DNS 캐시가 모두 끝남'])
  })

  it('클러스터 안에 있는 동안 그 리전의 장애가 시작하면 경로에 "장애"가 붙는다', () => {
    const { pass } = open(regionOutage('latency', { start: 5, length: 10 }))
    fireEvent.click(canvas().getByRole('button', { name: '서울 클러스터 안으로 들어가기' }))
    const place = () => within(screen.getByRole('navigation', { name: '지금 있는 곳' }))
    pass(3)
    expect(place().getByText('서울 · EKS 클러스터')).toBeInTheDocument()
    pass(3)
    expect(place().getByText('서울 · EKS 클러스터 · 장애')).toBeInTheDocument()
    pass(10)
    expect(place().getByText('서울 · EKS 클러스터')).toBeInTheDocument()
  })
})
