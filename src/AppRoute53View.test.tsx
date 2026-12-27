// SPEC-019 리전에 나누기(#365): Route 53 의 카드의 리전마다의 줄과, 도는 계산을 따라가는 값. 글자를 만드는 규칙은 src/display/routes.test.ts, 실제 배치는 e2e/route53-view.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { ENTRY_BY_ID } from './learn/entries'
import type { Architecture } from './sim/architecture'
import { routedRegions } from './test/architectures'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'

const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
const block = (name: string) => canvas().getByRole('group', { name: new RegExp(`^${name},`) })
const card = () => within(screen.getByRole('region', { name: '고른 것' }))
const rows = () => within(card().getByRole('list', { name: '리전마다 가는 양' })).getAllByRole('listitem')
const row = (index: number) => within(rows()[index])
const weight = (region: string) => card().getByRole('textbox', { name: `${region} 가중치` })

function openRoute53(architecture: Architecture): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ name: '나누기', architecture, modified: false }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth(true)}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  runOneSecond(frames)
  fireEvent.click(block('Route 53'))
  return frames
}

// 칸에 치고 Enter
function commit(field: HTMLElement, value: string): void {
  fireEvent.change(field, { target: { value } })
  fireEvent.keyDown(field, { key: 'Enter' })
}

// 1초쯤 돌린다(프레임 하나의 걸음에는 상한이 있다)
function runOneSecond(frames: ManualFrames): void {
  for (let count = 0; count < 20; count += 1) act(() => frames.advance(50))
}

describe('SPEC-019 보기 — Route 53 의 카드', () => {
  it('AC-10 정책 칸 아래에 리전마다 한 줄: 이름, 지금 가는 양, 사용자 위치마다의 지연', () => {
    openRoute53(routedRegions())
    expect(rows()).toHaveLength(2)
    for (const text of ['서울', '초당 300', '한국 같은 곳 · 미국 동부 177ms']) expect(row(0).getByText(text)).toBeInTheDocument()
    for (const text of ['버지니아', '초당 200', '한국 177ms · 미국 동부 같은 곳']) expect(row(1).getByText(text)).toBeInTheDocument()
    const policy = card().getByRole('combobox', { name: '정책' })
    expect(policy.compareDocumentPosition(rows()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(card().queryByRole('textbox', { name: /가중치$/ })).not.toBeInTheDocument()
  })

  it('AC-10 가중치: 칸을 고치면 비율이 바로, 가는 양이 다음 걸음부터 바뀐다. 모두 0 이면 비율이 고르다', () => {
    const frames = openRoute53(routedRegions('weighted'))
    expect(row(0).getByText('50%')).toBeInTheDocument()
    commit(weight('버지니아'), '25')
    expect(row(0).getByText('80%')).toBeInTheDocument()
    expect(row(1).getByText('20%')).toBeInTheDocument()
    runOneSecond(frames)
    expect(row(0).getByText('초당 400')).toBeInTheDocument()
    expect(row(1).getByText('초당 100')).toBeInTheDocument()

    for (const region of ['서울', '버지니아']) {
      commit(weight(region), '0')
    }
    expect(row(0).getByText('50%')).toBeInTheDocument()
    expect(row(1).getByText('50%')).toBeInTheDocument()
  })

  it.each(['weighted', 'failover'] as const)('AC-13 리전을 복제하면(%s) 새 리전이 카드의 줄로 바로 보인다: 가중치는 같고 비율이 다시 나뉘며, 장애 조치면 예비다', (policy) => {
    const frames = openRoute53(routedRegions(policy))
    fireEvent.click(canvas().getByRole('button', { name: '서울 리전 복제' }))
    fireEvent.click(screen.getByRole('button', { name: 'eu-central-1 · 프랑크푸르트' }))
    fireEvent.click(block('Route 53'))
    expect(rows()).toHaveLength(3)
    expect(row(2).getByText('프랑크푸르트')).toBeInTheDocument()
    if (policy === 'weighted') {
      for (const region of ['서울', '버지니아', '프랑크푸르트']) expect(weight(region)).toHaveValue('100')
      expect(row(0).getByText('33%')).toBeInTheDocument()
      expect(row(2).getByText('33%')).toBeInTheDocument()
    } else {
      expect(row(0).getByText('주')).toBeInTheDocument()
      expect(row(2).getByRole('button', { name: '프랑크푸르트 주로' })).toBeInTheDocument()
    }
    runOneSecond(frames)
    expect(row(2).getByText(policy === 'weighted' ? '초당 167' : '초당 0')).toBeInTheDocument()
  })

  it('AC-10 가중치는 0~255 의 정수만 받고, 받지 않으면 칸 아래에 알린다', () => {
    openRoute53(routedRegions('weighted'))
    for (const typed of ['256', '1.5']) {
      commit(weight('서울'), typed)
      expect(weight('서울')).toBeInvalid()
      expect(weight('서울')).toHaveAccessibleDescription(/0~255 사이의 정수만 받습니다/)
    }
    fireEvent.blur(weight('서울'))
    expect(weight('서울')).toHaveValue('100')
    expect(row(0).getByText('50%')).toBeInTheDocument()
  })

  it('AC-10 장애 조치: 예비 줄의 "주로"를 누르면 주가 바뀌고, 다음 걸음부터 그리로 간다. 되돌리면 돌아온다', () => {
    const frames = openRoute53(routedRegions('failover'))
    expect(row(0).getByText('주')).toBeInTheDocument()
    expect(row(0).queryByRole('button')).not.toBeInTheDocument()
    expect(row(1).queryByText('주')).not.toBeInTheDocument()
    expect(row(1).getByText('초당 0')).toBeInTheDocument()
    expect(card().getAllByRole('button', { name: /주로$/ })).toHaveLength(1)

    fireEvent.click(card().getByRole('button', { name: '버지니아 주로' }))
    expect(row(0).queryByText('주')).not.toBeInTheDocument()
    expect(row(0).getByRole('button', { name: '서울 주로' })).toBeInTheDocument()
    expect(row(1).getByText('주')).toBeInTheDocument()
    // 누른 단추가 사라져도 키보드의 자리를 잃지 않는다
    expect(rows()[1]).toHaveFocus()
    runOneSecond(frames)
    expect(row(0).getByText('초당 0')).toBeInTheDocument()
    expect(row(1).getByText('초당 500')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(card().getByRole('button', { name: '버지니아 주로' })).toBeInTheDocument()
  })

  it('AC-10 정책을 오가도 적어 둔 가중치가 그대로 보인다', () => {
    openRoute53(routedRegions('weighted'))
    commit(weight('서울'), '30')
    const policy = card().getByRole('combobox', { name: '정책' })
    fireEvent.change(policy, { target: { value: 'failover' } })
    expect(card().queryByRole('textbox', { name: '서울 가중치' })).not.toBeInTheDocument()
    fireEvent.change(policy, { target: { value: 'weighted' } })
    expect(weight('서울')).toHaveValue('30')
  })

  it('AC-10 정책 → 리전마다의 줄 → 상태 확인 → 알아보기 차례이고, 블록과 그래프 판에 있는 지나가는 양은 카드에 되풀이하지 않는다: 지금 구역도 그래프도 없다', () => {
    openRoute53(routedRegions())
    const check = card().getByRole('button', { name: '상태 확인' })
    expect(rows()[1].compareDocumentPosition(check) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(check.compareDocumentPosition(card().getByRole('button', { name: '알아보기' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(block('Route 53')).toHaveAccessibleName(/초당 500, 고름$/)
    expect(card().queryByRole('group', { name: '지금' })).not.toBeInTheDocument()
    expect(card().queryByText('지나가는 양')).not.toBeInTheDocument()
    expect(card().queryByRole('group', { name: '그래프' })).not.toBeInTheDocument()
  })

  it('AC-15 묶음 "알아보기"는 "Route 53" 글이고 "더 보기"로 창이 열린다. 정책 칸 옆 단추는 어느 정책이든 "라우팅 정책" 글을 연다', () => {
    openRoute53(routedRegions())
    const learnWindow = () => within(screen.getByRole('dialog', { name: '알아보기' }))
    const title = () => learnWindow().getByRole('heading', { level: 3 })
    expect(card().getByRole('button', { name: '알아보기' })).toHaveAccessibleDescription(ENTRY_BY_ID.route53.one)
    fireEvent.click(card().getByRole('button', { name: '알아보기' }))
    fireEvent.click(card().getByRole('button', { name: 'Route 53 더 보기' }))
    expect(title()).toHaveTextContent('Route 53')
    fireEvent.click(learnWindow().getByRole('button', { name: '닫기' }))

    fireEvent.change(card().getByRole('combobox', { name: '정책' }), { target: { value: 'failover' } })
    fireEvent.click(card().getByRole('button', { name: '라우팅 정책 알아보기' }))
    expect(title()).toHaveTextContent('라우팅 정책')
  })

  it('나가는 연결이 없으면 줄이 없다', () => {
    const architecture = routedRegions()
    openRoute53({ ...architecture, connections: architecture.connections.filter(({ from }) => from !== 'dns') })
    expect(card().queryByRole('list', { name: '리전마다 가는 양' })).not.toBeInTheDocument()
  })
})
