// SPEC-023 카드의 Events(#411): 어느 카드에 어느 줄이 있는가, 줄의 모양과 풀이, 키보드, 서른 줄, 노드의 이름, 언어.
// 줄이 생기는 것과 글자는 src/events 의 테스트, 실제 배치(말줄임 · 넘침 · 포커스 링)와 프레임은 e2e/events.spec.ts
import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import { Profiler, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { App } from './App'
import { createEventsStore } from './events/eventsStore'
import { setLanguage } from './language/language'
import { createSimLoop } from './loop/simLoop'
import { LiveEventsGroup } from './panel/LiveEventsGroup'
import { useGroupFolds } from './panel/useGroupFolds'
import { FIRST_REGION_ID, type Architecture } from './sim/architecture'
import { exampleById } from './sim/examples'
import { NODE_METHOD_DEFAULTS } from './sim/methods'
import { withNodes } from './sim/testing'
import { largeCluster } from './test/architectures'
import { openGroup, queryCard } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { koreanLeft } from './test/koreanLeft'
import { wordTips } from './tip/useWordTip'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

const API = exampleById('autoscaleApi').architecture

// 노드 서른에 Deployment 둘. 파드 하나씩으로 시작해 확인마다 두 배로 늘어, 노드마다의 Scheduled 가 남는다
function growingCluster(): Architecture {
  const base = withNodes(largeCluster(), { min: 30 })
  return {
    ...base,
    elements: base.elements.map((element) =>
      element.kind === 'compute' && element.settings.autoscale !== null ? { ...element, settings: { ...element.settings, count: 1, autoscale: { ...element.settings.autoscale, enabled: true, min: 1, max: 100, interval: 5 } } } : element,
    ),
  }
}

// 계산의 seconds 초까지 돌린다(한 프레임에 0.6초)
function advance(frames: ManualFrames, seconds: number): void {
  act(() => {
    for (let frame = 0; frame < Math.round(seconds / 0.6); frame += 1) frames.advance(37.5)
  })
}

function start(architecture: Architecture = API, seconds = 0): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={{ ...documentFromExample(exampleById('autoscaleApi')), architecture }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth()}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  fireEvent.click(screen.getByRole('radio', { name: '16배' }))
  act(() => frames.advance(0))
  advance(frames, seconds)
  return frames
}

function card() {
  const shown = queryCard()
  if (shown === null) throw new Error('카드가 없다')
  return within(shown)
}

const canvas = () => within(screen.getByRole('region', { name: '캔버스' }))
const pick = (name: string) => fireEvent.click(canvas().getByRole('group', { name: new RegExp(`^${name},`) }))
const pickCluster = () => fireEvent.click(canvas().getByRole('button', { name: /^EKS 클러스터/ }))
const enter = () => fireEvent.click(canvas().getByRole('button', { name: '클러스터 안으로 들어가기' }))
const head = () => card().getByRole('button', { name: 'Events' })
const rows = () => within(card().getByRole('list', { name: 'Events' })).getAllByRole('listitem')
const texts = () => rows().map((row) => row.textContent?.replace(/\s+/g, ' ').trim() ?? '')
const reasons = () => texts().map((text) => /[A-Z]\w+/.exec(text)?.[0])
const tip = () => screen.queryByRole('tooltip')?.textContent ?? null

function pickNode(number: number): void {
  openGroup('노드')
  fireEvent.click(within(card().getByRole('list', { name: '노드' })).getByRole('button', { name: new RegExp(`^노드 ${number} `) }))
}

const RS = 'api-[4-9bcdf]+'
const NODE_2 = 'ip-10-0-2-12.ap-northeast-2.compute.internal'

describe('SPEC-023 카드의 Events — 묶음', () => {
  it('AC-11 Deployment · 클러스터 · 노드의 카드에 접힌 묶음 "Events"가 있고, 한 줄에 줄의 수와 Warning 의 수가 적힌다. 줄이 없으면 "없음"이다', () => {
    const frames = start()
    pick('API 서버')
    expect(head()).toHaveAttribute('aria-expanded', 'false')
    expect(head()).toHaveAccessibleDescription('없음')
    advance(frames, 80)
    expect(head()).toHaveAccessibleDescription(/^\d+ · Warning 1$/)
    expect(within(head()).getByText('Warning 1')).toHaveClass('event-warnings')
    openGroup('Events')
    const all = rows().length
    fireEvent.click(head())
    expect(head()).toHaveAccessibleDescription(`${all} · Warning 1`)

    pickCluster()
    expect(head()).toHaveAccessibleDescription(`${all + 1} · Warning 1`) // 노드의 Launched 까지
    advance(frames, 60)
    enter()
    expect(head()).toHaveAccessibleDescription(/ · Warning \d+$/)
    pickNode(2)
    expect(head()).toHaveAccessibleDescription('2') // Warning 이 없으면 수만
    expect(head()).toHaveAttribute('aria-expanded', 'false')
  })

  it('AC-11 묶음은 설정의 뒤, 알아보기의 앞이고, Deployment 가 아닌 요소의 카드에는 없다', () => {
    start()
    pickCluster()
    const titles = card().getAllByRole('button', { expanded: false }).map((button) => button.getAttribute('aria-labelledby') && button.textContent?.replace(/▾.*/, ''))
    expect(titles.slice(-3)).toEqual(['노드 확장', 'Events', '알아보기'])
    for (const name of ['사용자', 'ALB', 'DB']) {
      pick(name)
      expect(card().queryByRole('button', { name: 'Events' }), name).toBeNull()
    }
  })

  it('AC-12 Deployment 의 카드에는 그 Deployment 의 줄만, 노드의 카드에는 그 노드의 줄만, 클러스터의 카드에는 모두 있다. 안쪽 화면의 카드도 같다', () => {
    start(API, 140)
    pick('API 서버')
    openGroup('Events')
    const deployment = texts()
    expect(new Set(reasons())).toEqual(new Set(['SuccessfulRescale', 'ScalingReplicaSet', 'Scheduled', 'FailedScheduling', 'Nominated', 'Started']))
    pickCluster()
    const cluster = texts() // 펼침은 카드 사이에서 이어진다
    expect(cluster.filter((text) => !/nodeclaim\/default-\w+ Status|NodeReady/.test(text))).toEqual(deployment)

    enter()
    expect(texts()).toEqual(cluster)
    pickNode(2)
    const node = texts()
    expect(reasons()).toEqual(['NodeReady', 'Launched'])
    expect(node.every((text) => cluster.includes(text))).toBe(true)
    fireEvent.click(card().getByRole('button', { name: '클러스터 설정' }))
    fireEvent.click(within(card().getByRole('list', { name: 'Deployment' })).getByRole('button', { name: /^API 서버 / }))
    expect(texts()).toEqual(deployment)
  })

  it('AC-10 처음부터를 누르거나 다른 문서를 열면 비고, 줄이 없으면 "No events" 한 줄이다', () => {
    const frames = start(API, 100)
    pick('API 서버')
    openGroup('Events')
    expect(rows().length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: '처음부터' }))
    expect(card().queryByRole('list', { name: 'Events' })).toBeNull()
    expect(card().getByText('No events')).toBeInTheDocument()

    advance(frames, 100)
    expect(rows().length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /^자동 확장하는 API/ }))
    fireEvent.click(screen.getByRole('button', { name: exampleById('sharedNodes').name }))
    act(() => frames.advance(0))
    pickCluster()
    expect(card().getByText('No events')).toBeInTheDocument()
  })

  it('도는 중에 고른 Deployment 를 지워도 깨지지 않고, 그 줄은 클러스터의 카드에 남는다', () => {
    const frames = start(growingCluster(), 60)
    pick('API')
    openGroup('Events')
    // 노드의 줄이 아니라 Deployment 의 것(파드의 이름은 다른 Deployment 와 겹치지 않는다)
    const mine = () => {
      for (let more = card().queryByRole('button', { name: '앞의 것 더 보기' }); more !== null; more = card().queryByRole('button', { name: '앞의 것 더 보기' })) fireEvent.click(more)
      return texts().filter((text) => / (deployment|horizontalpodautoscaler|pod)\/api\b/.test(text))
    }
    const before = mine()
    expect(before.length).toBeGreaterThan(5)
    fireEvent.click(card().getByRole('button', { name: '지우기' }))
    advance(frames, 30)
    pickCluster()
    expect(mine()).toEqual(before)
  })
})

describe('SPEC-023 카드의 Events — 줄', () => {
  it('AC-13 줄은 새 것이 위이고 시각 · reason · 오브젝트 · 메시지가 보이며, Warning 인 줄은 reason 의 색으로 갈린다', () => {
    start(API, 80)
    pick('API 서버')
    openGroup('Events')
    const shown = texts()
    expect(shown.at(-1)).toMatch(/^1:15 SuccessfulRescale horizontalpodautoscaler\/api New size: \d+; reason: cpu resource utilization \(percentage of request\) above target$/)
    expect(shown.at(-2)).toMatch(new RegExp(`^1:15 ScalingReplicaSet deployment/api Scaled up replica set ${RS} from \\d+ to \\d+$`))
    const failed = rows().filter((row) => row.dataset.warning !== undefined)
    expect(failed).toHaveLength(1)
    expect(failed[0]).toHaveTextContent(new RegExp(`^1:15 FailedScheduling pod/${RS}-\\w{5}( ×\\d+)? 0/1 nodes are available: 1 Insufficient cpu\\. preemption: `))
    // 묶은 줄의 수
    expect(within(card().getByRole('list', { name: 'Events' })).getAllByText(/^×\d+$/).length).toBeGreaterThan(0)
  })

  it('AC-9 AC-13 되풀이한 줄은 새로 쌓이지 않고 위로 올라오며, 시각 곁에 횟수와 처음부터의 시간이 있다', () => {
    const frames = start(withNodes(API, { method: 'clusterAutoscaler', ...NODE_METHOD_DEFAULTS.clusterAutoscaler.values, max: 2 }), 95)
    pick('API 서버')
    openGroup('Events')
    const capped = () => texts().filter((text) => text.includes('NotTriggerScaleUp'))
    expect(capped()[0]).toMatch(/^1:30 NotTrigger/)
    advance(frames, 120)
    expect(capped()).toHaveLength(1)
    expect(texts()[0]).toMatch(/^3:30 \(x13 over 2m\) NotTriggerScaleUp /)
  })

  it('AC-14 줄에 올리면 reason · 오브젝트 · 메시지 전체와 풀이가 뜨고 벗어나면 사라진다', () => {
    start(API, 140)
    pickCluster()
    openGroup('Events')
    const row = rows()[reasons().indexOf('NodeReady')]
    fireEvent.pointerEnter(row, { pointerType: 'mouse', clientX: 10, clientY: 10 })
    expect(tip()).toBe(`NodeReady node/${NODE_2} Node ${NODE_2} status is now: NodeReady 노드 2 가 떠서 파드를 받을 수 있다`)
    expect(row).toHaveAccessibleDescription(tip() ?? '')
    fireEvent.pointerLeave(row, { pointerType: 'mouse' })
    expect(tip()).toBeNull()
  })

  it('AC-14 목록은 탭 멈춤이 하나이고, ↑ ↓ 로 줄을 옮기면 그 줄의 메시지와 풀이가 뜬다. 고른 블록은 움직이지 않는다', () => {
    start(API, 80)
    pick('API 서버')
    openGroup('Events')
    const stops = () => rows().filter((row) => row.tabIndex === 0)
    expect(stops()).toEqual([rows()[0]])
    act(() => rows()[0].focus())
    const key = (name: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key: name, code: name })
    const at = () => rows().findIndex((row) => row === document.activeElement)
    key('ArrowUp') // 맨 위에서는 그대로
    expect(at()).toBe(0)
    for (let index = 1; index < rows().length; index += 1) {
      key('ArrowDown')
      expect(at()).toBe(index)
      expect(stops()).toEqual([rows()[index]])
      expect(tip()).toContain(rows()[index].querySelector('.event-message')?.textContent)
      expect(tip()).toMatch(/[가-힣]/)
    }
    key('ArrowDown') // 맨 아래에서도 그대로
    expect(at()).toBe(rows().length - 1)
    key('ArrowUp')
    expect(at()).toBe(rows().length - 2)
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled() // 옮긴 것이 없다
    fireEvent.keyDown(document.body, { key: 'ArrowDown', code: 'ArrowDown' }) // 목록 밖에서는 블록을 옮기는 키다
    expect(screen.getByRole('button', { name: '되돌리기' })).toBeEnabled()
    // 나가면 다음에는 다시 맨 위의 줄로 들어온다
    act(() => head().focus())
    expect(tip()).toBeNull()
    expect(stops()).toEqual([rows()[0]])
  })

  it('떠 있는 채로 줄이 비워지면 뜬 것도 닫혀, 다음에 뜰 설명을 막지 않는다', () => {
    start(API, 80)
    pick('API 서버')
    openGroup('Events')
    fireEvent.pointerEnter(rows()[0], { pointerType: 'mouse', clientX: 10, clientY: 10 })
    expect(tip()).not.toBeNull()
    fireEvent.keyDown(document.body, { key: 'r', code: 'KeyR' })
    expect(tip()).toBeNull()
    expect(wordTips.getTarget()).toBeNull()
  })

  it('AC-14 ↑ ↓ 로 옮겨 카드가 밀려도, 움직이지 않은 포인터는 포커스로 뜬 것을 가로채지 않는다', () => {
    start(API, 80)
    pick('API 서버')
    openGroup('Events')
    act(() => rows()[1].focus())
    const shown = tip()
    fireEvent.pointerEnter(rows()[3], { pointerType: 'mouse', clientX: 10, clientY: 10 })
    expect(tip()).toBe(shown)
    const moved = createEvent.pointerMove(rows()[3], { pointerType: 'mouse', clientX: 12, clientY: 10 })
    Object.defineProperty(moved, 'movementX', { value: 2 }) // jsdom 의 사건에는 움직인 양이 없다
    fireEvent(rows()[3], moved)
    expect(tip()).not.toBe(shown)
  })

  it('AC-14 도는 동안 새 줄이 위에 생기거나 되풀이한 줄이 올라와도 포커스는 그 줄에 있다', () => {
    const frames = start(withNodes(API, { method: 'clusterAutoscaler', ...NODE_METHOD_DEFAULTS.clusterAutoscaler.values, max: 2 }), 95)
    pick('API 서버')
    openGroup('Events')
    const row = rows()[rows().length - 1]
    act(() => row.focus())
    const count = rows().length
    advance(frames, 120)
    expect(rows().length).toBeGreaterThan(count)
    expect(document.activeElement).toBe(row)
    const repeated = rows()[0]
    act(() => repeated.focus())
    advance(frames, 12)
    expect(document.activeElement).toBe(repeated)
    expect(rows()[0]).toBe(repeated)
  })

  it('AC-15 서른 줄을 넘으면 새 줄부터 서른이 보이고, "앞의 것 더 보기"가 서른씩 더하며, 다 보이면 단추가 없어지고 새로 보인 첫 줄이 포커스를 받는다', () => {
    start(growingCluster(), 60)
    pickCluster()
    const all = Number(/^\d+/.exec(head().querySelector('.panel-fold-summary')?.textContent ?? '')?.[0])
    expect(all).toBeGreaterThan(60)
    openGroup('Events')
    const older = () => card().queryByRole('button', { name: '앞의 것 더 보기' })
    const press = () => {
      const button = older()
      if (button === null) throw new Error('더 볼 것이 없다')
      act(() => button.focus())
      fireEvent.click(button)
    }
    const newest = texts()
    expect(newest).toHaveLength(30)
    press()
    expect(rows()).toHaveLength(60)
    expect(texts().slice(0, 30)).toEqual(newest)
    expect(document.activeElement).toBe(older())
    let shown = 60
    while (older() !== null) {
      shown = rows().length
      press()
    }
    expect(rows()).toHaveLength(all)
    expect(document.activeElement).toBe(rows()[shown])
  })
})

describe('SPEC-023 카드의 Events — 노드의 이름과 언어', () => {
  it('AC-16 노드의 카드에 노드의 이름 한 줄이 있고, 그 노드의 줄에 나오는 이름과 같다', () => {
    start(API, 140)
    enter()
    pickNode(2)
    expect(card().getByRole('heading')).toHaveTextContent('노드 2')
    expect(card().getByText(NODE_2, { exact: true })).toBeInTheDocument()
    openGroup('Events')
    expect(texts()[0]).toBe(`2:15 NodeReady node/${NODE_2} Node ${NODE_2} status is now: NodeReady`)
  })

  it('AC-21 언어를 바꾸면 묶음의 글자와 풀이가 영어이고, 메시지는 그대로이며, 펼친 채다', () => {
    start(API, 140)
    pick('API 서버')
    openGroup('Events')
    const korean = texts()
    act(() => setLanguage('en'))
    expect(head()).toHaveAttribute('aria-expanded', 'true')
    expect(texts()).toEqual(korean)
    for (const row of rows()) {
      act(() => row.focus())
      expect(tip()).toContain(row.querySelector('.event-message')?.textContent)
      expect(koreanLeft(document.querySelector('[role="tooltip"]'))).toEqual([])
    }
    expect(koreanLeft(card().getByRole('group', { name: 'Events' }))).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    fireEvent.click(head())
    expect(head()).toHaveAccessibleDescription('None')
  })
})

describe('SPEC-023 카드의 Events — 다시 그리기', () => {
  it('묶음은 이 카드의 줄이 바뀐 걸음에만 다시 그려진다', () => {
    const frames = manualFrames()
    const loop = createSimLoop(API, { frames, visibility: manualVisibility(), speed: 16 })
    const store = createEventsStore(loop)
    const subject = { type: 'node', number: 2 } as const
    let drawn = 0
    function Harness() {
      const folds = useGroupFolds(null)
      const [open] = useState(() => ({ ...folds, isOpen: () => true }))
      return (
        <Profiler id="events" onRender={() => (drawn += 1)}>
          <LiveEventsGroup events={store} region={FIRST_REGION_ID} subject={subject} folds={open} onLearn={() => undefined} />
        </Profiler>
      )
    }
    render(<Harness />)
    loop.start()
    act(() => frames.advance(0))
    expect(drawn).toBe(1)
    const seen = new Set([store.read(FIRST_REGION_ID, subject)])
    for (let frame = 0; frame < 300; frame += 1) {
      act(() => frames.advance(37.5))
      seen.add(store.read(FIRST_REGION_ID, subject))
    }
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(store.read(FIRST_REGION_ID).length).toBeGreaterThan(8)
    expect(drawn).toBe(3) // 처음, Launched, NodeReady
    expect(seen.size).toBe(3)
  })
})
