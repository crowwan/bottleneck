// SPEC-024 배포를 걸기(#414): 카드의 "지금 배포"와 시각에 묶인 값이 도는 계산에 이어지는 것.
// 묶음의 칸은 src/panel/SelectedPanel.test.tsx, 셈은 src/sim/rollout.test.ts, 고리는 src/loop/simLoop.test.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { setLanguage } from './language/language'
import type { Architecture } from './sim/architecture'
import { exampleById } from './sim/examples'
import { seoulOnly } from './sim/products'
import { compute, connect, source } from './sim/testing'
import { openGroup } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility } from './test/frames'
import { memoryStorage } from './test/storage'

// 파드 여덟이 노드 둘에 꽉 찬 API 서버
const SERVICE: Architecture = { duration: 300, regions: seoulOnly(), elements: [source('사용자', 100), { ...compute('API', { count: 8 }), x: 300 }], connections: [connect('사용자', 'API')] }

function open(architecture = SERVICE) {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ name: '배포', architecture, modified: false }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth()}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  fireEvent.click(within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: /^API( 서버)?,/ }))
  openGroup('배포')
  // 1배로 계산의 시각을 옮긴다. 프레임 하나가 열 걸음(0.5초)이다
  return { step: () => act(() => frames.advance(50)), pass: (seconds: number) => act(() => { for (let count = 0; count < seconds * 2; count += 1) frames.advance(500) }) }
}

const card = () => within(screen.getByRole('region', { name: '고른 것' }))
const rolloutButton = () => card().getByRole('button', { name: /^(지금 배포|배포 중)$/ })
const elapsed = () => screen.getByRole('timer', { name: '지난 시간' }).textContent
const clickButton = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const pods = () => card().getByRole('img', { name: /^EKS 클러스터\. / }).getAttribute('aria-label')

describe('SPEC-024 배포를 걸기 — 지금 배포', () => {
  it('AC-3 누르면 단추가 꺼지고 이름이 "배포 중"이다. 되돌리기에 들지 않고, 끝나면 다시 누를 수 있다', () => {
    const { pass } = open()
    pass(1)
    expect(rolloutButton()).toHaveTextContent('지금 배포')
    fireEvent.click(rolloutButton())
    expect(rolloutButton()).toHaveTextContent('배포 중')
    expect(rolloutButton()).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled()
    pass(20)
    fireEvent.click(rolloutButton()) // 꺼져 있어 아무 일도 없다
    expect(rolloutButton()).toHaveTextContent('배포 중')
    pass(120)
    expect(rolloutButton()).toHaveTextContent('지금 배포')
    expect(rolloutButton()).not.toHaveAttribute('aria-disabled')
  })

  it('AC-3 "처음부터"를 누르면 없던 일이 된다', () => {
    const { pass } = open()
    pass(1)
    fireEvent.click(rolloutButton())
    pass(5)
    clickButton('처음부터')
    expect(rolloutButton()).toHaveTextContent('지금 배포')
    pass(5)
    expect(rolloutButton()).toHaveTextContent('지금 배포')
  })

  it('AC-3 멈춘 동안 누르면 클러스터가 다음 한 걸음의 모습으로 바뀌고, 지난 시간은 그대로다', () => {
    const { pass, step } = open()
    openGroup('클러스터')
    pass(3)
    clickButton('멈춤')
    const before = pods()
    const at = elapsed()
    fireEvent.click(rolloutButton())
    expect(rolloutButton()).toHaveTextContent('배포 중')
    expect(pods()).not.toBe(before)
    const shown = pods()
    expect(elapsed()).toBe(at)
    // 이어 가면 그 모습이 된다
    clickButton('이어 가기')
    step()
    step()
    expect(pods()).toBe(shown)
  })

  it('단추에 포커스가 가면 실제의 명령 한 줄이 뜬다', () => {
    open()
    fireEvent.focus(rolloutButton())
    expect(rolloutButton()).toHaveAccessibleDescription('kubectl rollout restart')
  })
})

describe('SPEC-024 배포를 걸기 — 적어 둔 시각', () => {
  function commit(name: string, value: string): void {
    const field = card().getByRole('textbox', { name })
    fireEvent.change(field, { target: { value } })
    fireEvent.keyDown(field, { key: 'Enter' })
  }

  it('AC-2 켜거나 시작을 바꾸면 처음부터 다시 돌고 그 시각에 배포가 시작한다. maxSurge · maxUnavailable 을 바꾸면 이어 돈다', () => {
    const { pass } = open()
    pass(5)
    fireEvent.click(card().getByRole('switch', { name: '배포' }))
    expect(elapsed()).toMatch(/^0:00/)
    pass(4)
    commit('시작', '10')
    expect(elapsed()).toMatch(/^0:00/)
    pass(8)
    commit('maxSurge', '50')
    commit('maxUnavailable', '0')
    expect(elapsed()).toMatch(/^0:08/)
    expect(rolloutButton()).toHaveTextContent('지금 배포')
    pass(3)
    expect(rolloutButton()).toHaveTextContent('배포 중')
  })

  it('영어 화면에서는 묶음과 단추가 영어다', () => {
    open()
    act(() => setLanguage('en'))
    const selection = within(screen.getByRole('region', { name: 'Selection' }))
    expect(selection.getByRole('switch', { name: 'Rollout' })).toBeInTheDocument()
    expect(selection.getByRole('button', { name: 'Roll out now' })).toBeInTheDocument()
    expect(selection.getByText('Changing the start restarts the test')).toBeInTheDocument()
  })
})

describe('SPEC-024 보기 — 도는 계산에 이어진 것', () => {
  const SCHEDULED: Architecture = {
    ...SERVICE,
    elements: SERVICE.elements.map((element) => (element.kind === 'compute' ? { ...element, settings: { ...element.settings, rollout: { enabled: true, start: 10, maxSurge: 25, maxUnavailable: 25 } } } : element)),
  }
  const overloaded = (architecture: Architecture): Architecture => ({ ...architecture, elements: architecture.elements.map((element) => (element.kind === 'source' ? { ...source('사용자', 900) } : element)) })
  const block = () => within(screen.getByRole('region', { name: '캔버스' })).getByRole('group', { name: /^API,/ })
  const group = () => within(card().getByRole('group', { name: '배포' }))
  const graph = () => within(card().getByRole('img', { name: '시간에 따른 들어오는 양과 처리 한도' }))
  const legend = () => within(card().getByRole('img', { name: /^EKS 클러스터\. / })).queryByText('새 버전')
  // 띠에는 역할이 없다(그림 하나)
  const newPods = () => card().getByRole('img', { name: /^EKS 클러스터\. / }).querySelectorAll('[data-box] [data-new]').length

  it('AC-14 AC-15 AC-16 적어 둔 시각에 띠 · 범례 · 배지 · 묶음의 한 줄이 같이 나타나고, 끝나면 걸린 시간만 남는다', () => {
    const { pass } = open(SCHEDULED)
    openGroup('클러스터')
    pass(9)
    expect(group().getByText('아직 배포하지 않았습니다')).toBeInTheDocument()
    expect([legend(), newPods()]).toEqual([null, 0])
    expect(block()).toHaveAccessibleName(/^API, 괜찮음/)
    pass(2)
    expect(group().getByText('새 버전 4/8 · Ready 6/8')).toBeInTheDocument()
    expect(legend()).toBeInTheDocument()
    expect(newPods()).toBe(4)
    expect(block()).toHaveAccessibleName(/^API, 배포 중/)
    pass(200)
    expect(group().getByText(/^배포에 \d분/)).toBeInTheDocument()
    expect(group().queryByText(/실패한 요청/)).toBeNull()
    expect([legend(), newPods()]).toEqual([null, 0])
    expect(block()).toHaveAccessibleName(/^API, 괜찮음/)
    clickButton('처음부터')
    expect(group().getByText('아직 배포하지 않았습니다')).toBeInTheDocument()
  })

  it('AC-16 접힌 한 줄은 진행 중에만 "배포 중 · 새 버전 n/N"으로 바뀐다', () => {
    const { pass } = open(SCHEDULED)
    const head = card().getByRole('button', { name: '배포' })
    fireEvent.click(head)
    expect(head).toHaveAccessibleDescription('0:10 · 25% · 25%')
    pass(11)
    expect(head).toHaveAccessibleDescription('배포 중 · 새 버전 4/8')
    pass(200)
    expect(head).toHaveAccessibleDescription('0:10 · 25% · 25%')
  })

  it('AC-16 배포 동안 받지 못한 요청이 있었으면 끝난 뒤에 한 줄이 더 있고, 다음 배포가 시작하면 없다', () => {
    const { pass } = open(overloaded(SCHEDULED)) // 파드 여섯의 한도(초당 800)를 넘는다
    pass(60)
    expect(group().queryByText(/실패한 요청/)).toBeNull()
    pass(150)
    expect(group().getByText(/^배포에 /)).toBeInTheDocument()
    expect(group().getByText(/^배포 동안 실패한 요청 약 [\d,]+건$/)).toBeInTheDocument()
    fireEvent.click(rolloutButton())
    pass(1)
    expect(group().getByText(/^새 버전 /)).toBeInTheDocument()
    expect(group().queryByText(/실패한 요청/)).toBeNull()
  })

  it('AC-14 AC-15 AC-16 멈춘 동안 "지금 배포"를 누르면 띠 · 배지 · 한 줄이 다음 한 걸음의 모습으로 같이 바뀐다', () => {
    const { pass } = open()
    openGroup('클러스터')
    pass(3)
    clickButton('멈춤')
    fireEvent.click(rolloutButton())
    // 새 파드 둘은 아직 자리를 기다린다
    expect(newPods()).toBe(2)
    expect(legend()).toBeInTheDocument()
    expect(block()).toHaveAccessibleName(/^API, 배포 중/)
    expect(group().getByText('새 버전 2/8 · Ready 8/8')).toBeInTheDocument()
  })

  it('AC-17 고른 Deployment 의 그래프에 적어 둔 시작의 점선이 있다가, 배포가 시작하면 구간이 깔리고 끝난 뒤에도 남는다', () => {
    const { pass } = open(SCHEDULED)
    const image = () => card().getByRole('img', { name: '시간에 따른 들어오는 양과 처리 한도' })
    expect(image().querySelectorAll('.graph-rollout-start')).toHaveLength(1)
    expect(graph().queryByText('배포')).toBeNull()
    pass(15)
    expect(image().querySelectorAll('.graph-rollout-start')).toHaveLength(0)
    expect(graph().getByText('배포')).toBeInTheDocument()
    pass(200)
    expect(graph().getByText('배포')).toBeInTheDocument()
    clickButton('처음부터')
    expect(image().querySelectorAll('.graph-rollout-start')).toHaveLength(1)
    expect(graph().queryByText('배포')).toBeNull()
  })

  it('AC-18 배포의 ScalingReplicaSet 줄에 새 버전을 늘린 것인지 옛 버전을 줄인 것인지 풀이가 뜬다', () => {
    const { pass } = open(SCHEDULED)
    openGroup('Events')
    pass(11)
    const tips = card()
      .getAllByRole('listitem')
      .filter((line) => line.textContent?.includes('ScalingReplicaSet'))
      .map((line) => {
        fireEvent.pointerEnter(line)
        const text = screen.getByRole('tooltip').textContent
        fireEvent.pointerLeave(line)
        return text
      })
    expect(tips).toEqual([expect.stringContaining('배포: 새 버전의 파드를 2 에서 4 로 늘렸다'), expect.stringContaining('배포: 옛 버전의 파드를 8 에서 6 으로 줄였다'), expect.stringContaining('배포: 새 버전의 파드를 0 에서 2 로 늘렸다')])
  })

  it('AC-20 영어 화면에서는 멈춘 채로 바꿔도 한 줄 · 배지 · 범례 · 구간이 영어다', () => {
    const { pass } = open(SCHEDULED)
    openGroup('클러스터')
    pass(15)
    clickButton('멈춤')
    act(() => setLanguage('en'))
    const selection = within(screen.getByRole('region', { name: 'Selection' }))
    expect(selection.getByText(/^New version \d\/8 · Ready \d\/8$/)).toBeInTheDocument()
    expect(selection.getByText('New version')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /^API, Rolling out/ })).toBeInTheDocument()
    expect(within(selection.getByRole('img', { name: 'Incoming requests and capacity over time' })).getByText('Rollout')).toBeInTheDocument()
  })
})

describe('SPEC-024 예시 열째 — 카드의 배포', () => {
  it('AC-21 그대로 돌리면 배포에 1분 5초가 걸리고 실패한 요청이 있고, maxUnavailable 을 0% 로 바꿔 다시 돌리면 2분이 걸리고 실패가 없다', () => {
    const { pass } = open(exampleById('rollingUpdate').architecture)
    pass(80)
    expect(card().getByText(/^새 버전 \d\/8 · Ready 6\/8$/)).toBeInTheDocument()
    pass(60)
    expect(card().getByText('배포에 1분 5초')).toBeInTheDocument()
    expect(card().getByText('배포 동안 실패한 요청 약 1,400건')).toBeInTheDocument()

    const field = card().getByRole('textbox', { name: 'maxUnavailable' })
    fireEvent.change(field, { target: { value: '0' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    clickButton('처음부터')
    pass(80)
    expect(card().getByText(/^새 버전 \d\/8 · Ready 8\/8$/)).toBeInTheDocument()
    pass(110)
    expect(card().getByText('배포에 2분')).toBeInTheDocument()
    expect(card().queryByText(/실패한 요청/)).not.toBeInTheDocument()
  })
})
