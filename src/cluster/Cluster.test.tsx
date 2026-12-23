import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Cluster } from './Cluster'
import type { ClusterData, ClusterPod, PodState } from './clusterData'

const SUMMARY = 'EKS 클러스터. 노드 2, 뜨는 중 1. API 서버 파드 Running 5, ContainerCreating 2, Pending 3'

function pod(state: PodState, change: Partial<ClusterPod> = {}): ClusterPod {
  return { workload: 'API 서버', state, other: false, down: false, ...change }
}

function waitingPods(count: number): ClusterPod[] {
  return Array.from({ length: count }, () => pod('waiting'))
}

const DATA: ClusterData = {
  name: 'API 서버',
  running: 5,
  readyNodes: 2,
  cappedBy: null,
  nodes: [
    { number: 1, ready: true, slots: [pod('running'), pod('running'), pod('running'), pod('running')] },
    { number: 2, ready: true, slots: [pod('running'), pod('starting'), pod('starting'), null] },
    { number: 3, ready: false, slots: [null, null, null, null] },
  ],
  waiting: 3,
  waitingPods: waitingPods(3),
  hasOthers: false,
  summary: SUMMARY,
}

function cluster() {
  return screen.getByRole('img', { name: SUMMARY })
}

// 상자와 칸에는 역할이 없어(그림 하나) 어느 상자(data-box)·칸(data-pod)인지로 찾는다. 범례의 견본은 상자 밖이라 들지 않는다
function boxes() {
  return [...cluster().querySelectorAll<HTMLElement>('[data-box]')].map((box) => ({
    box: box.dataset.box,
    label: box.textContent?.replace(/\s/g, ' '), // 머리에는 줄이 바뀌지 않는 빈칸이 있다
    pods: [...box.querySelectorAll<HTMLElement>('[data-pod]')].map((pod) => pod.dataset.pod),
  }))
}

describe('SPEC-006 클러스터 칸', () => {
  it('AC-18 노드 상자가 번호 차례로 뜬 것·뜨는 중으로 있고, 상자마다 파드 칸의 수와 상태가 받은 값과 같다', () => {
    render(<Cluster data={{ ...DATA, waiting: 0, waitingPods: [] }} />)

    expect(boxes()).toEqual([
      { box: 'ready', label: '노드 1 · a', pods: ['running', 'running', 'running', 'running'] },
      { box: 'ready', label: '노드 2 · b', pods: ['running', 'starting', 'starting', 'empty'] },
      { box: 'starting', label: '뜨는 중 · c', pods: ['empty', 'empty', 'empty', 'empty'] },
    ])
  })

  it('AC-19 자리 없는 파드는 맨 뒤의 "Pending N" 묶음에 그 수만큼 있고, 없으면 묶음이 없다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(boxes().at(-1)).toEqual({ box: 'waiting', label: 'Pending 3', pods: ['waiting', 'waiting', 'waiting'] })

    rerender(<Cluster data={{ ...DATA, waiting: 0, waitingPods: [] }} />)
    expect(boxes().map(({ box }) => box)).toEqual(['ready', 'ready', 'starting'])
  })

  it('AC-19 그리지 않은 자리 없는 파드는 "+N", 글자는 정확한 수다', () => {
    const { rerender } = render(<Cluster data={{ ...DATA, waiting: 32, waitingPods: waitingPods(32) }} />)
    expect(boxes().at(-1)?.label).toBe('Pending 32')
    expect(boxes().at(-1)?.pods).toHaveLength(32)

    rerender(<Cluster data={{ ...DATA, waiting: 999_968, waitingPods: waitingPods(32) }} />)
    expect(within(cluster()).getByText('Pending 999,968')).toBeVisible()
    expect(within(cluster()).getByText('+999,936')).toBeVisible()
    expect(boxes().at(-1)?.pods).toHaveLength(32)
  })

  it('AC-20 머리에 요소 이름과 "파드 N · 노드 N" 이 있고, 걸려 있을 때만 "파드 최대"나 "노드 최대"가 붙는다', () => {
    const { rerender } = render(<Cluster data={{ ...DATA, running: 1200 }} />)
    expect(within(cluster()).getByText('API 서버')).toBeVisible()
    expect(within(cluster()).getByText('파드 1,200 · 노드 2')).toBeVisible()
    expect(within(cluster()).queryByText(/최대/)).not.toBeInTheDocument()

    rerender(<Cluster data={{ ...DATA, cappedBy: 'pods' }} />)
    expect(within(cluster()).getByText('파드 최대')).toBeVisible()
    rerender(<Cluster data={{ ...DATA, cappedBy: 'nodes' }} />)
    expect(within(cluster()).getByText('노드 최대')).toBeVisible()
  })

  it('AC-21 범례에 Running·ContainerCreating·Pending 이 저마다 다른 모양의 견본과 함께 있다', () => {
    render(<Cluster data={{ ...DATA, nodes: [], waiting: 0, waitingPods: [] }} />)
    const keys = ['Running', 'ContainerCreating', 'Pending'].map((label) => within(cluster()).getByText(label).querySelector<HTMLElement>('[data-pod]')?.dataset.pod)

    expect(keys).toEqual(['running', 'starting', 'waiting'])
  })

  it('AC-21 문제 색 표시는 받은 파드에만 붙고, 범례의 견본에는 없다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(cluster().querySelector('[data-down]')).toBeNull()

    rerender(<Cluster data={{ ...DATA, nodes: [{ number: 1, ready: true, slots: [pod('running', { down: true }), pod('running', { other: true }), null] }] }} />)
    expect([...cluster().querySelectorAll('.pod')].map((cell) => cell.hasAttribute('data-down'))).toEqual([true, ...Array.from({ length: 8 }, () => false)])
  })

  it('AC-26 칸은 받은 요약 문장이 이름인 그림 하나이고, 바뀌어도 읽지 않는다(알림 영역이 아니다)', () => {
    const { container } = render(<Cluster data={DATA} />)

    expect(screen.getAllByRole('img')).toEqual([cluster()])
    expect(container.querySelector('[aria-live], [role="status"]')).toBeNull()
  })
})

describe('SPEC-010 클러스터 칸 — 여러 Deployment', () => {
  const OTHER = { workload: '워커', other: true }
  const SHARED: ClusterData = {
    ...DATA,
    nodes: [{ number: 1, ready: true, slots: [pod('running'), pod('running', OTHER), pod('starting', OTHER), null] }],
    waiting: 2,
    waitingPods: [pod('waiting'), pod('waiting', OTHER)],
    hasOthers: true,
  }
  // 칸에는 역할도 글자도 없어(그림 하나) 자리로 찾는다
  const cells = () => [...cluster().querySelectorAll<HTMLElement>('[data-box] [data-pod]')]
  const tip = () => screen.queryByRole('tooltip')

  it('AC-25 AC-26 다른 Deployment 의 파드에만 옅은 표시가 붙고, 상태의 표시(채움·빗금·점선)는 그대로다', () => {
    render(<Cluster data={SHARED} />)
    expect(cells().map(({ dataset }) => [dataset.pod, dataset.other])).toEqual([
      ['running', undefined], ['running', 'true'], ['starting', 'true'], ['empty', undefined], ['waiting', undefined], ['waiting', 'true'],
    ])
  })

  it('다른 Deployment 가 있을 때만 범례에 "다른 워크로드"가 옅은 견본과 함께 있다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(within(cluster()).queryByText('다른 워크로드')).not.toBeInTheDocument()
    rerender(<Cluster data={SHARED} />)
    expect(within(cluster()).getByText('다른 워크로드').querySelector('[data-other]')).not.toBeNull()
  })

  it('AC-28 칸에 올리면 이름과 상태, 빈자리는 "빈자리"가 뜨고, 칸을 벗어나면 사라진다', () => {
    render(<Cluster data={SHARED} />)
    expect(tip()).toBeNull()
    const texts = cells().map((cell) => {
      fireEvent.pointerMove(cell)
      return tip()?.textContent
    })
    expect(texts).toEqual(['API 서버 · Running', '워커 · Running', '워커 · ContainerCreating', '빈자리', 'API 서버 · Pending', '워커 · Pending'])

    fireEvent.pointerMove(within(cluster()).getByText('노드 1 · a'))
    expect(tip()).toBeNull()
  })

  it('AC-28 포인터가 그대로여도 그 자리의 파드가 바뀌면 글자가 바뀌고, 자리가 없어지면 사라진다', () => {
    const { rerender } = render(<Cluster data={SHARED} />)
    fireEvent.pointerMove(cells()[2])
    rerender(<Cluster data={{ ...SHARED, nodes: [{ number: 1, ready: true, slots: [pod('running'), null, pod('running', OTHER), null] }] }} />)
    expect(tip()).toHaveTextContent('워커 · Running')
    rerender(<Cluster data={{ ...SHARED, nodes: [] }} />)
    expect(tip()).toBeNull()
  })

  it('AC-28 터치로 누르면 뜨고 손가락을 떼도 남으며, 다른 곳을 누르면 사라진다', () => {
    render(<Cluster data={SHARED} />)
    fireEvent.pointerDown(cells()[1], { pointerType: 'touch' })
    fireEvent.pointerLeave(cells()[1], { pointerType: 'touch' })
    expect(tip()).toHaveTextContent('워커 · Running')
    fireEvent.pointerDown(document.body, { pointerType: 'touch' })
    expect(tip()).toBeNull()
  })
})

describe('SPEC-010 클러스터 칸 — 범례의 설명', () => {
  it.each([
    ['Running', '처리 한도에 드는 파드'],
    ['ContainerCreating', '노드에 놓였고 파드가 뜨는 시간이 지나는 중'],
    ['Pending', '만들어졌지만 놓일 노드가 없는 파드'],
  ])('AC-33 범례의 %s 에 올리면 "%s" 가 뜨고 벗어나면 사라진다', (word, hint) => {
    render(<Cluster data={DATA} />)
    const label = within(cluster()).getByText(word)

    fireEvent.pointerEnter(label, { clientX: 10, clientY: 10 })
    expect(screen.getByRole('tooltip')).toHaveTextContent(hint)
    fireEvent.pointerLeave(label)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('AC-33 터치로 누르면 뜨고, 다른 곳을 누르면 사라진다. "다른 워크로드"에는 뜨지 않는다', () => {
    render(<Cluster data={{ ...DATA, hasOthers: true }} />)
    fireEvent.pointerDown(within(cluster()).getByText('Pending'), { pointerType: 'touch' })
    expect(screen.getByRole('tooltip')).toHaveTextContent('만들어졌지만 놓일 노드가 없는 파드')

    fireEvent.pointerDown(within(cluster()).getByText('다른 워크로드'), { pointerType: 'touch' })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})
