import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Selection } from '../canvas/selection'
import { createEditor } from '../edit/editor'
import { createEditorStore } from '../edit/editorStore'
import { ENTRY_BY_ID, type EntryId } from '../learn/entries'
import { FIRST_REGION_ID, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { failingStorage, memoryStorage } from '../test/storage'
import type { KeyValueStorage } from '../workspace/storage'
import { createPanelActions } from './panelActions'
import { SelectedPanel } from './SelectedPanel'
import { queryCard } from '../test/frame'
import { LEARN_FOLD_KEY, useGroupFolds } from './useGroupFolds'

// 설정 패널의 알아보기(SPEC-011 #254): 묶음과 방식 옆 단추. 창이 뜨고 포커스가 돌아오는 것, 실제 배치는 e2e/learn-panel.spec.ts

type Rendered = { select(next: Selection | null): void; onLearn: ReturnType<typeof vi.fn<(id: EntryId) => void>>; steps(): number }

const AUTOSCALE_ON: Architecture = {
  ...BASELINE_ARCHITECTURE,
  elements: BASELINE_ARCHITECTURE.elements.map((element) =>
    element.kind === 'compute' && element.settings.autoscale !== null
      ? { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, enabled: true } } }
      : element,
  ),
}

// 패널을 실제 편집 상태 저장소와 접기 기억에 잇는다(App 과 같은 길). 넣은 저장소로 다시 그리면 새로 고친 것과 같다
function renderPanel(selected: Selection, { architecture = BASELINE_ARCHITECTURE, storage = memoryStorage() }: { architecture?: Architecture; storage?: KeyValueStorage | null } = {}): Rendered {
  const store = createEditorStore(createEditor(architecture), () => undefined)
  const onLearn = vi.fn<(id: EntryId) => void>()
  function Harness({ selection }: { selection: Selection | null }) {
    const editor = useSyncExternalStore(store.subscribe, store.get)
    const actions = useMemo(() => createPanelActions(store), [])
    const [used] = useState(storage)
    const folds = useGroupFolds(used)
    return (
      <SelectedPanel
        architecture={editor.present}
        selection={selection}
        actions={actions}
        folds={folds}
        badge={null}
        now={null}
        clusterCounts="Deployment 1개 · 파드 16"
        onPickCluster={() => undefined}
        onLearn={onLearn}
        onDuplicate={() => undefined}
        onDelete={() => undefined}
      />
    )
  }
  const view = render(<Harness selection={selected} />)
  return { select: (next) => view.rerender(<Harness selection={next} />), onLearn, steps: () => store.get().past.length }
}

const CLUSTER: Selection = { type: 'cluster', region: FIRST_REGION_ID }
const element = (id: string): Selection => ({ type: 'elements', ids: [id] })

function connection(from: string, to: string): Selection {
  const found = BASELINE_ARCHITECTURE.connections.find((candidate) => candidate.from === from && candidate.to === to)
  if (!found) throw new Error(`${from} → ${to} 연결이 없다`)
  return { type: 'connection', id: found.id }
}

function panel() {
  return within(screen.getByRole('region', { name: '고른 것' }))
}

function head(): HTMLElement {
  return panel().getByRole('button', { name: '알아보기' })
}

function group() {
  return within(panel().getByRole('group', { name: '알아보기' }))
}

function headAt(name: string): HTMLElement {
  return panel().getByRole('button', { name })
}

function choose(scope: ReturnType<typeof within>, name: string, value: string): void {
  fireEvent.change(scope.getByRole('combobox', { name }), { target: { value } })
}

// 화면에 보이는 글: 백틱은 코드 글꼴이 되어 남지 않는다
function shown(id: EntryId, key: 'one' | 'role' | 'when'): string {
  return ENTRY_BY_ID[id][key].replaceAll('`', '')
}

function definitions(): Array<string | null> {
  return group().getAllByRole('definition').map((field) => field.textContent)
}

// 스펙 "설정 패널의 알아보기"의 표
const PICKED: ReadonlyArray<readonly [string, Selection, EntryId]> = [
  ['발생원', element('user'), 'user'],
  ['로드 밸런서', element('alb'), 'loadBalancer'],
  ['컴퓨트 · EKS', element('api'), 'deployment'],
  ['컴퓨트 · Lambda', element('worker'), 'lambda'],
  ['큐', element('queue'), 'queue'],
  ['캐시', element('cache'), 'cache'],
  ['DB', element('db'), 'db'],
  ['외부 API', element('ai'), 'externalApi'],
  ['연결 — 호출', connection('user', 'alb'), 'call'],
  ['연결 — 넣기', connection('api', 'queue'), 'enqueue'],
  ['연결 — 꺼내기', connection('queue', 'worker'), 'enqueue'],
  ['클러스터', CLUSTER, 'eks'],
]

describe('SPEC-011 설정 패널의 묶음 "알아보기"', () => {
  it.each(PICKED)('AC-8·AC-9·AC-11 %s: 맨 아래 묶음이 접힌 채 그 항목의 한 줄을 보이고, 펴면 역할 · 언제 쓰나와 "더 보기"가 보인다', (_, selection, id) => {
    renderPanel(selection)

    expect(head()).toHaveAttribute('aria-expanded', 'false')
    expect(head()).toHaveAccessibleDescription(shown(id, 'one'))
    expect(group().getByText(shown(id, 'one'))).toBeVisible()
    expect(group().queryByRole('definition')).not.toBeInTheDocument()
    // 묶음 뒤에는 아무것도 없다("지우기"는 머리에 있다, SPEC-014)
    const buttons = panel().getAllByRole('button')
    expect(buttons.slice(buttons.indexOf(head()) + 1).map((button) => button.textContent)).toEqual([])

    fireEvent.click(head())

    expect(group().getAllByRole('term').map((term) => term.textContent)).toEqual(['역할', '언제 쓰나'])
    expect(definitions()).toEqual([shown(id, 'role'), shown(id, 'when')])
    expect(group().getByRole('button', { name: `${ENTRY_BY_ID[id].name} 더 보기` })).toHaveTextContent(/^더 보기$/)
    expect(group().queryByText(shown(id, 'one'))).not.toBeInTheDocument()
  })

  it('AC-8 여럿을 고른 패널에는 묶음이 없고, 고른 것이 없으면 카드가 없다', () => {
    const { select } = renderPanel({ type: 'elements', ids: ['api', 'db'] })
    expect(panel().getByRole('button', { name: '지우기' })).toBeVisible()
    expect(panel().queryByRole('group', { name: '알아보기' })).not.toBeInTheDocument()

    select(null)
    expect(queryCard()).not.toBeInTheDocument()
  })

  it('AC-10 제품을 EKS 에서 Lambda 로 바꾸면 편 채로 글이 Lambda 의 것으로 바뀐다', () => {
    const { onLearn } = renderPanel(element('api'))
    fireEvent.click(head())
    expect(definitions()).toEqual([shown('deployment', 'role'), shown('deployment', 'when')])

    choose(panel(), '제품', 'lambda')

    expect(definitions()).toEqual([shown('lambda', 'role'), shown('lambda', 'when')])
    fireEvent.click(group().getByRole('button', { name: 'Lambda 더 보기' }))
    expect(onLearn).toHaveBeenCalledExactlyOnceWith('lambda')
  })

  it('AC-12 펴면 다른 요소 · 연결 · 클러스터에서도 펴져 있고 새로 고쳐도 이어진다. 접은 것도 같다. 되돌릴 것은 만들지 않는다', () => {
    const storage = memoryStorage()
    const first = renderPanel(element('api'), { storage })
    fireEvent.click(head())
    for (const [name, selection, id] of PICKED) {
      first.select(selection)
      expect(head(), name).toHaveAttribute('aria-expanded', 'true')
      expect(definitions()[0], name).toBe(shown(id, 'role'))
    }
    expect(first.steps()).toBe(0)

    cleanup()
    const second = renderPanel(element('db'), { storage })
    expect(head()).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(head())
    second.select(CLUSTER)
    expect(head()).toHaveAttribute('aria-expanded', 'false')

    cleanup()
    renderPanel(element('db'), { storage })
    expect(head()).toHaveAttribute('aria-expanded', 'false')
  })

  it('AC-12 확장 묶음의 펼침은 저장하지 않는다: 새로 고치면 "파드 확장"도 "노드 확장"도 접혀 있다', () => {
    const storage = memoryStorage()
    const { select } = renderPanel(element('api'), { storage })
    fireEvent.click(headAt('파드 확장'))
    select(CLUSTER)
    fireEvent.click(headAt('노드 확장'))
    expect(headAt('노드 확장')).toHaveAttribute('aria-expanded', 'true')
    expect(storage.items.size).toBe(0)

    cleanup()
    const again = renderPanel(element('api'), { storage })
    expect(headAt('파드 확장')).toHaveAttribute('aria-expanded', 'false')
    again.select(CLUSTER)
    expect(headAt('노드 확장')).toHaveAttribute('aria-expanded', 'false')
  })

  it.each([
    ['저장소가 없다', () => null],
    ['쓰기가 던진다', () => failingStorage()],
    ['알 수 없는 값이 적혀 있다', () => memoryStorage({ [LEARN_FOLD_KEY]: '?' })],
  ])('AC-12 %s: 접힌 채 시작하고 이 탭에서는 펼침이 이어진다', (_, storageOf) => {
    const { select } = renderPanel(element('api'), { storage: storageOf() })
    expect(head()).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(head())
    select(element('db'))
    expect(head()).toHaveAttribute('aria-expanded', 'true')
  })

  it('AC-13 "더 보기"를 누르면 단추가 포커스를 받고 그 항목으로 창을 연다', () => {
    const { onLearn } = renderPanel(element('api'))
    fireEvent.click(head())
    const more = group().getByRole('button', { name: 'Deployment 더 보기' })

    fireEvent.click(more)

    expect(more).toHaveFocus()
    expect(onLearn).toHaveBeenCalledExactlyOnceWith('deployment')
  })
})

describe('SPEC-011 방식 옆 단추', () => {
  it.each([
    ['파드 확장', element('api'), [['utilization', 'HPA', 'hpa'], ['queue', 'KEDA', 'keda']]],
    ['노드 확장', CLUSTER, [['karpenter', 'Karpenter', 'karpenter'], ['clusterAutoscaler', 'Cluster Autoscaler', 'clusterAutoscaler']]],
  ] as const)('AC-14 "%s"의 단추는 이름과 여는 항목이 고른 방식을 따르고, 누르면 포커스를 받는다', (title, selection, methods) => {
    const { onLearn } = renderPanel(selection, { architecture: AUTOSCALE_ON })
    fireEvent.click(headAt(title))
    const scope = within(panel().getByRole('group', { name: title }))

    for (const [method, name, id] of methods) {
      choose(scope, '방식', method)
      // 단추는 하나다(앞 방식의 것이 남지 않는다)
      expect(scope.getAllByRole('button', { name: /알아보기$/ })).toHaveLength(1)
      const button = scope.getByRole('button', { name: `${name} 알아보기` })
      fireEvent.click(button)
      expect(button).toHaveFocus()
      expect(onLearn).toHaveBeenLastCalledWith(id)
    }
    expect(onLearn).toHaveBeenCalledTimes(2)
  })

  it('AC-14 자동 확장을 끄면 방식 칸과 함께 단추도 없고, "한 번에 늘리기"와 제품 옆에는 단추가 없다', () => {
    renderPanel(element('api'), { architecture: AUTOSCALE_ON })
    fireEvent.click(headAt('파드 확장'))
    const scope = within(panel().getByRole('group', { name: '파드 확장' }))
    expect(scope.getAllByRole('button', { name: / 알아보기$/ })).toHaveLength(1)

    fireEvent.click(panel().getByRole('switch', { name: '자동 확장' }))

    expect(panel().queryByRole('combobox', { name: '방식' })).not.toBeInTheDocument()
    expect(scope.queryByRole('button', { name: / 알아보기$/ })).not.toBeInTheDocument()
  })
})

describe('SPEC-022 묶음 "파드의 한살이"의 알아보기', () => {
  const lifecycle = () => within(panel().getByRole('group', { name: '파드의 한살이' }))
  const names = () => lifecycle().getAllByRole('button', { name: / 알아보기$/ }).map((button) => button.getAttribute('aria-label'))

  it('AC-18 머리의 단추는 접혀 있어도 "파드의 한살이"를 열고, 펴면 "준비까지" 칸 곁의 단추가 "준비 확인"을 연다. 누르면 포커스를 받는다', () => {
    const { onLearn } = renderPanel(element('api'))
    expect(names()).toEqual(['파드의 한살이 알아보기'])
    fireEvent.click(lifecycle().getByRole('button', { name: '파드의 한살이 알아보기' }))
    expect(onLearn).toHaveBeenLastCalledWith('podLifecycle')

    fireEvent.click(headAt('파드의 한살이'))
    expect(names()).toEqual(['파드의 한살이 알아보기', '준비 확인 알아보기'])
    const opener = lifecycle().getByRole('button', { name: '준비 확인 알아보기' })
    fireEvent.click(opener)
    expect(opener).toHaveFocus()
    expect(onLearn).toHaveBeenLastCalledWith('readinessProbe')
    // 칸의 이름에 단추의 이름이 섞이지 않는다
    expect(lifecycle().getByRole('textbox', { name: '준비까지' })).toHaveValue('10')
  })
})

describe('SPEC-024 묶음 "배포"의 알아보기', () => {
  it('AC-22 머리의 단추는 접혀 있어도, 펴도 하나이고 "롤링 배포"를 연다', () => {
    const { onLearn } = renderPanel(element('api'))
    const opener = () => within(panel().getByRole('group', { name: '배포' })).getByRole('button', { name: / 알아보기$/ })
    expect(opener()).toHaveAccessibleName('롤링 배포 알아보기')
    fireEvent.click(opener())
    expect(onLearn).toHaveBeenLastCalledWith('rollingUpdate')
    expect(opener()).toHaveFocus()

    fireEvent.click(headAt('배포'))
    expect(opener()).toHaveAccessibleName('롤링 배포 알아보기')
  })
})
