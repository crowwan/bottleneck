// SPEC-017 들어가고 나오기(#335): 층, 경로, 키, 바깥의 값, 이어지는 계산, 포커스, 안에서의 조각.
// 키의 규칙은 src/controls/shortcuts.test.ts, 밀기 · 확대의 식은 src/canvas/viewport.test.ts, 캔버스의 자리와 배율 · 전체 보기 · 실제 움직임은 e2e/inside.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import type { Architecture } from './sim/architecture'
import { exampleById } from './sim/examples'
import { createElement } from './sim/products'
import { graphButton, openGroup, queryCard } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'
import { beforeLifecycle } from './test/examplesBeforeLifecycle'
import { documentFromExample } from './workspace/document'

const EXAMPLE = documentFromExample(exampleById('autoscaleApi'))
const NAME = EXAMPLE.name

type Options = { change?: (architecture: Architecture) => Architecture; screenWidth?: ReturnType<typeof manualScreenWidth> }

function renderApp({ change = (architecture) => architecture, screenWidth = manualScreenWidth() }: Options = {}) {
  const frames = manualFrames()
  const view = render(
    <App
      initialDocument={{ ...EXAMPLE, architecture: change(EXAMPLE.architecture) }}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={screenWidth}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  return { frames, unmount: view.unmount }
}

const region = (name: string) => screen.getByRole('region', { name })
const canvas = () => region('캔버스')
const block = (name: string) => within(canvas()).getByRole('group', { name: new RegExp(`^${name},`) })
const head = () => within(canvas()).getByRole('button', { name: /^EKS 클러스터/ })
const picture = () => screen.queryByRole('img', { name: /^EKS 클러스터\. / })
const isInside = () => picture() !== null
const frameEnter = () => within(canvas()).getByRole('button', { name: '클러스터 안으로 들어가기' })
const cardEnter = () => within(region('고른 것')).getByRole('button', { name: '클러스터 안으로 들어가기' })
const leaveButton = () => screen.getByRole('button', { name: '흐름으로' })
const pressE = () => fireEvent.keyDown(document.activeElement ?? document.body, { code: 'KeyE', key: 'e' })
const pressEscape = () => fireEvent.keyDown(document.activeElement ?? document.body, { code: 'Escape', key: 'Escape' })
const pickApi = () => fireEvent.click(block('API 서버'))

function run(frames: ManualFrames, count: number): void {
  for (let frame = 0; frame < count; frame += 1) act(() => frames.advance(37.5))
}

describe('SPEC-017 들어가고 나오기 — 들어가는 길과 나오는 길', () => {
  it.each([
    ['틀의 머리 단추', () => fireEvent.click(frameEnter())],
    ['카드의 단추', () => (pickApi(), fireEvent.click(cardEnter()))],
    ['Deployment 를 고른 채 E', () => (pickApi(), pressE())],
    ['클러스터를 고른 채 E', () => (fireEvent.click(head()), pressE())],
  ])('AC-1 %s 로 들어간다', (_, enter) => {
    renderApp()
    expect(isInside()).toBe(false)
    enter()
    expect(isInside()).toBe(true)
  })

  it.each([
    ['경로의 문서 이름', () => fireEvent.click(within(region('문서')).getByRole('button', { name: NAME }))],
    ['캔버스 단추', () => fireEvent.click(leaveButton())],
    ['Esc', () => pressEscape()],
    ['E', () => pressE()],
  ])('AC-1 %s 로 나온다', (_, leave) => {
    renderApp()
    fireEvent.click(frameEnter())
    leave()
    expect(isInside()).toBe(false)
  })

  it('Deployment 도 클러스터도 고르지 않았으면 E 는 아무 일도 하지 않고, 카드에 들어가는 단추도 없다', () => {
    renderApp()
    pressE()
    expect(isInside()).toBe(false)
    fireEvent.click(block('DB'))
    pressE()
    expect(isInside()).toBe(false)
    expect(within(region('고른 것')).queryByRole('button', { name: '클러스터 안으로 들어가기' })).toBeNull()
  })

  it('창이나 판이 떠 있는 동안 E 와 Esc 는 층을 바꾸지 않는다', () => {
    renderApp()
    fireEvent.click(frameEnter())
    fireEvent.click(screen.getByRole('button', { name: '모양 · 길이' }))
    fireEvent.keyDown(document.body, { code: 'Escape', key: 'Escape' })
    fireEvent.keyDown(document.body, { code: 'KeyE', key: 'e' })
    expect(isInside()).toBe(true)
  })

  it('AC-2 들어가면 문서 조각에 "〈문서 이름〉 › EKS 클러스터"가 있고, 나오면 없다. 안에서 문서 이름은 메뉴를 열지 않는다', () => {
    renderApp()
    expect(within(region('문서')).queryByText('EKS 클러스터')).toBeNull()
    fireEvent.click(frameEnter())
    expect(within(region('문서')).getByRole('navigation', { name: '지금 있는 곳' })).toHaveTextContent(`${NAME}›EKS 클러스터`)

    fireEvent.click(within(region('문서')).getByRole('button', { name: NAME }))
    expect(within(region('문서')).queryByText('EKS 클러스터')).toBeNull()
    expect(screen.queryByRole('group', { name: '이름 메뉴' })).toBeNull()
  })
})

describe('SPEC-017 들어가고 나오기 — 바깥의 값과 계산', () => {
  it('AC-3 DB 를 고른 채 틀의 머리로 들어가면 카드는 클러스터이고, 나오면 다시 DB 다', () => {
    renderApp()
    fireEvent.click(block('DB'))
    fireEvent.click(frameEnter())
    expect(within(region('고른 것')).getByRole('heading', { name: 'EKS 클러스터' })).toBeInTheDocument()

    pressE()
    expect(within(region('고른 것')).getByRole('textbox', { name: '이름' })).toHaveValue('DB')
    expect(block('DB').getAttribute('aria-label')).toMatch(/, 고름$/)
  })

  it('AC-3 고른 것 없이 들어갔다 나오면 고른 것이 없다', () => {
    renderApp()
    fireEvent.click(frameEnter())
    expect(queryCard()).not.toBeNull()
    pressE()
    expect(queryCard()).toBeNull()
  })

  it('AC-3 API 서버를 고른 채 들어가면 그 카드가 그대로 있고, 안에서 클러스터로 바꿔 봐도 나오면 API 서버다', () => {
    renderApp()
    pickApi()
    pressE()
    expect(within(region('고른 것')).getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
    fireEvent.click(within(region('고른 것')).getByRole('button', { name: '클러스터 설정' }))
    expect(within(region('고른 것')).getByRole('heading', { name: 'EKS 클러스터' })).toBeInTheDocument()

    pressE()
    expect(within(region('고른 것')).getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
  })

  it('AC-4 들어갔다 나온 것과 들어가지 않은 것의 지난 시간과 결과가 같다', () => {
    function outcome(visit: boolean): (string | null)[] {
      const { frames, unmount } = renderApp()
      fireEvent.click(screen.getByRole('radio', { name: '16배' }))
      act(() => frames.advance(0))
      run(frames, 60)
      if (visit) {
        fireEvent.click(frameEnter())
        expect(isInside()).toBe(true)
      }
      run(frames, 90)
      if (visit) fireEvent.click(leaveButton())
      const seen = () => [
        screen.getByRole('timer', { name: '지난 시간' }).textContent,
        region('요약').textContent,
        head().getAttribute('aria-label'),
        ...within(canvas()).getAllByRole('group').map((each) => each.getAttribute('aria-label')),
      ]
      const onLeave = seen()
      run(frames, 60)
      const later = seen()
      unmount()
      return [...onLeave, ...later]
    }
    const stayed = outcome(false)
    expect(outcome(true)).toEqual(stayed)
    expect(stayed[0]).toMatch(/^1:/)
  })

  it('안에 있는 동안 바깥의 블록은 걸음마다 다시 그려지지 않고, 나오면 지금 값이 된다', () => {
    const { frames } = renderApp()
    fireEvent.click(screen.getByRole('radio', { name: '16배' }))
    fireEvent.click(frameEnter())
    act(() => frames.advance(0))
    const labels = () => within(canvas()).getAllByRole('group').map((each) => each.getAttribute('aria-label'))
    const before = labels()
    run(frames, 150)
    expect(labels()).toEqual(before)
    fireEvent.click(leaveButton())
    expect(labels()).not.toEqual(before)
  })

  it('AC-5 새로 연 앱은 바깥이다', () => {
    const { unmount } = renderApp()
    fireEvent.click(frameEnter())
    unmount()
    renderApp()
    expect(isInside()).toBe(false)
  })

  it('AC-5 되돌리기로 Deployment 가 하나도 없게 되면 바깥으로 나오고, 다시 하기로 돌아와도 바깥이다', () => {
    renderApp({ change: (architecture) => ({ ...architecture, elements: [createElement('user', { id: 'u', name: '사용자', x: 0, y: 0 })], connections: [] }) })
    fireEvent.click(within(region('놓기')).getByRole('button', { name: /컴퓨트/ }))
    fireEvent.click(frameEnter())
    expect(isInside()).toBe(true)

    fireEvent.keyDown(document.activeElement ?? document.body, { code: 'KeyZ', key: 'z', ctrlKey: true })
    expect(isInside()).toBe(false)
    expect(canvas()).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: '다시 하기' }))
    expect(isInside()).toBe(false)
    expect(frameEnter()).toBeInTheDocument()
  })

  it('안에 있을 때 창이 좁아지면 바깥이고, 다시 넓혀도 바깥이다', () => {
    const screenWidth = manualScreenWidth()
    renderApp({ screenWidth })
    fireEvent.click(frameEnter())
    act(() => screenWidth.set(false))
    act(() => screenWidth.set(true))
    expect(isInside()).toBe(false)
  })

  it('좁은 화면에는 들어가는 길이 없다', () => {
    renderApp({ screenWidth: manualScreenWidth(false) })
    expect(screen.queryByRole('button', { name: '클러스터 안으로 들어가기' })).toBeNull()
  })
})

describe('SPEC-017 들어가고 나오기 — 바뀜과 포커스', () => {
  type Animated = { onfinish: (() => void) | null; cancel: () => void }
  let animations: Animated[] = []

  // jsdom 에는 animate 가 없어 늘 바로 바뀐다. 움직이는 브라우저를 흉내 낸다
  function withAnimations(): void {
    animations = []
    Object.assign(Element.prototype, {
      animate: vi.fn(() => {
        const animation: Animated = { onfinish: null, cancel: vi.fn() }
        animations.push(animation)
        return animation
      }),
    })
  }

  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'animate')
    document.documentElement.style.removeProperty('--motion-layer')
  })

  it('나오는 동안 안쪽 그림이 줄어들며 남아 있다가 끝나면 없어진다. 그동안에도 층은 이미 바깥이다', () => {
    withAnimations()
    renderApp()
    fireEvent.click(frameEnter())
    expect(animations).toHaveLength(1)
    fireEvent.click(leaveButton())
    expect(within(region('문서')).queryByText('EKS 클러스터')).toBeNull()
    expect(animations).toHaveLength(2)
    expect(isInside()).toBe(true)
    act(() => animations[1].onfinish?.())
    expect(isInside()).toBe(false)
  })

  it('AC-6 동작 줄이기를 켜면(시간 0) 움직임 없이 바로 들어가고 나온다', () => {
    withAnimations()
    document.documentElement.style.setProperty('--motion-layer', '0ms')
    renderApp()
    fireEvent.click(frameEnter())
    expect(isInside()).toBe(true)
    fireEvent.click(leaveButton())
    expect(isInside()).toBe(false)
    expect(animations).toHaveLength(0)
  })

  it('AC-7 들어가면 포커스가 그림에 있고, 단추로 들어갔으면 나올 때 그 단추로 돌아온다', () => {
    renderApp()
    fireEvent.click(frameEnter())
    expect(picture()).toHaveFocus()
    fireEvent.click(leaveButton())
    expect(frameEnter()).toHaveFocus()

    pickApi()
    fireEvent.click(cardEnter())
    expect(picture()).toHaveFocus()
    pressEscape()
    expect(cardEnter()).toHaveFocus()
  })

  it('AC-7 E 로 들어갔으면 나올 때 고른 블록으로, 클러스터를 골랐으면 틀의 머리로 돌아온다', () => {
    renderApp()
    pickApi()
    pressE()
    expect(picture()).toHaveFocus()
    pressE()
    expect(block('API 서버')).toHaveFocus()

    fireEvent.click(head())
    pressE()
    pressE()
    expect(head()).toHaveFocus()
  })
})

describe('SPEC-017 들어가고 나오기 — 안에서의 되돌리기', () => {
  it('안에서 고른 Deployment 가 되돌리기로 없어지면 카드가 클러스터로 바뀌고, 카드에 있던 포커스는 그림이 받는다', () => {
    renderApp()
    fireEvent.click(within(region('놓기')).getByRole('button', { name: /컴퓨트/ }))
    pressE()
    const name = within(region('고른 것')).getByRole('textbox', { name: '이름' })
    expect(name).not.toHaveValue('API 서버')
    within(region('고른 것')).getByRole('group', { name: '내용' }).focus()

    fireEvent.keyDown(document.activeElement ?? document.body, { code: 'KeyZ', key: 'z', ctrlKey: true })
    expect(isInside()).toBe(true)
    expect(within(region('고른 것')).getByRole('heading', { name: 'EKS 클러스터' })).toBeInTheDocument()
    expect(picture()).toHaveFocus()
  })
})

describe('SPEC-017 들어가고 나오기 — 안에서의 조각', () => {
  it('AC-19 놓기 조각의 종류는 눌리지 않고, 되돌리기 · 알아보기 · 단축키는 된다. 나오면 다시 눌린다', () => {
    renderApp()
    fireEvent.click(frameEnter())
    const kinds = () => within(screen.getByRole('group', { name: '요소 놓기' })).getAllByRole('button')
    for (const kind of kinds()) expect(kind).toBeDisabled()
    expect(within(region('놓기')).getByRole('button', { name: '단축키' })).toBeEnabled()
    pressE()
    for (const kind of kinds()) expect(kind).toBeEnabled()
  })

  it('AC-19 요약 · 조작 조각과 그래프 판은 안에서도 움직인다', () => {
    const { frames } = renderApp()
    fireEvent.click(frameEnter())
    run(frames, 60)
    expect(screen.getByRole('timer', { name: '지난 시간' })).toHaveTextContent('0:02')
    fireEvent.click(screen.getByRole('button', { name: '멈춤' }))
    run(frames, 60)
    expect(screen.getByRole('timer', { name: '지난 시간' })).toHaveTextContent('0:02')

    fireEvent.click(graphButton())
    expect(region('그래프')).toBeInTheDocument()
    fireEvent.keyDown(document.body, { code: 'KeyG', key: 'g' })
    expect(screen.queryByRole('region', { name: '그래프' })).toBeNull()
  })

  it('안에서 카드에는 들어가는 단추와 "지우기"가 없고, 숫자 키 · Delete 는 바깥의 구성을 바꾸지 않는다', () => {
    renderApp()
    pickApi()
    const before = within(canvas()).getAllByRole('group').length
    openGroup('클러스터')
    pressE()
    const card = within(region('고른 것'))
    expect(card.queryByRole('button', { name: '클러스터 안으로 들어가기' })).toBeNull()
    expect(card.queryByRole('button', { name: /지우기/ })).toBeNull()
    for (const keys of [{ code: 'Digit3', key: '3' }, { code: 'Delete', key: 'Delete' }, { code: 'KeyD', key: 'd', ctrlKey: true }]) fireEvent.keyDown(document.activeElement ?? document.body, keys)
    expect(within(canvas()).getAllByRole('group')).toHaveLength(before)
    expect(within(region('놓기')).getByRole('button', { name: '되돌리기' })).toBeDisabled()
  })

  it('SPEC-015 연결을 고른 채 들어가면 안에서 숫자 키를 눌러도 끼워 넣지 않고, 나오면 연결이 고른 채라 끼워진다', () => {
    renderApp()
    fireEvent.click(within(canvas()).getByRole('img', { name: /ALB.*API 서버/ }))
    fireEvent.click(frameEnter())
    const count = () => within(canvas()).getAllByRole('group').length
    const before = count()
    const digit = () => fireEvent.keyDown(document.activeElement ?? document.body, { code: 'Digit2', key: '2' })
    digit()
    expect(count()).toBe(before)
    pressE()
    digit()
    expect(count()).toBe(before + 1)
  })

  it('안에서 막대 둘의 이름을 화면 구석의 범례가 말한다', () => {
    renderApp()
    expect(screen.queryByText('메모리')).toBeNull()
    fireEvent.click(frameEnter())
    expect(screen.getByText('CPU')).toBeInTheDocument()
    expect(screen.getByText('메모리')).toBeInTheDocument()
  })
})

describe('SPEC-022 안쪽 화면의 파드의 범례', () => {
  const WORDS = ['Pending', 'ContainerCreating', 'Running 0/1', 'Running 1/1', 'Terminating']
  const shown = () => ['Running', ...WORDS].filter((word) => screen.queryByText(word, { selector: '.cluster-word' }) !== null)

  it('AC-12 들어가면 다섯 말이 있고 올리면 한 줄이 뜬다. 나오면 없다', () => {
    renderApp()
    expect(shown()).toEqual([])
    fireEvent.click(frameEnter())
    expect(shown()).toEqual(WORDS)
    fireEvent.pointerEnter(screen.getByText('Terminating'), { clientX: 10, clientY: 10 })
    expect(screen.getByRole('tooltip')).toHaveTextContent('지워지는 중이다. 요청은 받지 않고, 끝날 때까지 노드의 자리를 차지한다')
    pressE()
    expect(shown()).toEqual([])
  })

  it('AC-12 준비까지와 끝나는 시간이 모두 0초인 문서에는 앞 버전처럼 없다', () => {
    renderApp({ change: beforeLifecycle })
    fireEvent.click(frameEnter())
    expect(shown()).toEqual([])
    expect(screen.getByText('CPU', { selector: '.bar-legend *' })).toBeInTheDocument()
  })
})
