import { fireEvent, render, screen, within } from '@testing-library/react'
import { useMemo, useSyncExternalStore } from 'react'
import { describe, expect, it } from 'vitest'
import type { Selection } from '../canvas/selection'
import { createEditor } from '../edit/editor'
import { createEditorStore, type EditorStore } from '../edit/editorStore'
import type { Architecture, SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createPanelActions } from './panelActions'
import { SelectedPanel } from './SelectedPanel'

// 패널을 실제 편집 상태 저장소와 명령에 잇는다(App 과 같은 길). 고른 것은 바꿔 그릴 수 있다
function renderPanel(selectedId: string, architecture: Architecture = BASELINE_ARCHITECTURE) {
  const store = createEditorStore(createEditor(architecture), () => undefined)
  function Harness({ selection }: { selection: Selection }) {
    const editor = useSyncExternalStore(store.subscribe, store.get)
    const actions = useMemo(() => createPanelActions(store), [])
    return <SelectedPanel architecture={editor.present} selection={selection} actions={actions} />
  }
  const view = render(<Harness selection={{ type: 'element', id: selectedId }} />)
  return {
    store,
    select: (id: string) => view.rerender(<Harness selection={{ type: 'element', id }} />),
  }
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
  return screen.getByRole('complementary', { name: '설정' })
}

function textbox(name: string): HTMLElement {
  return within(panel()).getByRole('textbox', { name })
}

function type(name: string, text: string): void {
  fireEvent.change(textbox(name), { target: { value: text } })
}

function enter(name: string): void {
  fireEvent.keyDown(textbox(name), { key: 'Enter' })
}

// 칸의 이름·값을 줄 순서대로(이름·제품 아래의 줄만)
function numberFields(): Array<[string, string]> {
  return within(panel())
    .getAllByRole('textbox')
    .filter((field) => field instanceof HTMLInputElement && field.getAttribute('aria-label') !== '이름')
    .map((field) => (field instanceof HTMLInputElement ? [field.labels?.[0]?.textContent ?? '', field.value] : ['', '']))
}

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
    expect(within(panel()).getByText('컴퓨트')).toBeVisible()
    expect(within(panel()).getByRole('combobox', { name: '제품' })).toHaveValue('eks')
    expect(within(panel()).getAllByRole('option').map((option) => option.textContent)).toEqual(['EKS', 'Lambda'])
    expect(numberFields()).toEqual([
      ['개수', '16'],
      ['하나당 동시 처리 수', '8'],
      ['자기 일 시간', '60'],
    ])
    expect(textbox('자기 일 시간')).toHaveAccessibleDescription('ms')
    expect(within(panel()).getByRole('slider', { name: '개수' })).toHaveAttribute('aria-valuetext', '16개')
    expect(within(panel()).getByRole('switch', { name: '자동 확장' })).not.toBeChecked()
  })

  it('AC-15 캐시는 초당 한도·자기 일 시간(ms)·적중률(%, 슬라이더 0~100)', () => {
    renderPanel('cache')

    expect(numberFields()).toEqual([
      ['초당 한도', '20000'],
      ['자기 일 시간', '2'],
      ['적중률', '70'],
    ])
    const slider = within(panel()).getByRole('slider', { name: '적중률' })
    expect(slider).toHaveValue('70')
    expect(slider).toHaveAttribute('max', '100')
    expect(slider).toHaveAttribute('aria-valuetext', '70%')
  })

  it('AC-22 발생원의 패널에는 값이 없고 조작 줄을 가리키는 한 줄이 보인다', () => {
    renderPanel('user')

    expect(within(panel()).getByText('초당 요청 수는 아래 조작 줄에서 바꿉니다')).toBeVisible()
    expect(numberFields()).toEqual([])
    expect(within(panel()).queryByRole('slider')).not.toBeInTheDocument()
  })

  it('AC-19 Lambda 에는 자동 확장 줄이 없다', () => {
    renderPanel('worker')

    expect(within(panel()).queryByRole('switch', { name: '자동 확장' })).not.toBeInTheDocument()
    expect(numberFields().map(([label]) => label)).toEqual(['개수', '하나당 동시 처리 수', '자기 일 시간'])
  })

  it('지우기 단추는 아직 없다(#62)', () => {
    renderPanel('api')

    expect(within(panel()).queryByRole('button', { name: '지우기' })).not.toBeInTheDocument()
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
  it('AC-18 개수 슬라이더를 움직이는 동안 바로 반영되고, 끌기 한 번(놓을 때까지)은 되돌리기 한 단계다', () => {
    const { store } = renderPanel('api')
    const slider = within(panel()).getByRole('slider', { name: '개수' })

    fireEvent.change(slider, { target: { value: '20' } })
    expect(settingsOf(store, 'api').count).toBe(20)
    expect(textbox('개수')).toHaveValue('20')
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

  it('AC-18 개수 슬라이더의 끝은 패널을 연 때 값의 4배이고, 숫자 칸에 더 큰 값을 넣으면 늘어나 슬라이더를 내려도 줄지 않는다', () => {
    renderPanel('api')
    const slider = () => within(panel()).getByRole('slider', { name: '개수' })
    expect(slider()).toHaveAttribute('max', '64')

    type('개수', '100')
    enter('개수')
    expect(slider()).toHaveAttribute('max', '100')
    fireEvent.change(slider(), { target: { value: '10' } })

    expect(slider()).toHaveAttribute('max', '100')
  })
})

describe('SPEC-003 설정 패널: 요소 — 자동 확장', () => {
  it('AC-19 자동 확장을 켜면 다섯 줄이 더 보이고, 끄면 사라진다', () => {
    const { store } = renderPanel('api')

    fireEvent.click(within(panel()).getByRole('switch', { name: '자동 확장' }))

    expect(numberFields()).toEqual([
      ['개수', '16'],
      ['하나당 동시 처리 수', '8'],
      ['자기 일 시간', '60'],
      ['최소', '2'],
      ['최대', '30'],
      ['기준 사용률', '70'],
      ['확인 주기', '15'],
      ['뜨는 시간', '30'],
    ])
    expect(settingsOf(store, 'api').autoscale).toMatchObject({ enabled: true })
    fireEvent.click(within(panel()).getByRole('switch', { name: '자동 확장' }))
    expect(within(panel()).queryByRole('textbox', { name: '최소' })).not.toBeInTheDocument()
  })

  it.each([
    ['최소', '40'],
    ['최대', '1'],
  ])('AC-19 %s 에 %s 를 넣어 최소가 최대보다 커지면 받지 않고 "최소는 최대보다 클 수 없습니다"', (label, text) => {
    const { store } = renderPanel('api', AUTOSCALE_ON)
    const before = settingsOf(store, 'api')

    type(label, text)
    enter(label)

    expect(settingsOf(store, 'api')).toEqual(before)
    expect(within(panel()).getByText('최소는 최대보다 클 수 없습니다')).toBeVisible()
  })

  it('AC-19 기준 사용률은 % 로 넣는다', () => {
    const { store } = renderPanel('api', AUTOSCALE_ON)

    type('기준 사용률', '50')
    enter('기준 사용률')

    expect(settingsOf(store, 'api').autoscale).toMatchObject({ targetUtilization: 0.5 })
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
    expect(after.settings).toEqual({ count: 1000, concurrency: 1, workTime: 0.2, autoscale: null })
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
    type('개수', '99')

    select('worker')

    expect(textbox('이름')).toHaveValue('작업 처리')
    expect(textbox('개수')).toHaveValue('30')
    expect(within(panel()).getByRole('slider', { name: '개수' })).toHaveAttribute('max', '120')
  })
})
