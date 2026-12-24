// SPEC-017 안에서 고르기(#336): 그림을 눌러 고르기와 밀기의 구별, 노드의 카드, 카드의 목록에서 고르기, 안에서 받는 키, 올리면 뜨는 정보.
// 그림은 하나로 읽혀 안의 것에는 역할이 없다. data 속성으로 찾는다("요소 찾기"의 예외). 실제 배치에서 눌리는 자리는 e2e/inside-pick.spec.ts
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { App } from './App'
import { exampleById, type ExampleId } from './sim/examples'
import { openGroup } from './test/frame'
import { manualFrames, manualPageHide, manualScreenWidth, manualTimer, manualVisibility, type ManualFrames } from './test/frames'
import { memoryStorage } from './test/storage'
import { documentFromExample } from './workspace/document'

// jsdom 에는 포인터 붙잡기가 없다
beforeAll(() => {
  Object.assign(Element.prototype, { setPointerCapture: () => undefined })
})
afterAll(() => {
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
})

const region = (name: string) => screen.getByRole('region', { name })
const card = () => within(region('고른 것'))
const heading = () => card().queryByRole('heading')?.textContent
const pickedName = () => card().getByRole<HTMLInputElement>('textbox', { name: '이름' }).value
const picture = () => screen.getByRole('img', { name: /^EKS 클러스터\. / })
const all = (selector: string) => [...picture().querySelectorAll<SVGElement>(selector)]
const plate = (node: number): SVGElement => found(all(`[data-node="${node}"]`)[0])
const podsOf = (deployment: string) => all(`[data-deployment="${deployment}"]`)
const press = (code: string, key: string, held: { ctrlKey?: boolean } = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { code, key, ...held })

function found<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('그림에 없다')
  return value
}

function enter(id: ExampleId = 'autoscaleApi'): ManualFrames {
  const frames = manualFrames()
  render(
    <App
      initialDocument={documentFromExample(exampleById(id))}
      frames={frames}
      visibility={manualVisibility()}
      screenWidth={manualScreenWidth()}
      storage={memoryStorage()}
      timer={manualTimer()}
      pageHide={manualPageHide()}
    />,
  )
  act(() => frames.advance(0))
  fireEvent.click(screen.getByRole('button', { name: '클러스터 안으로 들어가기' }))
  return frames
}

type Spot = { clientX: number; clientY: number; pointerId?: number }
const AT: Spot = { clientX: 500, clientY: 300 }

function tap(target: Element, to: Spot = AT): void {
  fireEvent.pointerDown(target, { button: 0, pointerId: 1, ...AT })
  if (to !== AT) fireEvent.pointerMove(target, { pointerId: 1, ...to })
  fireEvent.pointerUp(target, { pointerId: 1, ...to })
  fireEvent.lostPointerCapture(target, { pointerId: 1, ...to })
}

// 16배로 count 프레임(한 프레임에 0.6초)
function runFast(frames: ManualFrames, count: number): void {
  fireEvent.click(screen.getByRole('radio', { name: '16배' }))
  act(() => frames.advance(0))
  for (let frame = 0; frame < count; frame += 1) act(() => frames.advance(37.5))
}

describe('SPEC-017 안에서 고르기 — 그림을 눌러', () => {
  it('AC-20 파드 상자를 누르면 그 Deployment 의 카드, 노드 판을 누르면 노드의 카드, 빈 곳을 누르면 클러스터의 카드다', () => {
    enter()
    expect(heading()).toBe('EKS 클러스터')
    tap(found(all('.inside-pod')[0]))
    expect(pickedName()).toBe('API 서버')
    tap(plate(1))
    expect(heading()).toBe('노드 1')
    tap(picture())
    expect(heading()).toBe('EKS 클러스터')
  })

  it('끌어서 민 것은 고르기가 아니고, 손이 조금 흔들린 것은 누르기다', () => {
    enter()
    tap(plate(1), { clientX: 520, clientY: 300 })
    expect(heading()).toBe('EKS 클러스터')
    tap(plate(1), { clientX: 503, clientY: 302 })
    expect(heading()).toBe('노드 1')
  })

  it('끌었다가 제자리로 돌아와 놓아도 고르기가 아니다', () => {
    enter()
    fireEvent.pointerDown(plate(1), { button: 0, pointerId: 1, ...AT })
    fireEvent.pointerMove(plate(1), { pointerId: 1, clientX: 540, clientY: 300 })
    fireEvent.pointerMove(plate(1), { pointerId: 1, ...AT })
    fireEvent.pointerUp(plate(1), { pointerId: 1, ...AT })
    expect(heading()).toBe('EKS 클러스터')
  })

  it('두 손가락으로 벌린 것은 고르기가 아니다', () => {
    enter()
    const two = { ...AT, clientX: 560 }
    fireEvent.pointerDown(plate(1), { button: 0, pointerId: 1, ...AT })
    fireEvent.pointerDown(plate(1), { button: 0, pointerId: 2, ...two })
    for (const [pointerId, spot] of [[1, AT], [2, two]] as const) {
      fireEvent.pointerUp(plate(1), { pointerId, ...spot })
      fireEvent.lostPointerCapture(plate(1), { pointerId, ...spot })
    }
    expect(heading()).toBe('EKS 클러스터')
  })

  it('안에서 노드를 골라도 나오면 들어가기 전에 고른 것 그대로다', () => {
    enter()
    tap(plate(1))
    press('KeyE', 'e')
    expect(screen.queryByRole('region', { name: '고른 것' })).toBeNull()
  })

  it('고른 노드가 사라지면(처음부터) 클러스터가 골라지고 포커스는 그림이 받는다. 같은 번호의 노드가 다시 떠도 클러스터다', () => {
    const frames = enter()
    runFast(frames, 270)
    tap(plate(3))
    expect(heading()).toBe('노드 3')
    card().getByRole('group', { name: '내용' }).focus()
    press('KeyR', 'r')
    expect(all('[data-node]')).toHaveLength(1)
    expect(heading()).toBe('EKS 클러스터')
    expect(picture()).toHaveFocus()
    runFast(frames, 270)
    expect(plate(3)).toBeDefined()
    expect(heading()).toBe('EKS 클러스터')
  })
})

describe('SPEC-017 안에서 고르기 — 노드의 카드', () => {
  // "지금" 구역의 줄: [이름, 값]
  const rows = () => within(card().getByRole('group', { name: '지금' })).getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling?.textContent])

  it('AC-21 이름과 영역, 인스턴스 종류, CPU · 메모리의 쓴 양과 줄 수 있는 양, Deployment 마다의 파드 수가 있고 고칠 칸이 없다', () => {
    enter('sharedNodes')
    tap(plate(1))
    expect(heading()).toBe('노드 1')
    expect(card().getByText('ap-northeast-2a')).toBeInTheDocument()
    const drawn = all('[data-node="1"] ~ .inside-pod').map((pod) => pod.dataset.deployment)
    const counts = new Map(drawn.map((id) => [id, drawn.filter((other) => other === id).length]))
    expect(rows().slice(0, 3)).toEqual([
      ['인스턴스 종류', 'm7g.large'],
      ['CPU', expect.stringMatching(/^[\d,]+m \/ 1,930m$/)],
      ['메모리', expect.stringMatching(/^[\d,]+Mi \/ 7,518Mi$/)],
    ])
    expect(rows().slice(3).map(([, value]) => value)).toEqual([...counts.values()].map((count) => `파드 ${count}`))
    expect(rows().length).toBeGreaterThan(4)
    for (const role of ['textbox', 'combobox', 'slider', 'switch']) expect(card().queryByRole(role)).toBeNull()
    expect(card().queryByRole('button', { name: '지우기' })).toBeNull()
  })

  it('뜨는 중인 노드는 이름과 영역 옆에 "뜨는 중"이고, 파드가 없다고 적는다', () => {
    const frames = enter()
    runFast(frames, 130)
    const starting = found(all('[data-ready="false"]')[0])
    tap(starting)
    expect(heading()).toBe(`노드 ${starting.dataset.node}`)
    expect(card().getByText(/^ap-northeast-2[abc] · 뜨는 중$/)).toBeInTheDocument()
    expect(rows().at(-1)).toEqual(['파드', '없음'])
  })

  it('고른 노드의 판에 표시가 있고, 다른 노드와 떠 있는 파드는 옅다', () => {
    const frames = enter()
    expect(all('.inside-ring')).toHaveLength(0)
    runFast(frames, 270)
    expect(all('.inside-pod[data-other]')).toHaveLength(0)
    tap(plate(2))
    expect(all('.inside-ring')).toHaveLength(1)
    const drawn = all('.inside-plate, .inside-pod')
    const from = drawn.indexOf(plate(2)) + 1
    const own = drawn.slice(from, drawn.findIndex((shape, index) => index >= from && shape.matches('.inside-plate')))
    expect(own.length).toBeGreaterThan(0)
    for (const pod of all('.inside-pod')) expect(pod.dataset.other !== undefined, '옅음').toBe(!own.includes(pod))
  })

  it('"클러스터 설정"으로 클러스터의 카드로 돌아가고 그 제목이 포커스를 받는다', () => {
    enter()
    tap(plate(1))
    fireEvent.click(card().getByRole('button', { name: '클러스터 설정' }))
    expect(heading()).toBe('EKS 클러스터')
    expect(card().getByRole('heading')).toHaveFocus()
  })
})

describe('SPEC-017 안에서 고르기 — 카드에서', () => {
  const deploymentRows = () => within(card().getByRole('list', { name: 'Deployment' })).getAllByRole('button')
  const nodeRows = () => within(card().getByRole('list', { name: '노드' })).getAllByRole('button')

  it('AC-24 클러스터 카드의 Deployment 줄을 누르면 그것이 골라지고 그림에서 그 파드만 진하다', () => {
    enter('sharedNodes')
    expect(deploymentRows().map((row) => row.textContent)).toEqual([expect.stringMatching(/^.+ Running \d+$/), expect.stringMatching(/^.+ Running \d+$/)])
    const [, second] = deploymentRows()
    fireEvent.click(found(second))
    const picked = found([...new Set(all('.inside-pod').map((pod) => pod.dataset.deployment))].find((id) => id !== undefined && podsOf(id).every((pod) => pod.dataset.other === undefined)))
    expect(all('.inside-pod:not([data-other])').map((pod) => pod.dataset.deployment)).toEqual(podsOf(picked).map(() => picked))
    expect(all('.inside-pod[data-other]').length).toBeGreaterThan(0)
    // 누른 줄은 앞 카드와 함께 사라졌다. 이어서 Tab 으로 새 카드를 지난다
    expect(card().getByRole('group', { name: '내용' })).toHaveFocus()
  })

  it('AC-24 노드 줄은 접는 묶음 "노드"에 있고, 누르면 노드의 카드가 뜨며 제목이 포커스를 받는다', () => {
    const frames = enter()
    runFast(frames, 130)
    expect(card().getByRole('button', { name: '노드' })).toHaveAccessibleDescription(/^1개 · 뜨는 중 \d개$/)
    openGroup('노드')
    expect(nodeRows()[0]).toHaveAccessibleName(/^노드 1 CPU \d+% · 메모리 \d+%$/)
    expect(nodeRows()[1]).toHaveAccessibleName('노드 2 뜨는 중')
    fireEvent.click(found(nodeRows()[1]))
    expect(heading()).toBe('노드 2')
    expect(card().getByRole('heading')).toHaveFocus()
    expect(all('.inside-ring')).toHaveLength(1)
  })

  it('AC-25 안에서 고른 Deployment 가 파드 최대에 걸리면 카드에 "파드 최대" 한 줄이 있고, 걸리지 않으면 없다', () => {
    const frames = enter()
    tap(found(all('.inside-pod')[0]))
    const cap = () => within(card().getByRole('group', { name: '지금' })).queryByText('파드 최대')
    expect(cap()).toBeNull()
    openGroup('파드 확장')
    const max = card().getByRole('textbox', { name: 'maxReplicas' })
    fireEvent.change(max, { target: { value: '4' } })
    fireEvent.keyDown(max, { key: 'Enter' })
    runFast(frames, 130)
    expect(podsOf(found(all('.inside-pod')[0]).dataset.deployment ?? '')).toHaveLength(4)
    expect(cap()).toBeInTheDocument()
    // 노드에는 자리가 있어 그림에는 까닭이 적히지 않는다
    expect(within(picture()).queryByText('파드 최대')).toBeNull()
  })

  it('AC-25 안에서는 카드에 평면의 클러스터 칸이 없어 그림이 하나이고, 이름표가 요약 문장이다. 나오면 묶음 "클러스터"가 돌아온다', () => {
    enter()
    tap(found(all('.inside-pod')[0]))
    expect(card().queryByRole('button', { name: '클러스터' })).toBeNull()
    fireEvent.click(card().getByRole('button', { name: '클러스터 설정' }))
    expect(card().queryByRole('button', { name: '클러스터' })).toBeNull()
    expect(screen.getAllByRole('img', { name: /^EKS 클러스터\. / })).toHaveLength(1)
    expect(picture()).toHaveAccessibleName(/^EKS 클러스터\. 노드 1\. CPU \d+%, 메모리 \d+%\. API 서버 파드 Running 3/)
    expect(picture().closest('[aria-live]')).toBeNull()

    press('KeyE', 'e')
    fireEvent.click(within(region('캔버스')).getByRole('button', { name: /^EKS 클러스터/ }))
    expect(card().getByRole('button', { name: '클러스터' })).toBeInTheDocument()
    expect(card().queryByRole('list', { name: 'Deployment' })).toBeNull()
  })
})

describe('SPEC-017 안에서 고르기 — 고치기와 키', () => {
  function setReplicas(count: number): void {
    const field = card().getByRole('textbox', { name: 'replicas' })
    fireEvent.change(field, { target: { value: String(count) } })
    fireEvent.keyDown(field, { key: 'Enter' })
  }

  it('AC-22 안에서 replicas 를 올리면 상자가 는다', () => {
    const frames = enter()
    tap(found(all('.inside-pod')[0]))
    const before = all('.inside-pod').length
    setReplicas(8)
    act(() => frames.advance(100))
    expect([before, all('.inside-pod').length, all('.inside-tether').length]).toEqual([3, 8, 0])
  })

  it('AC-22 노드 최대까지 다 차면 넘는 파드가 떠 있다', () => {
    const frames = enter('apiDb')
    tap(found(all('.inside-pod')[0]))
    setReplicas(200)
    act(() => frames.advance(100))
    expect(all('[data-pod="waiting"]')).toHaveLength(8)
    expect(all('.inside-tether')).toHaveLength(8)
    expect(within(picture()).getByText('노드 최대')).toBeInTheDocument()
  })

  it('AC-22 인스턴스 종류를 바꾸면 노드와 파드가 다시 놓인다', () => {
    const frames = enter('memoryWorker')
    const nodes = all('[data-node]').length
    fireEvent.change(card().getByRole('combobox', { name: '인스턴스 종류' }), { target: { value: 'r7g.large' } })
    act(() => frames.advance(100))
    expect(all('[data-node]').length).toBeLessThan(nodes)
    tap(plate(1))
    expect(card().getByText('r7g.large')).toBeInTheDocument()
  })

  it.each([
    ['Deployment', () => found(all('.inside-pod')[0])],
    ['노드', () => plate(1)],
    ['클러스터', () => picture()],
  ])('AC-23 %s 를 고른 채 숫자 키 · 지우기 · 복제 · 모두 고르기는 아무것도 하지 않는다', (_, target) => {
    enter()
    tap(target())
    const blocks = () => within(region('캔버스')).getAllByRole('group').length
    const [before, name] = [blocks(), heading()]
    press('Digit3', '3')
    press('Delete', 'Delete')
    press('Backspace', 'Backspace')
    press('KeyD', 'd', { ctrlKey: true })
    press('KeyA', 'a', { ctrlKey: true })
    expect(blocks()).toBe(before)
    expect(heading()).toBe(name)
    expect(within(region('놓기')).getByRole('button', { name: '되돌리기' })).toBeDisabled()
  })

  it('AC-23 되돌리기 · 멈춤 · G 는 된다', () => {
    const frames = enter()
    tap(found(all('.inside-pod')[0]))
    setReplicas(8)
    act(() => frames.advance(100))
    expect(all('.inside-pod')).toHaveLength(8)
    act(() => picture().focus())
    press('KeyZ', 'z', { ctrlKey: true })
    act(() => frames.advance(100))
    expect(all('.inside-pod')).toHaveLength(3)
    press('Space', ' ')
    expect(screen.getByRole('button', { name: '이어 가기' })).toBeInTheDocument()
    press('KeyG', 'g')
    expect(region('그래프')).toBeInTheDocument()
  })
})

describe('SPEC-017 안쪽 화면 — 올리면 뜨는 정보', () => {
  const hover = (target: Element, change: { pointerType?: string } = {}) => fireEvent.pointerMove(target, { pointerId: 1, pointerType: 'mouse', ...AT, ...change })
  const tip = () => screen.queryByRole('tooltip')?.textContent?.replaceAll('\u00a0', ' ')

  it('파드 상자에는 이름 · 상태 · 요청량, 노드 판에는 CPU 와 메모리의 쓴 양과 줄 수 있는 양이 뜨고, 빈 곳에서는 없어진다', () => {
    enter()
    hover(found(all('.inside-pod')[0]))
    expect(tip()).toBe('API 서버 · Running · 450m · 1,024Mi')
    // 바닥은 조각과 카드보다 아래에 쌓인다. 정보가 그 밑으로 들어가지 않게 바깥에 그린다
    expect(region('캔버스').closest('.floating-area')).not.toContainElement(screen.getByRole('tooltip'))
    hover(plate(1))
    expect(tip()).toBe('CPU 1,350m / 1,930m · 메모리 3,072Mi / 7,518Mi')
    hover(picture())
    expect(tip()).toBeUndefined()
  })

  it('미는 동안과 터치에는 뜨지 않고, 확대하면 닫힌다', () => {
    enter()
    hover(plate(1), { pointerType: 'touch' })
    expect(tip()).toBeUndefined()
    hover(plate(1))
    fireEvent.wheel(plate(1), { deltaY: -100 })
    expect(tip()).toBeUndefined()
    hover(plate(1))
    fireEvent.pointerDown(plate(1), { button: 0, pointerId: 1, pointerType: 'mouse', ...AT })
    hover(plate(1), {})
    expect(tip()).toBeUndefined()
  })
})
