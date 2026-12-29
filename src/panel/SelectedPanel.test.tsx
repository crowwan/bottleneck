import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useMemo, useSyncExternalStore } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Selection } from '../canvas/selection'
import { createEditor, undo } from '../edit/editor'
import { createEditorStore, type EditorStore } from '../edit/editorStore'
import { createConnection, FIRST_REGION_ID, type Architecture, type Connection, type SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, PRODUCTS, DEFAULT_CLUSTER, seoulOnly } from '../sim/products'
import { nodesOf } from '../sim/testing'
import { twoRegions } from '../test/architectures'
import { createPanelActions } from './panelActions'
import { SelectedPanel } from './SelectedPanel'
import { useGroupFolds, type GroupFolds } from './useGroupFolds'

// 이 파일은 칸마다의 값과 명령을 본다. 값이 든 묶음은 펼친 채 두고(처음에 접혀 있는 것과 늘 보이는 칸은 src/AppCard.test.tsx) 확장 방식의 묶음은 테스트가 펼친다
const VALUE_GROUPS: readonly string[] = ['work', 'requests', 'call', 'nodes']

// 패널을 실제 편집 상태 저장소와 명령에 잇는다(App 과 같은 길). 고른 것은 바꿔 그릴 수 있다.
// 글자만 주면 요소를 고른 것이다
function renderPanel(selected: string | Selection, architecture: Architecture = BASELINE_ARCHITECTURE, onDelete?: () => void, opened = VALUE_GROUPS) {
  const store = createEditorStore(createEditor(architecture), () => undefined)
  function Harness({ selection }: { selection: Selection }) {
    const editor = useSyncExternalStore(store.subscribe, store.get)
    const actions = useMemo(() => createPanelActions(store), [])
    const real = useGroupFolds(null)
    const folds: GroupFolds = { ...real, isOpen: (key) => real.isOpen(key) !== opened.includes(key) }
    return <SelectedPanel architecture={editor.present} selection={selection} actions={actions} folds={folds} badge={null} now={null} clusterCounts="Deployment 1개 · 파드 16" onPickCluster={pickCluster} onLearn={noop} onDelete={onDelete} />
  }
  const view = render(<Harness selection={selectionOf(selected)} />)
  const select = (next: string | Selection) => view.rerender(<Harness selection={selectionOf(next)} />)
  function pickCluster(): void {
    select(CLUSTER)
  }
  return { store, select }
}

const noop = () => undefined
const CLUSTER: Selection = { type: 'cluster', region: FIRST_REGION_ID }

function selectionOf(selected: string | Selection): Selection {
  return typeof selected === 'string' ? { type: 'elements', ids: [selected] } : selected
}

function connectionPanel(id: string, architecture: Architecture = BASELINE_ARCHITECTURE, onDelete?: () => void) {
  return renderPanel({ type: 'connection', id }, architecture, onDelete)
}

function connectionOf(store: EditorStore, id: string): Connection {
  const connection = store.get().present.connections.find((candidate) => candidate.id === id)
  if (!connection) throw new Error(`${id} 연결이 없다`)
  return connection
}

function elementOf(store: EditorStore, id: string): SimElement {
  const element = store.get().present.elements.find((candidate) => candidate.id === id)
  if (!element) throw new Error(`${id} 가 없다`)
  return element
}

function settingsOf(store: EditorStore, id: string): Record<string, unknown> {
  return { ...elementOf(store, id).settings }
}

function steps(store: EditorStore): number {
  return store.get().past.length
}

function panel(): HTMLElement {
  return screen.getByRole('region', { name: '고른 것' })
}

function textbox(name: string): HTMLElement {
  return within(panel()).getByRole('textbox', { name })
}

function type(name: string, text: string): void {
  fireEvent.change(textbox(name), { target: { value: text } })
}

// 접는 묶음(SPEC-008)의 머리를 눌러 펼치거나 접는다
function toggleGroup(...titles: string[]): void {
  for (const title of titles) fireEvent.click(within(panel()).getByRole('button', { name: title }))
}

// 접는 묶음의 머리. 접혀 있으면 요약이 설명으로 붙는다
function head(title: string): HTMLElement {
  return within(panel()).getByRole('button', { name: title })
}

// 펼친 묶음 안의 칸의 이름, 줄 순서대로
function labelsIn(title: string): string[] {
  return within(within(panel()).getByRole('group', { name: title }))
    .getAllByRole('textbox')
    .map((field) => (field instanceof HTMLInputElement ? (field.labels?.[0]?.textContent ?? '') : ''))
}

function enter(name: string): void {
  fireEvent.keyDown(textbox(name), { key: 'Enter' })
}

// 칸의 이름·값을 줄 순서대로(이름·제품 아래의 줄만)
function numberFields(): Array<[string, string]> {
  return within(panel())
    .queryAllByRole('textbox')
    .filter((field) => field instanceof HTMLInputElement && field.getAttribute('aria-label') !== '이름')
    .map((field) => (field instanceof HTMLInputElement ? [field.labels?.[0]?.textContent ?? '', field.value] : ['', '']))
}

// 클러스터를 고른 패널의 숫자 줄(제품 기본값 = Karpenter)
const NODE_FIELDS: Array<[string, string]> = [
  ['노드 최소', '1'],
  ['노드 최대', '10'],
  ['부르기까지', '1'],
  ['노드가 뜨는 시간', '60'],
  ['빈 노드를 지우기까지', '0'],
]

const AUTOSCALE_ON: Architecture = {
  ...BASELINE_ARCHITECTURE,
  elements: BASELINE_ARCHITECTURE.elements.map((element) =>
    element.kind === 'compute' && element.settings.autoscale !== null
      ? { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, enabled: true } } }
      : element,
  ),
}

describe('SPEC-003 설정 패널: 요소 — 보이는 것', () => {
  it('AC-15 컴퓨트를 고르면 고칠 수 있는 이름, 종류, 제품과 표의 줄이 그 요소의 값으로 보인다', () => {
    renderPanel('api')

    expect(textbox('이름')).toHaveValue('API 서버')
    expect(textbox('이름')).not.toHaveAttribute('readonly')
    expect(within(panel()).getByText('Deployment')).toBeVisible()
    expect(within(panel()).getByRole('combobox', { name: '제품' })).toHaveValue('eks')
    expect(within(panel()).getAllByRole('option').map((option) => option.textContent)).toEqual(['EKS', 'Lambda'])
    expect(numberFields()).toEqual([
      ['replicas', '16'],
      ['하나당 동시 처리 수', '8'],
      ['자기 일 시간', '60'],
      ['requests.cpu', '450'],
      ['requests.memory', '1024'],
    ])
    expect(textbox('자기 일 시간')).toHaveAccessibleDescription('ms')
    expect(within(panel()).getByRole('slider', { name: 'replicas' })).toHaveAttribute('aria-valuetext', '16개')
    toggleGroup('파드 확장')
    expect(within(panel()).getByRole('switch', { name: '자동 확장' })).not.toBeChecked()
  })

  it('AC-15 캐시는 적중률(%, 슬라이더 0~100)·초당 한도·자기 일 시간(ms)', () => {
    renderPanel('cache')

    expect(numberFields()).toEqual([
      ['적중률', '70'],
      ['초당 한도', '20000'],
      ['자기 일 시간', '2'],
    ])
    const slider = within(panel()).getByRole('slider', { name: '적중률' })
    expect(slider).toHaveValue('70')
    expect(slider).toHaveAttribute('max', '100')
    expect(slider).toHaveAttribute('aria-valuetext', '70%')
  })

  it('AC-22 발생원의 카드에서 고치는 것은 위치뿐이다(SPEC-018. 트래픽은 조작 조각에서)', () => {
    renderPanel('user')

    expect(within(panel()).getAllByRole('combobox')).toHaveLength(1)
    expect(within(panel()).getByRole('combobox', { name: '위치' })).toHaveValue('korea')
    expect(numberFields()).toEqual([])
    expect(within(panel()).queryByRole('slider')).not.toBeInTheDocument()
  })

  it('AC-19 Lambda 에는 자동 확장 줄이 없다', () => {
    renderPanel('worker')

    expect(within(panel()).queryByRole('switch', { name: '자동 확장' })).not.toBeInTheDocument()
    expect(numberFields().map(([label]) => label)).toEqual(['개수', '하나당 동시 처리 수', '자기 일 시간'])
  })

  it('AC-23 요소 카드의 머리에 있는 "지우기"를 누르면 지우기 처리기를 부른다', () => {
    const onDelete = vi.fn()
    renderPanel('api', BASELINE_ARCHITECTURE, onDelete)

    fireEvent.click(within(panel()).getByRole('button', { name: '지우기' }))

    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})

describe('SPEC-003 설정 패널: 요소 — 숫자 칸', () => {
  it('AC-16 숫자 칸은 Enter 에 반영되고 화면 단위(ms)를 아키텍처 값(초)으로 바꿔 넣는다', () => {
    const { store } = renderPanel('api')

    type('자기 일 시간', '120')
    expect(settingsOf(store, 'api').workTime).toBe(0.06)
    enter('자기 일 시간')

    expect(settingsOf(store, 'api').workTime).toBe(0.12)
    expect(textbox('자기 일 시간')).toHaveValue('120')
    expect(steps(store)).toBe(1)
  })

  it('AC-16 칸을 떠날 때도 반영된다(적중률 % → 0~1)', () => {
    const { store } = renderPanel('cache')

    type('적중률', '85')
    fireEvent.blur(textbox('적중률'))

    expect(settingsOf(store, 'cache').hitRate).toBe(0.85)
  })

  it.each([
    ['적중률', 'cache', '120', '0~100 사이의 값만 받습니다'],
    ['적중률', 'cache', 'abc', '0~100 사이의 값만 받습니다'],
    ['자기 일 시간', 'db', '-5', '0 이상의 값만 받습니다'],
    ['동시 처리 수', 'db', '2.5', '0 이상의 정수만 받습니다'],
  ])('AC-17 %s 에 "%s" 대신 %s 을 넣으면 반영되지 않고 받는 범위가 보인다', (label, id, text, alert) => {
    const { store } = renderPanel(id)
    const before = settingsOf(store, id)

    type(label, text)
    enter(label)

    expect(settingsOf(store, id)).toEqual(before)
    expect(within(panel()).getByText(alert)).toBeVisible()
    expect(textbox(label)).toHaveAttribute('aria-invalid', 'true')
    expect(textbox(label)).toHaveValue(text)
  })

  it('AC-17 받지 않은 값으로 칸을 떠나면 앞 값으로 돌아가고 알림이 사라진다', () => {
    const { store } = renderPanel('cache')
    type('적중률', '120')
    enter('적중률')

    fireEvent.blur(textbox('적중률'))

    expect(textbox('적중률')).toHaveValue('70')
    expect(textbox('적중률')).not.toHaveAttribute('aria-invalid')
    expect(within(panel()).queryByText('0~100 사이의 값만 받습니다')).not.toBeInTheDocument()
    expect(steps(store)).toBe(0)
  })

  it('Esc 는 친 값을 버린다', () => {
    const { store } = renderPanel('db')
    type('동시 처리 수', '99')

    fireEvent.keyDown(textbox('동시 처리 수'), { key: 'Escape' })

    expect(textbox('동시 처리 수')).toHaveValue('8')
    expect(steps(store)).toBe(0)
  })
})

describe('SPEC-003 설정 패널: 요소 — 슬라이더', () => {
  it('AC-18 replicas 슬라이더를 움직이는 동안 바로 반영되고, 끌기 한 번(놓을 때까지)은 되돌리기 한 단계다', () => {
    const { store } = renderPanel('api')
    const slider = within(panel()).getByRole('slider', { name: 'replicas' })

    fireEvent.change(slider, { target: { value: '20' } })
    expect(settingsOf(store, 'api').count).toBe(20)
    expect(textbox('replicas')).toHaveValue('20')
    fireEvent.change(slider, { target: { value: '24' } })
    fireEvent.pointerUp(slider)

    expect(settingsOf(store, 'api').count).toBe(24)
    expect(steps(store)).toBe(1)
    expect(store.get().past[0].elements.find((element) => element.id === 'api')?.settings).toMatchObject({ count: 16 })
  })

  it('AC-18 키보드로 움직인 것은 슬라이더를 떠날 때 한 단계로 닫힌다', () => {
    const { store } = renderPanel('cache')
    const slider = within(panel()).getByRole('slider', { name: '적중률' })

    fireEvent.change(slider, { target: { value: '71' } })
    fireEvent.change(slider, { target: { value: '72' } })
    expect(settingsOf(store, 'cache').hitRate).toBe(0.72)
    expect(store.get().batchStart).not.toBeNull()
    fireEvent.blur(slider)

    expect(store.get().batchStart).toBeNull()
    expect(steps(store)).toBe(1)
  })

  it('AC-18 replicas 슬라이더의 끝은 패널을 연 때 값의 4배이고, 숫자 칸에 더 큰 값을 넣으면 늘어나 슬라이더를 내려도 줄지 않는다', () => {
    renderPanel('api')
    const slider = () => within(panel()).getByRole('slider', { name: 'replicas' })
    expect(slider()).toHaveAttribute('max', '64')

    type('replicas', '100')
    enter('replicas')
    expect(slider()).toHaveAttribute('max', '100')
    fireEvent.change(slider(), { target: { value: '10' } })

    expect(slider()).toHaveAttribute('max', '100')
  })
})

describe('SPEC-003 설정 패널: 요소 — 자동 확장', () => {
  it('AC-19 자동 확장을 켜면 방식의 줄이 더 보이고, 끄면 사라진다', () => {
    const { store } = renderPanel('api')
    toggleGroup('파드 확장')

    fireEvent.click(within(panel()).getByRole('switch', { name: '자동 확장' }))

    expect(numberFields()).toEqual([
      ['replicas', '16'],
      ['하나당 동시 처리 수', '8'],
      ['자기 일 시간', '60'],
      ['requests.cpu', '450'],
      ['requests.memory', '1024'],
      ['minReplicas', '2'],
      ['maxReplicas', '30'],
      ['기준 사용률', '70'],
      ['확인 주기', '15'],
      ['줄이기 전 기다림', '300'],
    ])
    expect(settingsOf(store, 'api').autoscale).toMatchObject({ enabled: true })
    fireEvent.click(within(panel()).getByRole('switch', { name: '자동 확장' }))
    expect(within(panel()).queryByRole('textbox', { name: 'minReplicas' })).not.toBeInTheDocument()
  })

  it.each([
    ['minReplicas', '40'],
    ['maxReplicas', '1'],
  ])('AC-19 %s 에 %s 를 넣어 minReplicas 가 maxReplicas 보다 커지면 받지 않고 "minReplicas는 maxReplicas보다 클 수 없습니다"', (label, text) => {
    const { store } = renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')
    const before = settingsOf(store, 'api')

    type(label, text)
    enter(label)

    expect(settingsOf(store, 'api')).toEqual(before)
    expect(within(panel()).getByText('minReplicas는 maxReplicas보다 클 수 없습니다')).toBeVisible()
  })

  it('AC-19 기준 사용률은 % 로 넣는다', () => {
    const { store } = renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')

    type('기준 사용률', '50')
    enter('기준 사용률')

    expect(settingsOf(store, 'api').autoscale).toMatchObject({ targetUtilization: 0.5 })
  })
})

describe('SPEC-006 설정 패널의 노드 묶음', () => {
  function nodeGroup(): HTMLElement {
    return within(panel()).getByRole('group', { name: '노드 확장' })
  }

  function changeProduct(product: string): void {
    fireEvent.change(within(panel()).getByRole('combobox', { name: '제품' }), { target: { value: product } })
  }

  it('AC-31·SPEC-010 AC-34 클러스터의 카드에 제목과 수, "노드 확장" 묶음이 있고, 줄의 이름·값·단위가 묶음 안에서 읽힌다. 지우기·복제는 없다', () => {
    renderPanel(CLUSTER, undefined, () => undefined)

    expect(within(panel()).getByRole('heading', { name: 'EKS 클러스터' })).toBeVisible()
    expect(within(panel()).getByText('Deployment 1개 · 파드 16')).toBeVisible()
    expect(numberFields()).toEqual(NODE_FIELDS)
    expect(within(nodeGroup()).getAllByRole('textbox')).toHaveLength(NODE_FIELDS.length)
    expect(within(nodeGroup()).getByRole('textbox', { name: '노드가 뜨는 시간' })).toHaveAccessibleDescription('초')
    for (const name of ['지우기', '복제']) expect(within(panel()).queryByRole('button', { name })).not.toBeInTheDocument()
  })

  it('SPEC-010 AC-35 자동 확장을 꺼도 켜도 EKS 의 패널에는 "노드 확장" 대신 한 줄과 "클러스터 설정"이 있고, Lambda 에는 둘 다 없다', () => {
    renderPanel('api')
    toggleGroup('파드 확장')
    for (const name of ['끔', '켬']) {
      expect(within(panel()).queryByRole('group', { name: '노드 확장' }), name).not.toBeInTheDocument()
      expect(within(panel()).getByText('노드 — 클러스터에서 정합니다')).toBeVisible()
      expect(within(panel()).getByRole('button', { name: '클러스터 설정' })).toBeVisible()
      fireEvent.click(within(panel()).getByRole('switch', { name: '자동 확장' }))
    }

    changeProduct('lambda')
    expect(within(panel()).queryByText('노드 — 클러스터에서 정합니다')).not.toBeInTheDocument()
    expect(within(panel()).queryByRole('button', { name: '클러스터 설정' })).not.toBeInTheDocument()
  })

  it('SPEC-010 AC-35 "클러스터 설정"을 누르면 클러스터의 패널이 되고 제목이 포커스를 받는다', () => {
    renderPanel('api')
    fireEvent.click(within(panel()).getByRole('button', { name: '클러스터 설정' }))

    expect(within(panel()).getByRole('heading', { name: 'EKS 클러스터' })).toHaveFocus()
    expect(within(nodeGroup()).getByRole('textbox', { name: '노드 최대' })).toHaveValue('10')
  })

  it.each([
    ['노드 최소', '0', '1~100 사이의 정수만 받습니다'],
    ['노드 최소', '1.5', '1~100 사이의 정수만 받습니다'],
    ['노드 최대', '101', '1~100 사이의 정수만 받습니다'],
    ['노드 최대', '2.5', '1~100 사이의 정수만 받습니다'],
    ['노드가 뜨는 시간', '-1', '0 이상의 값만 받습니다'],
    ['노드가 뜨는 시간', 'abc', '0 이상의 값만 받습니다'],
  ])('AC-32 %s 에 "%s" 를 넣으면 받지 않고 친 글자를 둔 채 "%s" 가 보인다', (label, text, alert) => {
    const { store } = renderPanel(CLUSTER)
    const before = store.get().present.regions

    type(label, text)
    enter(label)

    expect(store.get().present.regions).toEqual(before)
    expect(steps(store)).toBe(0)
    expect(textbox(label)).toHaveValue(text)
    expect(textbox(label)).toHaveAttribute('aria-invalid', 'true')
    expect(within(nodeGroup()).getByText(alert)).toBeVisible()
  })

  it.each([
    ['노드 최소', '11', '10'],
    ['노드 최대', '2', '3'],
  ])('AC-32 %s 에 %s 를 넣어 노드 최소가 노드 최대보다 커지면 받지 않고 알림이 뜬다. 같아지는 %s 는 받는다', (label, text, equal) => {
    const { store } = renderPanel(CLUSTER)
    type('노드 최소', '3')
    enter('노드 최소')
    const before = store.get().present.regions

    type(label, text)
    enter(label)

    expect(store.get().present.regions).toEqual(before)
    expect(textbox(label)).toHaveValue(text)
    expect(textbox(label)).toHaveAccessibleDescription('노드 최소는 노드 최대보다 클 수 없습니다')

    type(label, equal)
    enter(label)
    expect(within(panel()).queryByText('노드 최소는 노드 최대보다 클 수 없습니다')).not.toBeInTheDocument()
    expect(steps(store)).toBe(2)
  })

  it('AC-33 노드 설정 줄 하나를 바꾸는 것이 되돌리기 한 단계이고, 되돌리면 칸의 값이 돌아온다', () => {
    const { store } = renderPanel(CLUSTER)
    const changed: Array<[string, string]> = [
      ['노드 최소', '2'],
      ['노드 최대', '20'],
      ['노드가 뜨는 시간', '15.5'],
    ]
    for (const [index, [label, value]] of changed.entries()) {
      type(label, value)
      enter(label)
      expect(steps(store)).toBe(index + 1)
    }
    expect(nodesOf(store.get().present)).toEqual({ ...DEFAULT_CLUSTER.nodes, min: 2, max: 20, startupTime: 15.5 })

    const before = new Map(NODE_FIELDS)
    for (const index of [2, 1, 0]) {
      act(() => store.update(undo))
      expect(textbox(changed[index][0])).toHaveValue(before.get(changed[index][0]))
      expect(steps(store)).toBe(index)
    }
    expect(nodesOf(store.get().present)).toEqual({ ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 60 })
  })
})

describe('SPEC-008 설정 패널의 확장 묶음', () => {
  function methodOf(title: string): HTMLElement {
    return within(within(panel()).getByRole('group', { name: title })).getByRole('combobox', { name: '방식' })
  }

  function choose(select: HTMLElement, value: string): void {
    fireEvent.change(select, { target: { value } })
  }

  it('AC-13 "파드 확장"은 처음에 접혀 요약이 보이고, 클러스터의 "노드 확장"도 그렇다(SPEC-014). 누르면 펼쳐지고 다시 누르면 접힌다', () => {
    const { select } = renderPanel('api', AUTOSCALE_ON, undefined, [])

    for (const [selected, title, summary, line] of [
      ['api', '파드 확장', '사용률 70% · 15초마다', 'minReplicas'],
      [CLUSTER, '노드 확장', 'Karpenter · 뜨는 데 60초', '노드 최소'],
    ] as const) {
      select(selected)
      expect(head(title)).toHaveAttribute('aria-expanded', 'false')
      expect(within(panel()).getByText(summary)).toBeVisible()
      expect(within(panel()).queryByRole('textbox', { name: line })).not.toBeInTheDocument()

      toggleGroup(title)
      expect(head(title)).toHaveAttribute('aria-expanded', 'true')
      expect(within(panel()).queryByText(summary)).not.toBeInTheDocument()
      expect(textbox(line)).toBeVisible()

      toggleGroup(title)
      expect(head(title)).toHaveAttribute('aria-expanded', 'false')
    }
  })

  it('AC-14 값과 방식을 바꾸고 접으면 요약이 바뀌어 있다', () => {
    const { select } = renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')
    choose(methodOf('파드 확장'), 'queue')
    type('확인 주기', '5')
    enter('확인 주기')
    toggleGroup('파드 확장')
    expect(head('파드 확장')).toHaveAccessibleDescription('파드 하나에 5건 · 5초마다')

    select(CLUSTER)
    choose(methodOf('노드 확장'), 'clusterAutoscaler')
    toggleGroup('노드 확장')
    expect(head('노드 확장')).toHaveAccessibleDescription('Cluster Autoscaler · 뜨는 데 180초')
  })

  it('AC-15 파드 방식을 바꾸면 그 방식의 줄이 보이고 기본값이 채워진다. maxReplicas는 그대로다', () => {
    const { store } = renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')
    for (const [label, value] of [
      ['maxReplicas', '40'],
      ['확인 주기', '3'],
      ['줄이기 전 기다림', '10'],
    ]) {
      type(label, value)
      enter(label)
    }

    choose(methodOf('파드 확장'), 'queue')

    expect(methodOf('파드 확장')).toHaveValue('queue')
    expect(numberFields().slice(5)).toEqual([
      ['minReplicas', '0'],
      ['maxReplicas', '40'],
      ['파드 하나가 맡을 건수', '5'],
      ['확인 주기', '15'],
      ['0개에서 깨우는 주기', '30'],
      ['줄이기 전 기다림', '300'],
    ])
    expect(textbox('파드 하나가 맡을 건수')).toHaveAccessibleDescription('건')

    choose(methodOf('파드 확장'), 'utilization')
    expect(labelsIn('파드 확장')).toEqual(['minReplicas', 'maxReplicas', '기준 사용률', '확인 주기', '줄이기 전 기다림'])
    expect(settingsOf(store, 'api').autoscale).toMatchObject({ method: 'utilization', min: 2, max: 40, targetUtilization: 0.7 })
  })

  it('AC-16 노드 방식을 바꾸면 부르기까지·노드가 뜨는 시간·빈 노드를 지우기까지가 채워지고 나머지는 그대로다', () => {
    renderPanel(CLUSTER)
    for (const [label, value] of [
      ['노드 최대', '20'],
      ['노드 최소', '2'],
      ['노드가 뜨는 시간', '15'],
    ]) {
      type(label, value)
      enter(label)
    }

    choose(methodOf('노드 확장'), 'clusterAutoscaler')

    expect(numberFields()).toEqual([
      ['노드 최소', '2'],
      ['노드 최대', '20'],
      ['부르기까지', '10'],
      ['노드가 뜨는 시간', '180'],
      ['빈 노드를 지우기까지', '600'],
    ])
  })

  it('AC-17 방식을 바꾼 것이 되돌리기 한 단계이고, 되돌리면 줄과 고친 값이 돌아온다', () => {
    const { store, select } = renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')
    type('기준 사용률', '55')
    enter('기준 사용률')
    const before = numberFields()

    choose(methodOf('파드 확장'), 'queue')
    select(CLUSTER)
    choose(methodOf('노드 확장'), 'clusterAutoscaler')
    expect(steps(store)).toBe(3)
    act(() => store.update(undo))
    expect(methodOf('노드 확장')).toHaveValue('karpenter')
    expect(numberFields()).toEqual(NODE_FIELDS)
    select('api')
    expect(methodOf('파드 확장')).toHaveValue('queue')
    act(() => store.update(undo))

    expect(methodOf('파드 확장')).toHaveValue('utilization')
    expect(numberFields()).toEqual(before)
    expect(steps(store)).toBe(1)
  })

  it('"한 번에 늘리기"를 고르면 그 값만 바뀌고 되돌리기 한 단계다', () => {
    const { store } = renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')
    const before = settingsOf(store, 'api').autoscale
    const step = within(panel()).getByRole('combobox', { name: '한 번에 늘리기' })
    expect(step).toHaveDisplayValue('두 배까지')

    choose(step, 'one')

    expect(step).toHaveDisplayValue('하나씩')
    expect(settingsOf(store, 'api').autoscale).toEqual({ ...PRODUCTS.eks.settings.autoscale, enabled: true, step: 'one' })
    expect(before).toMatchObject({ step: 'double' })
    expect(steps(store)).toBe(1)
  })

  it('AC-18 자동 확장을 끄면 "파드 확장"에 켬·끔 줄만 남고 요약이 "꺼짐"이다', () => {
    renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')

    fireEvent.click(within(panel()).getByRole('switch', { name: '자동 확장' }))

    const pods = within(within(panel()).getByRole('group', { name: '파드 확장' }))
    expect(pods.queryAllByRole('textbox')).toEqual([])
    expect(pods.queryAllByRole('combobox')).toEqual([])
    toggleGroup('파드 확장')
    expect(head('파드 확장')).toHaveAccessibleDescription('꺼짐')
  })

  it('AC-18 Lambda 의 패널에는 확장 묶음이 없다', () => {
    renderPanel('worker')

    expect(within(panel()).queryByRole('group', { name: /확장$/ })).not.toBeInTheDocument()
  })

  it('AC-19 펼침은 다른 요소를 골랐다 돌아와도, 제품을 바꿔도 이어지고 되돌릴 것을 만들지 않는다', () => {
    const { store, select } = renderPanel('api')
    toggleGroup('파드 확장')

    select('cache')
    expect(within(panel()).queryByRole('group', { name: '파드 확장' })).not.toBeInTheDocument()
    select('api')

    expect(head('파드 확장')).toHaveAttribute('aria-expanded', 'true')
    expect(steps(store)).toBe(0)
  })

  it.each([
    ['파드 확장', '파드 하나가 맡을 건수', '0', '1~10,000 사이의 정수만 받습니다'],
    ['파드 확장', '파드 하나가 맡을 건수', '2.5', '1~10,000 사이의 정수만 받습니다'],
    ['파드 확장', '0개에서 깨우는 주기', '601', '1~600 사이의 값만 받습니다'],
    ['파드 확장', '줄이기 전 기다림', '3601', '0~3,600 사이의 값만 받습니다'],
    ['노드 확장', '부르기까지', '0', '1~600 사이의 값만 받습니다'],
    ['노드 확장', '빈 노드를 지우기까지', '-1', '0~3,600 사이의 값만 받습니다'],
  ])('AC-21 "%s"의 %s 에 "%s" 를 넣으면 받지 않고 "%s" 가 보인다', (title, label, text, alert) => {
    const { store, select } = renderPanel('api', AUTOSCALE_ON)
    if (title === '노드 확장') {
      select(CLUSTER)
    } else {
      toggleGroup(title)
      choose(methodOf(title), 'queue')
    }
    const before = store.get().present

    type(label, text)
    enter(label)

    expect(store.get().present).toBe(before)
    expect(within(within(panel()).getByRole('group', { name: title })).getByText(alert)).toBeVisible()
    expect(textbox(label)).toHaveAttribute('aria-invalid', 'true')
  })

  it('AC-9 사용률 기준에서 minReplicas 0 은 받지 않고 알리며, 큐 기준에서는 받는다', () => {
    const { store } = renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')

    type('minReplicas', '0')
    enter('minReplicas')
    expect(textbox('minReplicas')).toHaveAccessibleDescription('사용률 기준의 minReplicas는 1 이상이어야 합니다')
    expect(settingsOf(store, 'api').autoscale).toMatchObject({ min: 2 })
    fireEvent.blur(textbox('minReplicas'))

    choose(methodOf('파드 확장'), 'queue')
    type('minReplicas', '3')
    enter('minReplicas')
    type('minReplicas', '0')
    enter('minReplicas')
    expect(textbox('minReplicas')).not.toHaveAttribute('aria-invalid')
    expect(settingsOf(store, 'api').autoscale).toMatchObject({ min: 0 })
  })

  it('maxReplicas 가 0 이라 사용률 기준을 고를 수 없으면 큐 기준인 채로 까닭을 알리고, 칸을 떠나면 알림이 사라진다', () => {
    const { store } = renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')
    choose(methodOf('파드 확장'), 'queue')
    type('maxReplicas', '0')
    enter('maxReplicas')

    choose(methodOf('파드 확장'), 'utilization')

    expect(methodOf('파드 확장')).toHaveValue('queue')
    expect(methodOf('파드 확장')).toHaveAccessibleDescription('사용률 기준의 minReplicas는 1 이상이어야 합니다')
    expect(steps(store)).toBe(2)
    fireEvent.blur(methodOf('파드 확장'))
    expect(methodOf('파드 확장')).not.toHaveAccessibleDescription()
  })
})

describe('SPEC-003 설정 패널: 요소 — 이름과 제품', () => {
  it('이름은 Enter 에 바뀌고, 비운 채 떠나면 앞 이름으로 돌아간다', () => {
    const { store } = renderPanel('api')

    type('이름', '주문 서버')
    enter('이름')
    expect(elementOf(store, 'api').name).toBe('주문 서버')

    type('이름', '  ')
    fireEvent.blur(textbox('이름'))
    expect(textbox('이름')).toHaveValue('주문 서버')
    expect(elementOf(store, 'api').name).toBe('주문 서버')
  })

  it('AC-20 제품을 바꾸면 설정값이 새 제품의 기본값이 되고, 직접 지은 이름은 그대로다. 자리·연결도 그대로다', () => {
    const { store } = renderPanel('api')
    const before = elementOf(store, 'api')

    fireEvent.change(within(panel()).getByRole('combobox', { name: '제품' }), { target: { value: 'lambda' } })

    const after = elementOf(store, 'api')
    expect(after.settings).toEqual({ count: 1000, concurrency: 1, workTime: 0.2, requests: { cpu: 450, memory: 1024 }, autoscale: null, rollout: null })
    expect(after).toMatchObject({ name: 'API 서버', x: before.x, y: before.y })
    expect(store.get().present.connections).toBe(BASELINE_ARCHITECTURE.connections)
    expect(numberFields()).toEqual([
      ['개수', '1000'],
      ['하나당 동시 처리 수', '1'],
      ['자기 일 시간', '200'],
    ])
    // 제품을 바꾸면 슬라이더의 끝도 새 값에서 다시(4배)
    expect(within(panel()).getByRole('slider', { name: '개수' })).toHaveAttribute('max', '4000')
  })

  it('AC-20 제품 이름이던 이름은 새 제품 이름으로 따라 바뀐다', () => {
    const named: Architecture = {
      ...BASELINE_ARCHITECTURE,
      elements: BASELINE_ARCHITECTURE.elements.map((element) => (element.id === 'db' ? { ...element, name: 'RDS 작게' } : element)),
    }
    const { store } = renderPanel('db', named)

    fireEvent.change(within(panel()).getByRole('combobox', { name: '제품' }), { target: { value: 'rdsLarge' } })

    expect(elementOf(store, 'db').name).toBe('RDS 크게')
    expect(textbox('이름')).toHaveValue('RDS 크게')
    expect(textbox('동시 처리 수')).toHaveValue('32')
  })

  it('다른 요소를 고르면 패널의 칸과 슬라이더 끝이 그 요소의 것으로 바뀐다(앞 요소에서 치던 글자가 남지 않는다)', () => {
    const { select } = renderPanel('api')
    type('replicas', '99')

    select('worker')

    expect(textbox('이름')).toHaveValue('작업 처리')
    expect(textbox('개수')).toHaveValue('30')
    expect(within(panel()).getByRole('slider', { name: '개수' })).toHaveAttribute('max', '120')
  })
})

// 기준 예시에 ALB 에서 나가는 호출을 둘 더한 것(ALB → API 서버 셋)
const ALB_TO_THREE: Architecture = {
  duration: 300,
  regions: seoulOnly(),
  elements: [
    ...BASELINE_ARCHITECTURE.elements,
    createElement('eks', { id: 'api2', name: 'API 서버 2', x: 400, y: 360 }),
    createElement('eks', { id: 'api3', name: 'API 서버 3', x: 400, y: 540 }),
  ],
  connections: [...BASELINE_ARCHITECTURE.connections, createConnection('c8', 'alb', 'api2'), createConnection('c9', 'alb', 'api3')],
}

describe('SPEC-003 설정 패널: 연결 — 보이는 것', () => {
  it('AC-21 호출을 고르면 머리("앞 → 뒤"·호출) 아래에 비율(%, 슬라이더)·타임아웃(초)·재시도(번)가 그 연결의 값으로 보인다', () => {
    connectionPanel('c7')

    expect(within(panel()).getByRole('heading', { name: '작업 처리에서 외부 AI API까지' })).toHaveTextContent('작업 처리 → 외부 AI API')
    expect(within(panel()).getByText('호출', { selector: '.panel-kind' })).toBeVisible()
    expect(numberFields()).toEqual([
      ['비율', '100'],
      ['타임아웃', '30'],
      ['재시도', '0'],
    ])
    expect(textbox('타임아웃')).toHaveAccessibleDescription('초')
    expect(textbox('재시도')).toHaveAccessibleDescription('번')
    const slider = within(panel()).getByRole('slider', { name: '비율' })
    expect(slider).toHaveAttribute('max', '100')
    expect(slider).toHaveAttribute('aria-valuetext', '100%')
  })

  it('AC-21 넣기를 고르면 비율만 보인다(SPEC-014: 안내는 알아보기에)', () => {
    connectionPanel('c5')

    expect(within(panel()).getByText('넣기')).toBeVisible()
    expect(numberFields()).toEqual([['비율', '2']])
    expect(within(panel()).queryByRole('group', { name: '호출' })).not.toBeInTheDocument()
  })

  it('AC-21 꺼내기를 고르면 고칠 값이 없고 설정 구역도 없다(SPEC-014: 안내는 알아보기에)', () => {
    connectionPanel('c6')

    expect(within(panel()).getByText('꺼내기')).toBeVisible()
    expect(numberFields()).toEqual([])
    expect(within(panel()).queryByRole('slider')).not.toBeInTheDocument()
    expect(within(panel()).queryByRole('group', { name: '설정' })).not.toBeInTheDocument()
  })

  it('AC-21 로드 밸런서에서 나가는 호출에는 비율 줄 아래에 지금 몫이 보이고, 비율을 바꾸면 몫이 따라 바뀐다', () => {
    connectionPanel('c2', ALB_TO_THREE)
    const share = () => within(panel()).getByText(/나가는 호출 \d+개 가운데 이 연결의 몫/)
    expect(share()).toHaveTextContent('나가는 호출 3개 가운데 이 연결의 몫 33%')

    type('비율', '50')
    enter('비율')

    // 0.5 : 1 : 1
    expect(share()).toHaveTextContent('나가는 호출 3개 가운데 이 연결의 몫 20%')
  })

  it('AC-21 로드 밸런서가 아닌 앞에서 나가는 호출에는 지금 몫이 없다', () => {
    connectionPanel('c3')

    expect(within(panel()).queryByText(/이 연결의 몫/)).not.toBeInTheDocument()
  })

  it('AC-23 연결 카드의 머리에 있는 "지우기"를 누르면 지우기 처리기를 부른다', () => {
    const onDelete = vi.fn()
    connectionPanel('c6', BASELINE_ARCHITECTURE, onDelete)

    fireEvent.click(within(panel()).getByRole('button', { name: '지우기' }))

    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})

describe('SPEC-003 설정 패널: 연결 — 값 바꾸기', () => {
  it('AC-21 숫자 칸은 Enter 에 반영되고 화면 단위(%)를 아키텍처 값(0~1)으로 바꿔 넣는다. 다른 값은 그대로다', () => {
    const { store } = connectionPanel('c7')

    type('비율', '40')
    enter('비율')
    type('타임아웃', '1.5')
    enter('타임아웃')
    type('재시도', '2')
    enter('재시도')

    expect(connectionOf(store, 'c7')).toEqual({ id: 'c7', from: 'worker', to: 'ai', share: 0.4, timeout: 1.5, retries: 2, weight: 100, primary: false })
    expect(steps(store)).toBe(3)
  })

  it('AC-21 비율 슬라이더를 움직이는 동안 바로 반영되고, 놓으면 한 단계다', () => {
    const { store } = connectionPanel('c5')
    const slider = within(panel()).getByRole('slider', { name: '비율' })

    fireEvent.change(slider, { target: { value: '10' } })
    expect(connectionOf(store, 'c5').share).toBe(0.1)
    fireEvent.change(slider, { target: { value: '12' } })
    fireEvent.pointerUp(slider)

    expect(connectionOf(store, 'c5').share).toBe(0.12)
    expect(steps(store)).toBe(1)
  })

  it.each([
    ['비율', '120', '0~100 사이의 값만 받습니다'],
    ['타임아웃', '0', '0.1~60 사이의 값만 받습니다'],
    ['타임아웃', '61', '0.1~60 사이의 값만 받습니다'],
    ['재시도', '6', '0~5 사이의 정수만 받습니다'],
    ['재시도', '1.5', '0~5 사이의 정수만 받습니다'],
    ['재시도', 'abc', '0~5 사이의 정수만 받습니다'],
  ])('AC-17 연결의 %s 에 "%s" 를 넣으면 반영되지 않고 %s 가 보이며, 떠나면 앞 값으로 돌아간다', (label, text, alert) => {
    const { store } = connectionPanel('c7')
    const before = connectionOf(store, 'c7')

    type(label, text)
    enter(label)

    expect(connectionOf(store, 'c7')).toEqual(before)
    expect(within(panel()).getByText(alert)).toBeVisible()
    expect(textbox(label)).toHaveAttribute('aria-invalid', 'true')
    fireEvent.blur(textbox(label))
    expect(within(panel()).queryByText(alert)).not.toBeInTheDocument()
    expect(steps(store)).toBe(0)
  })

  it('다른 연결을 고르면 칸이 그 연결의 것으로 바뀐다(앞 연결에서 치던 글자가 남지 않는다)', () => {
    const { select } = connectionPanel('c7')
    type('타임아웃', '9')

    select({ type: 'connection', id: 'c2' })

    expect(textbox('타임아웃')).toHaveValue('3')
  })
})

describe('SPEC-022 설정 패널의 묶음 "파드의 한살이"', () => {
  const FIELDS = ['파드가 뜨는 시간', '준비까지', '끝나는 시간']

  it.each([
    ['끈', BASELINE_ARCHITECTURE],
    ['켠', AUTOSCALE_ON],
  ])('AC-1 자동 확장을 %s Deployment 의 카드에 접힌 묶음으로 있고, 펴면 세 칸이 초로 보인다', (_, architecture) => {
    renderPanel('api', architecture)
    expect(head('파드의 한살이')).toHaveAttribute('aria-expanded', 'false')
    expect(head('파드의 한살이')).toHaveAccessibleDescription('받기까지 30초 · 끝나는 데 5초')

    toggleGroup('파드의 한살이')
    expect(labelsIn('파드의 한살이')).toEqual(FIELDS)
    expect(FIELDS.map((label) => textbox(label)).map((field) => field instanceof HTMLInputElement && field.value)).toEqual(['20', '10', '5'])
    expect(textbox('파드가 뜨는 시간')).toHaveAccessibleDescription('초')
  })

  it('AC-1 세 값을 고치면 저마다 되돌리기 한 단계이고, 접힌 한 줄이 따라 바뀐다. 되돌리면 돌아온다', () => {
    const { store } = renderPanel('api')
    toggleGroup('파드의 한살이')
    for (const [label, value] of [['파드가 뜨는 시간', '12.5'], ['준비까지', '0'], ['끝나는 시간', '30']]) {
      type(label, value)
      enter(label)
    }
    expect(settingsOf(store, 'api').autoscale).toEqual({ ...PRODUCTS.eks.settings.autoscale, startupTime: 12.5, readyTime: 0, terminationTime: 30 })
    expect(steps(store)).toBe(3)
    toggleGroup('파드의 한살이')
    expect(head('파드의 한살이')).toHaveAccessibleDescription('받기까지 12.5초 · 끝나는 데 30초')

    act(() => store.update(undo))
    expect(settingsOf(store, 'api').autoscale).toMatchObject({ readyTime: 0, terminationTime: 5 })
    expect(head('파드의 한살이')).toHaveAccessibleDescription('받기까지 12.5초 · 끝나는 데 5초')
  })

  it('AC-1 0 보다 작은 값은 받지 않는다', () => {
    const { store } = renderPanel('api')
    toggleGroup('파드의 한살이')
    type('끝나는 시간', '-1')
    enter('끝나는 시간')
    expect(within(panel()).getByText('0 이상의 값만 받습니다')).toBeVisible()
    expect(steps(store)).toBe(0)
  })

  it('준비까지와 끝나는 시간에 포커스가 가면 실제의 무엇인지 한 줄로 말한다', () => {
    renderPanel('api')
    toggleGroup('파드의 한살이')
    fireEvent.focus(textbox('준비까지'))
    expect(textbox('준비까지')).toHaveAccessibleDescription(/readinessProbe 가 처음 성공할 때까지/)
    fireEvent.focus(textbox('끝나는 시간'))
    expect(textbox('끝나는 시간')).toHaveAccessibleDescription(/terminationGracePeriodSeconds\(기본 30초\)/)
  })

  it('AC-1 Lambda 의 카드에는 없다', () => {
    renderPanel('worker')
    expect(within(panel()).queryByRole('group', { name: '파드의 한살이' })).not.toBeInTheDocument()
  })
})

describe('SPEC-010 설정 패널의 쿠버네티스의 말', () => {
  const tip = () => screen.queryByRole('tooltip')

  it('AC-32 Deployment 를 고르면 종류가 "Deployment", 개수가 replicas 이고 나머지 칸의 이름은 그대로다', () => {
    renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')

    expect(within(panel()).getByText('Deployment')).toBeVisible()
    expect(within(panel()).queryByText('컴퓨트')).not.toBeInTheDocument()
    expect(numberFields().map(([label]) => label)).toEqual([
      'replicas',
      '하나당 동시 처리 수',
      '자기 일 시간',
      'requests.cpu',
      'requests.memory',
      'minReplicas',
      'maxReplicas',
      '기준 사용률',
      '확인 주기',
      '줄이기 전 기다림',
    ])
  })

  it('AC-32 AC-33 Lambda 는 "컴퓨트"와 "개수" 그대로이고, 올리거나 포커스가 가도 설명이 없다', () => {
    renderPanel('worker')
    const kind = within(panel()).getByText('컴퓨트')
    expect(within(panel()).queryByRole('button', { name: '컴퓨트' })).not.toBeInTheDocument()

    fireEvent.pointerEnter(kind)
    fireEvent.pointerEnter(within(panel()).getByText('개수'))
    act(() => textbox('개수').focus())
    expect(tip()).toBeNull()
  })

  it.each([
    ['Deployment', '같은 파드를 몇 개 띄워 둘지 선언하는 오브젝트'],
    ['replicas', 'Deployment 의 파드 수'],
    ['minReplicas', '파드 확장이 지키는 가장 적은 파드 수'],
    ['maxReplicas', '파드 확장이 지키는 가장 많은 파드 수'],
    ['requests.cpu', '파드 하나가 노드에서 차지하는 CPU 의 자리(1,000m = vCPU 하나)'],
    ['requests.memory', '파드 하나가 노드에서 차지하는 메모리의 자리'],
  ])('AC-33 %s 에 올리면 "%s" 가 뜨고 벗어나면 사라진다', (word, hint) => {
    renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')
    const label = within(panel()).getByText(word)

    fireEvent.pointerEnter(label, { clientX: 10, clientY: 10 })
    expect(tip()).toHaveTextContent(hint)
    fireEvent.pointerLeave(label)
    expect(tip()).toBeNull()
  })

  it('AC-33 칸이나 Deployment 에 포커스가 가면 설명이 뜨고 그 설명으로 읽히며, 하나만 뜬다. 떠나거나 Esc 면 사라진다', () => {
    renderPanel('api', AUTOSCALE_ON)
    toggleGroup('파드 확장')

    act(() => textbox('replicas').focus())
    expect(textbox('replicas')).toHaveAccessibleDescription('Deployment 의 파드 수')
    act(() => textbox('minReplicas').focus())
    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
    expect(textbox('minReplicas')).toHaveAccessibleDescription('파드 확장이 지키는 가장 적은 파드 수')
    expect(textbox('replicas')).not.toHaveAccessibleDescription()

    fireEvent.keyDown(textbox('minReplicas'), { key: 'Escape' })
    expect(tip()).toBeNull()

    act(() => within(panel()).getByText('Deployment').focus())
    expect(within(panel()).getByText('Deployment')).toHaveAccessibleDescription('같은 파드를 몇 개 띄워 둘지 선언하는 오브젝트')
    act(() => textbox('자기 일 시간').focus())
    expect(tip()).toBeNull()
  })

  it('AC-33 설명이 떠 있는 채로 다른 요소를 고르면 설명도 사라지고, 다시 골라도 저절로 뜨지 않는다', () => {
    const { select } = renderPanel('api')
    fireEvent.pointerEnter(within(panel()).getByText('replicas'))
    expect(tip()).not.toBeNull()

    select('db')
    expect(tip()).toBeNull()
    select('api')
    expect(tip()).toBeNull()
  })
})

describe('SPEC-012 설정 패널의 노드의 크기', () => {
  const note = (text: string) => within(panel()).getByText(text)
  const instance = () => within(panel()).getByRole('combobox', { name: '인스턴스 종류' })
  const requestsOf = (store: EditorStore) => settingsOf(store, 'api').requests

  function commit(name: string, text: string): void {
    type(name, text)
    enter(name)
  }

  it('AC-12 "자기 일 시간" 아래에 단위 m·Mi 의 두 칸이 있고, 값 하나를 고치는 것이 되돌리기 한 단계다. 다른 값은 그대로다', () => {
    const { store } = renderPanel('api')
    const before = settingsOf(store, 'api')
    expect(numberFields().slice(2)).toEqual([
      ['자기 일 시간', '60'],
      ['requests.cpu', '450'],
      ['requests.memory', '1024'],
    ])
    expect(textbox('requests.cpu')).toHaveAccessibleDescription('m')
    expect(textbox('requests.memory')).toHaveAccessibleDescription('Mi')

    commit('requests.cpu', '250')
    expect(steps(store)).toBe(1)
    commit('requests.memory', '3072')
    expect(steps(store)).toBe(2)
    expect(settingsOf(store, 'api')).toEqual({ ...before, requests: { cpu: 250, memory: 3072 } })

    act(() => store.update(undo))
    expect(requestsOf(store)).toEqual({ cpu: 250, memory: 1024 })
    expect(textbox('requests.memory')).toHaveValue('1024')
    act(() => store.update(undo))
    expect(settingsOf(store, 'api')).toEqual(before)
  })

  it.each([
    ['requests.cpu', '9', '10~8,000 사이의 정수만 받습니다'],
    ['requests.cpu', '450.5', '10~8,000 사이의 정수만 받습니다'],
    ['requests.memory', '32769', '16~32,768 사이의 정수만 받습니다'],
  ])('AC-12 %s 에 "%s" 를 넣으면 받지 않고 "%s" 가 보인다', (label, text, alert) => {
    const { store } = renderPanel('api')
    commit(label, text)

    expect(steps(store)).toBe(0)
    expect(textbox(label)).toHaveAttribute('aria-invalid', 'true')
    expect(within(panel()).getByText(alert)).toBeVisible()
  })

  it('AC-12 Lambda 에는 요청량의 칸과 한 줄이 없다', () => {
    renderPanel('worker')
    expect(within(panel()).queryByRole('textbox', { name: /^requests/ })).not.toBeInTheDocument()
    expect(within(panel()).queryByText(/하나에 \d+개/)).not.toBeInTheDocument()
  })

  it('AC-13 칸 아래 한 줄이 요청량을 바꾸면 따라 바뀌고, 클러스터의 인스턴스 종류를 바꾸고 돌아와도 따라 바뀌어 있다', () => {
    const { select } = renderPanel('api')
    expect(note('m7g.large 하나에 4개 — CPU 가 먼저 찬다')).toBeVisible()

    commit('requests.cpu', '250')
    expect(note('m7g.large 하나에 7개 — CPU 가 먼저 찬다')).toBeVisible()
    commit('requests.memory', '3072')
    expect(note('m7g.large 하나에 2개 — 메모리가 먼저 찬다')).toBeVisible()

    select(CLUSTER)
    fireEvent.change(instance(), { target: { value: 'r7g.large' } })
    select('api')
    expect(note('r7g.large 하나에 5개 — 메모리가 먼저 찬다')).toBeVisible()
  })

  it('AC-14 하나도 들어가지 않는 요청량은 받고, 한 줄이 놓이지 않는 까닭을 말한다', () => {
    const { store } = renderPanel('api')
    commit('requests.cpu', '2000')

    expect(requestsOf(store)).toEqual({ cpu: 2000, memory: 1024 })
    expect(note('m7g.large 에는 놓이지 않는다 — CPU 요청이 줄 수 있는 양(1,930m)보다 크다')).toBeVisible()
    commit('requests.cpu', '450')
    commit('requests.memory', '8000')
    expect(note('m7g.large 에는 놓이지 않는다 — 메모리 요청이 줄 수 있는 양(7,518Mi)보다 크다')).toBeVisible()
  })

  it('AC-15 클러스터의 카드에 인스턴스 종류 여섯과 줄 수 있는 양이 있고 "노드당 파드 수"는 없다. 고르는 것이 되돌리기 한 단계다', () => {
    const { store } = renderPanel(CLUSTER)
    const nodes = nodesOf(store.get().present)
    expect(instance()).toHaveValue('m7g.large')
    expect(within(instance()).getAllByRole('option').map((option) => option.textContent)).toEqual([
      't4g.medium · 2 vCPU · 4 GiB · $0.04',
      'c7g.large · 2 vCPU · 4 GiB · $0.08',
      'm7g.large · 2 vCPU · 8 GiB · $0.10',
      'r7g.large · 2 vCPU · 16 GiB · $0.13',
      'm7g.xlarge · 4 vCPU · 16 GiB · $0.20',
      'm7g.2xlarge · 8 vCPU · 32 GiB · $0.40',
    ])
    expect(note('줄 수 있는 양 CPU 1,930m · 메모리 7,518Mi · 파드 29개까지')).toBeVisible()
    expect(within(panel()).queryByText('노드당 파드 수')).not.toBeInTheDocument()

    fireEvent.change(instance(), { target: { value: 'm7g.xlarge' } })
    expect(nodesOf(store.get().present)).toEqual({ ...nodes, instanceType: 'm7g.xlarge' })
    expect(steps(store)).toBe(1)
    expect(note('줄 수 있는 양 CPU 3,920m · 메모리 15,391Mi · 파드 58개까지')).toBeVisible()

    act(() => store.update(undo))
    expect(instance()).toHaveValue('m7g.large')
    expect(note('줄 수 있는 양 CPU 1,930m · 메모리 7,518Mi · 파드 29개까지')).toBeVisible()
  })
})

describe('SPEC-013 설정 패널의 값 한 줄', () => {
  // 제품 칸 바로 다음의 한 줄. 설명 줄은 역할이 없는 글이라 칸의 줄 다음 것을 읽는다
  const afterProduct = () => within(panel()).getByRole('combobox', { name: '제품' }).closest('.panel-field')?.nextElementSibling

  it.each([
    ['alb', '시간당 $0.0225 + 지나간 양'],
    ['api', '클러스터 시간당 $0.10 + 노드 — 노드의 값은 클러스터에서 정합니다'],
    ['worker', '요청 100만 건에 $0.20 + 실행 시간'],
    ['queue', '요청 100만 건에 $0.40'],
    ['cache', 'cache.m7g.large · 시간당 $0.19'],
    ['db', 'db.t4g.medium · 시간당 $0.10'],
  ])('AC-21 %s 의 제품 바로 아래에 "%s" 가 있다', (id, text) => {
    renderPanel(id)
    expect(afterProduct()).toHaveTextContent(text)
    expect(within(panel()).getByText(text)).toBeVisible()
  })

  it.each(['user', 'ai'])('AC-21 값을 세지 않는 %s 에는 값의 줄이 없다. 제품이 하나뿐이라 제품 칸도 없다(SPEC-014)', (id) => {
    renderPanel(id)
    expect(within(panel()).queryByRole('combobox', { name: '제품' })).not.toBeInTheDocument()
    expect(panel()).not.toHaveTextContent('$')
  })

  it('AC-21 제품을 바꾸면 그 제품의 값이 되고, 되돌리면 돌아온다', () => {
    const { store } = renderPanel('db')
    fireEvent.change(within(panel()).getByRole('combobox', { name: '제품' }), { target: { value: 'rdsLarge' } })
    expect(afterProduct()).toHaveTextContent('db.m7g.xlarge · 시간당 $0.47')

    act(() => store.update(undo))
    expect(afterProduct()).toHaveTextContent('db.t4g.medium · 시간당 $0.10')
  })

  it('AC-22 고른 인스턴스 종류의 시간당 값이 칸 아래에도 있고, 다른 것을 고르면 따라 바뀐다', () => {
    renderPanel(CLUSTER)
    const instance = within(panel()).getByRole('combobox', { name: '인스턴스 종류' })
    expect(within(instance).getByRole('option', { name: 'm7g.large · 2 vCPU · 8 GiB · $0.10' })).toBeInTheDocument()
    expect(within(panel()).getByText('노드 하나에 시간당 $0.10')).toBeVisible()

    fireEvent.change(instance, { target: { value: 'm7g.2xlarge' } })
    expect(within(panel()).getByText('노드 하나에 시간당 $0.40')).toBeVisible()
  })
})

describe('SPEC-018 리전마다 그리기 — 연결의 카드', () => {
  const MEASURED = /^공개 측정값/

  it('AC-17 리전을 건너는 연결의 카드에 "리전 사이 177ms"와 값의 출처가 있고, 같은 리전 안의 연결에는 없다', () => {
    const { select } = connectionPanel('c-cross', twoRegions())
    expect(within(panel()).getByText('리전 사이 177ms')).toBeVisible()
    expect(within(panel()).getByText(MEASURED)).not.toHaveTextContent('사용자')
    select({ type: 'connection', id: 'c-virginia-db' })
    expect(within(panel()).queryByText(/리전 사이/)).toBeNull()
    expect(within(panel()).queryByText(MEASURED)).toBeNull()
  })

  it('AC-17 사용자의 연결이면 사용자와 리전 사이도 리전끼리의 값으로 본다고 말한다', () => {
    connectionPanel('abroad', { ...twoRegions(), connections: [createConnection('abroad', 'korea', 'virginia-alb')] })
    expect(within(panel()).getByText('리전 사이 177ms')).toBeVisible()
    expect(within(panel()).getByText(MEASURED)).toHaveTextContent('사용자와 리전 사이도 리전끼리의 값으로 봅니다')
  })
})

describe('SPEC-024 롤링 배포 — 카드의 묶음 "배포"', () => {
  const toggle = () => within(panel()).getByRole('switch', { name: '배포' })
  const enterValue = (label: string, value: string) => {
    type(label, value)
    enter(label)
  }

  it('AC-1 Deployment 의 카드에 접힌 묶음으로 있고, 켜면 시작이 생긴다. 접힌 한 줄이 값을 따른다', () => {
    renderPanel('api')
    expect(head('배포')).toHaveAttribute('aria-expanded', 'false')
    expect(head('배포')).toHaveAccessibleDescription('25% · 25%')
    toggleGroup('배포')
    expect(toggle()).not.toBeChecked()
    expect(labelsIn('배포')).toEqual(['maxSurge', 'maxUnavailable'])
    expect(within(panel()).getByText('시작을 바꾸면 처음부터 다시 돕니다')).toBeVisible()

    fireEvent.click(toggle())
    expect(labelsIn('배포')).toEqual(['시작', 'maxSurge', 'maxUnavailable'])
    toggleGroup('배포')
    expect(head('배포')).toHaveAccessibleDescription('1:00 · 25% · 25%')
  })

  it('AC-1 켜고 값을 고치면 저마다 되돌리기 한 단계이고, 되돌리면 돌아온다', () => {
    const { store } = renderPanel('api')
    toggleGroup('배포')
    fireEvent.click(toggle())
    enterValue('시작', '95')
    enterValue('maxSurge', '50')
    enterValue('maxUnavailable', '0')
    expect(settingsOf(store, 'api').rollout).toEqual({ enabled: true, start: 95, maxSurge: 50, maxUnavailable: 0 })
    expect(steps(store)).toBe(4)
    for (let count = 0; count < 4; count += 1) act(() => store.update(undo))
    expect(settingsOf(store, 'api').rollout).toEqual(PRODUCTS.eks.settings.rollout)
    expect(toggle()).not.toBeChecked()
  })

  it('받지 않는 시작을 알리는 문장의 끝은 그 문서의 시험 길이다', () => {
    const { store } = renderPanel('api')
    toggleGroup('배포')
    fireEvent.click(toggle())
    enterValue('시작', '301')
    expect(within(panel()).getByText('0~300 사이의 정수만 받습니다')).toBeVisible()
    enterValue('maxSurge', '12.5')
    expect(within(panel()).getByText('0~100 사이의 정수만 받습니다')).toBeVisible()
    expect(steps(store)).toBe(1)
  })

  it('AC-4 둘 다 0% 는 받지 않고 까닭이 칸 아래에 뜬다', () => {
    const { store } = renderPanel('api')
    toggleGroup('배포')
    enterValue('maxSurge', '0')
    enterValue('maxUnavailable', '0')
    expect(within(panel()).getByText('maxSurge 와 maxUnavailable 이 둘 다 0 일 수는 없습니다')).toBeVisible()
    expect(textbox('maxUnavailable')).toBeInvalid()
    expect(settingsOf(store, 'api').rollout).toMatchObject({ maxSurge: 0, maxUnavailable: 25 })
  })

  it('스위치와 두 값에 포커스가 가면 뜻이 한 줄로 뜬다', () => {
    renderPanel('api')
    toggleGroup('배포')
    fireEvent.focus(toggle())
    expect(toggle()).toHaveAccessibleDescription(/롤링 업데이트/)
    fireEvent.focus(textbox('maxSurge'))
    expect(textbox('maxSurge')).toHaveAccessibleDescription(/올림한다/)
    fireEvent.focus(textbox('maxUnavailable'))
    expect(textbox('maxUnavailable')).toHaveAccessibleDescription(/내림한다/)
  })

  it('Lambda 의 카드에는 없다', () => {
    renderPanel('worker')
    expect(within(panel()).queryByRole('group', { name: '배포' })).not.toBeInTheDocument()
  })
})
