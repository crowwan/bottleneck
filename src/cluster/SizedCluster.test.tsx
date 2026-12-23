import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Cluster } from './Cluster'
import type { ClusterData, ResourceAmounts, SizedClusterData, SizedNode, SizedPod } from './clusterData'

const SUMMARY = 'EKS 클러스터. 노드 2'
const ALLOCATABLE: ResourceAmounts = { cpu: 2000, memory: 8000 }

const API: SizedPod = { workload: 'api', state: 'running', other: false, down: false, requests: { cpu: 450, memory: 1024 } }
const WORKER: SizedPod = { workload: 'worker', state: 'running', other: true, down: false, requests: { cpu: 250, memory: 3072 } }

function node(number: number, change: Partial<SizedNode> = {}): SizedNode {
  return { number, ready: true, usage: { used: { cpu: 1000, memory: 2000 }, allocatable: ALLOCATABLE }, pods: [API], ...change }
}

const DATA: SizedClusterData = {
  name: 'api',
  running: 2,
  readyNodes: 2,
  cappedBy: null,
  usage: { used: { cpu: 3120, memory: 6560 }, allocatable: { cpu: 4000, memory: 16_000 } },
  nodes: [node(1), node(2)],
  waiting: 0,
  waitingPods: [],
  hasOthers: false,
  summary: SUMMARY,
}

function cluster() {
  return screen.getByRole('img', { name: SUMMARY })
}

// 상자·막대·칸에는 역할이 없어(그림 하나) data 속성으로 찾는다
function boxOf(number: number): HTMLElement {
  const box = cluster().querySelector<HTMLElement>(`[data-node="${number}"]`)
  if (box === null) throw new Error(`노드 ${number} 이 없다`)
  return box
}

function barsOf(number: number) {
  return [...boxOf(number).querySelectorAll<HTMLElement>('[data-resource]')].map((row) => ({
    text: row.textContent,
    length: row.querySelector<HTMLElement>('.node-usage-fill')?.style.width,
  }))
}

const cellsOf = (number: number) => [...boxOf(number).querySelectorAll<HTMLElement>('.pod')]
const tip = () => screen.queryByRole('tooltip')?.textContent ?? null

describe('SPEC-012 클러스터 칸 — 노드의 막대', () => {
  it('막대의 길이와 숫자가 그 노드에 놓인 파드의 요청량 합 ÷ 줄 수 있는 양이다. CPU 와 메모리가 따로다', () => {
    render(<Cluster data={{ ...DATA, nodes: [node(1), node(2, { usage: { used: { cpu: 1560, memory: 8000 }, allocatable: ALLOCATABLE } })] }} />)
    expect(barsOf(1)).toEqual([{ text: '50%', length: '50%' }, { text: '25%', length: '25%' }])
    expect(barsOf(2)).toEqual([{ text: '78%', length: '78%' }, { text: '100%', length: '100%' }])
  })

  it('뜨는 중인 노드는 "뜨는 중"이고 막대가 비어 있고 파드 칸이 없다', () => {
    render(<Cluster data={{ ...DATA, nodes: [node(3, { ready: false, pods: [], usage: { used: { cpu: 0, memory: 0 }, allocatable: ALLOCATABLE } })] }} />)
    expect(boxOf(3)).toHaveAttribute('data-box', 'starting')
    expect(within(boxOf(3)).getByText('뜨는 중')).toBeVisible()
    expect(barsOf(3)).toEqual([{ text: '0%', length: '0%' }, { text: '0%', length: '0%' }])
    expect(cellsOf(3)).toEqual([])
  })

  it('머리에 클러스터 전체의 채움이 "파드 N · 노드 N" 뒤에 붙고, 뜬 노드가 없으면 0% 다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(within(cluster()).getByText('파드 2 · 노드 2').nextElementSibling).toHaveTextContent('CPU 78% · 메모리 41%')
    const none = { cpu: 0, memory: 0 }
    rerender(<Cluster data={{ ...DATA, nodes: [], usage: { used: none, allocatable: none } }} />)
    expect(within(cluster()).getByText('CPU 0% · 메모리 0%')).toBeVisible()
  })

  it.each([['pods', '파드 최대'], ['nodes', '노드 최대'], ['oversized', '노드보다 큰 파드']] as const)('걸린 까닭 %s 는 "%s" 로 붙는다', (cappedBy, text) => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(within(cluster()).queryByText(text)).toBeNull()
    rerender(<Cluster data={{ ...DATA, cappedBy }} />)
    expect(within(cluster()).getByText(text)).toBeVisible()
  })
})

describe('SPEC-012 클러스터 칸 — 파드 칸', () => {
  it('놓인 파드만 그리고 빈자리 칸이 없다. 크기가 다른 Deployment 의 파드가 한 노드에 섞인다', () => {
    render(<Cluster data={{ ...DATA, nodes: [node(1, { pods: [API, WORKER, { ...API, state: 'starting' }] })] }} />)
    expect(cellsOf(1).map(({ dataset }) => [dataset.pod, dataset.other])).toEqual([['running', undefined], ['running', 'true'], ['starting', undefined]])
  })

  it('한 상자의 칸은 32개까지이고 넘으면 "+N" 이다', () => {
    const pods = (count: number) => Array.from({ length: count }, () => API)
    render(<Cluster data={{ ...DATA, nodes: [node(1, { pods: pods(32) }), node(2, { pods: pods(58) })] }} />)
    expect(cellsOf(1)).toHaveLength(32)
    expect(within(boxOf(1)).queryByText(/^\+/)).toBeNull()
    expect(cellsOf(2)).toHaveLength(32)
    expect(within(boxOf(2)).getByText('+26')).toBeVisible()
  })

  it('칸에 올리면 요청량이, 막대에 올리면 쓴 양과 줄 수 있는 양이 뜨고, 벗어나면 사라진다', () => {
    render(<Cluster data={{ ...DATA, waiting: 1, waitingPods: [{ ...API, state: 'waiting' }], nodes: [node(1), node(2, { pods: [API, WORKER] })] }} />)
    fireEvent.pointerMove(cellsOf(2)[1])
    expect(tip()).toBe('worker · Running · 250m · 3,072Mi')
    fireEvent.pointerMove(within(boxOf(1)).getByText('50%'))
    expect(tip()).toBe('CPU 1,000m / 2,000m')
    fireEvent.pointerMove(within(boxOf(1)).getByText('25%'))
    expect(tip()).toBe('메모리 2,000Mi / 8,000Mi')
    const pending = cluster().querySelector('[data-box="waiting"] .pod')
    if (pending === null) throw new Error('Pending 칸이 없다')
    fireEvent.pointerMove(pending)
    expect(tip()).toBe('api · Pending · 450m · 1,024Mi')
    fireEvent.pointerMove(within(boxOf(1)).getByText('노드 1'))
    expect(tip()).toBeNull()
  })

  it('막대에 올린 채 그 노드의 값이 바뀌면 글자가 바뀌고, 노드가 사라지면 사라진다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    fireEvent.pointerMove(within(boxOf(2)).getByText('50%'))
    rerender(<Cluster data={{ ...DATA, nodes: [node(2, { usage: { used: { cpu: 450, memory: 1024 }, allocatable: ALLOCATABLE } })] }} />)
    expect(tip()).toBe('CPU 450m / 2,000m')
    rerender(<Cluster data={{ ...DATA, nodes: [node(1)] }} />)
    expect(tip()).toBeNull()
  })
})

describe('SPEC-012 클러스터 칸 — 노드 밖의 한 줄과 막대의 이름', () => {
  const scroller = () => cluster().querySelector('.cluster-nodes')

  it('Pending 과 걸린 까닭은 스크롤하는 노드 상자들 밖의 한 줄에 있고, 둘 다 없으면 줄이 없다', () => {
    const { rerender } = render(<Cluster data={{ ...DATA, waiting: 1, waitingPods: [{ ...API, state: 'waiting' }], cappedBy: 'nodes' }} />)
    const pending = within(cluster()).getByText('Pending 1')
    const cap = within(cluster()).getByText('노드 최대')
    expect(scroller()).toContainElement(boxOf(1))
    expect(scroller()).not.toContainElement(pending)
    expect(scroller()).not.toContainElement(cap)
    expect(cluster().querySelector('.cluster-stuck')).toContainElement(pending)
    expect(cluster().querySelector('.cluster-stuck')).toContainElement(cap)

    rerender(<Cluster data={DATA} />)
    expect(cluster().querySelector('.cluster-stuck')).toBeNull()
  })

  it('Pending 의 칸은 여덟까지이고 나머지는 "+N", 글자는 정확한 수다', () => {
    const waitingPods = Array.from({ length: 32 }, (): SizedPod => ({ ...API, state: 'waiting' }))
    render(<Cluster data={{ ...DATA, waiting: 1200, waitingPods }} />)
    expect(within(cluster()).getByText('Pending 1,200')).toBeVisible()
    expect(cluster().querySelectorAll('[data-box="waiting"] .pod')).toHaveLength(8)
    expect(within(cluster()).getByText('+1,192')).toBeVisible()
  })

  it('어느 막대가 CPU 이고 메모리인지 글자로 한 번 말한다', () => {
    render(<Cluster data={DATA} />)
    expect(within(cluster()).getByText('위 막대 CPU')).toBeVisible()
    expect(within(cluster()).getByText('아래 막대 메모리')).toBeVisible()
    expect([...boxOf(1).querySelectorAll<HTMLElement>('[data-resource]')].map(({ dataset }) => dataset.resource)).toEqual(['cpu', 'memory'])
  })
})

describe('SPEC-012 클러스터 칸 — 가용 영역 묶음', () => {
  const zones = () =>
    [...cluster().querySelectorAll<HTMLElement>('[data-zone]')].map((zone) => ({
      label: zone.querySelector('.cluster-zone-label')?.textContent,
      nodes: [...zone.querySelectorAll<HTMLElement>('[data-node]')].map(({ dataset }) => dataset.node),
    }))

  it('노드 상자가 이름표가 있는 영역 셋의 묶음으로, 번호 차례로 돌아가며 놓인다. 머리에는 영역 글자가 없다', () => {
    render(<Cluster data={{ ...DATA, nodes: [1, 2, 3, 4, 5].map((number) => node(number)) }} />)
    expect(zones()).toEqual([
      { label: 'ap-northeast-2a', nodes: ['1', '4'] },
      { label: 'ap-northeast-2b', nodes: ['2', '5'] },
      { label: 'ap-northeast-2c', nodes: ['3'] },
    ])
    expect(within(boxOf(4)).getByText('노드 4')).toBeVisible()
  })

  it('노드가 사라져 한쪽이 비어도 자리를 다시 맞추지 않고, 빈 영역의 묶음도 남는다', () => {
    render(<Cluster data={{ ...DATA, nodes: [node(4), node(7)] }} />)
    expect(zones().map(({ nodes }) => nodes)).toEqual([['4', '7'], [], []])
  })

  it('크기를 모르는 값(ClusterData)을 받으면 묶음과 막대 없이 앞의 모양 그대로다', () => {
    const plain: ClusterData = {
      name: 'api', running: 1, readyNodes: 1, cappedBy: 'nodes', waiting: 0, waitingPods: [], hasOthers: false, summary: SUMMARY,
      nodes: [{ number: 1, ready: true, slots: [API, null] }],
    }
    render(<Cluster data={plain} />)
    expect(cluster().querySelector('[data-zone], [data-resource]')).toBeNull()
    expect(cluster()).not.toHaveAttribute('data-sized')
    expect(cellsOf(1).map(({ dataset }) => dataset.pod)).toEqual(['running', 'empty'])
  })
})
