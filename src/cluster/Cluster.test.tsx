import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Cluster } from './Cluster'
import { MAX_WAITING_PODS, type ClusterData, type ClusterNode, type ClusterPod, type PodState } from './clusterData'
import { ALL_STATES, PLAIN_STATES } from './podStates'

const SUMMARY = 'EKS 클러스터. 노드 2, 뜨는 중 1. CPU 50%, 메모리 25%. API 서버 파드 Running 5, ContainerCreating 2, Pending 3'
const ALLOCATABLE = { cpu: 2000, memory: 8000 }
const USAGE = { used: { cpu: 1000, memory: 2000 }, allocatable: ALLOCATABLE }
const EMPTY = { used: { cpu: 0, memory: 0 }, allocatable: ALLOCATABLE }

function pod(state: PodState, change: Partial<ClusterPod> = {}): ClusterPod {
  return { deployment: 'api', workload: 'API 서버', state, version: 1, fresh: false, other: false, down: false, requests: { cpu: 450, memory: 1024 }, ...change }
}

function node(number: number, pods: readonly ClusterPod[], change: Partial<ClusterNode> = {}): ClusterNode {
  return { number, ready: true, usage: USAGE, pods, ...change }
}

function waitingPods(count: number): ClusterPod[] {
  return Array.from({ length: count }, () => pod('waiting'))
}

const DATA: ClusterData = {
  regionCode: 'ap-northeast-2',
  name: 'API 서버',
  running: 5,
  readyNodes: 2,
  usage: { used: { cpu: 3120, memory: 6560 }, allocatable: { cpu: 4000, memory: 16_000 } },
  cappedBy: null,
  nodes: [
    node(1, [pod('running'), pod('running'), pod('running'), pod('running')]),
    node(2, [pod('running'), pod('starting'), pod('starting')]),
    node(3, [], { ready: false, usage: EMPTY }),
  ],
  waiting: 3,
  waitingPods: waitingPods(3),
  states: PLAIN_STATES,
  rolling: false,
  deployments: ['api'],
  workloads: [],
  instanceType: 'm7g.large',
  hasOthers: false,
  summary: SUMMARY,
}

function cluster() {
  return screen.getByRole('img', { name: SUMMARY })
}

// 상자·막대·칸에는 역할이 없어(그림 하나) data 속성으로 찾는다. 범례의 견본은 상자 밖이라 들지 않는다
function cellsIn(box: Element): HTMLElement[] {
  return [...box.querySelectorAll<HTMLElement>('.pod')]
}

function boxOf(number: number): HTMLElement {
  const box = cluster().querySelector<HTMLElement>(`[data-node="${number}"]`)
  if (box === null) throw new Error(`노드 ${number} 이 없다`)
  return box
}

function pendingBox(): HTMLElement | null {
  return cluster().querySelector<HTMLElement>('[data-box="waiting"]')
}

function zones() {
  return [...cluster().querySelectorAll<HTMLElement>('[data-zone]')].map((zone) => ({
    label: zone.querySelector('.cluster-zone-label')?.textContent,
    nodes: [...zone.querySelectorAll<HTMLElement>('[data-node]')].map(({ dataset }) => dataset.node),
  }))
}

const tip = () => screen.queryByRole('tooltip')?.textContent ?? null

describe('SPEC-006 클러스터 칸', () => {
  it('AC-18 뜬 노드와 뜨는 중인 노드의 상자가 있고, 상자마다 파드 칸의 수와 상태가 받은 값과 같다', () => {
    render(<Cluster data={DATA} />)

    expect([1, 2, 3].map((number) => [boxOf(number).dataset.box, cellsIn(boxOf(number)).map(({ dataset }) => dataset.pod)])).toEqual([
      ['ready', ['running', 'running', 'running', 'running']],
      ['ready', ['running', 'starting', 'starting']],
      ['starting', []],
    ])
    expect(within(boxOf(2)).getByText('노드 2')).toBeVisible()
    expect(within(boxOf(3)).getByText('뜨는 중')).toBeVisible()
  })

  it('AC-19 자리 없는 파드는 "Pending N" 묶음에 있고, 없으면 묶음이 없다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(within(cluster()).getByText('Pending 3')).toBeVisible()
    expect(pendingBox()?.querySelectorAll('[data-pod="waiting"]')).toHaveLength(3)

    rerender(<Cluster data={{ ...DATA, waiting: 0, waitingPods: [] }} />)
    expect(pendingBox()).toBeNull()
  })

  it('AC-19 그리지 않은 자리 없는 파드는 "+N", 글자는 정확한 수다', () => {
    const { rerender } = render(<Cluster data={{ ...DATA, waiting: MAX_WAITING_PODS, waitingPods: waitingPods(MAX_WAITING_PODS) }} />)
    expect(pendingBox()).toHaveTextContent(/^Pending 8$/)

    rerender(<Cluster data={{ ...DATA, waiting: 999_968, waitingPods: waitingPods(MAX_WAITING_PODS) }} />)
    expect(within(cluster()).getByText('Pending 999,968')).toBeVisible()
    expect(within(cluster()).getByText('+999,960')).toBeVisible()
  })

  it('AC-20 머리에 요소 이름과 "파드 N · 노드 N" 이 있다', () => {
    render(<Cluster data={{ ...DATA, running: 1200 }} />)
    expect(within(cluster()).getByText('API 서버')).toBeVisible()
    expect(within(cluster()).getByText('파드 1,200 · 노드 2')).toBeVisible()
  })

  it('AC-21 범례에 Running·ContainerCreating·Pending 이 저마다 다른 모양의 견본과 함께 있다', () => {
    render(<Cluster data={{ ...DATA, nodes: [], waiting: 0, waitingPods: [] }} />)
    const keys = ['Running', 'ContainerCreating', 'Pending'].map((label) => within(cluster()).getByText(label).querySelector<HTMLElement>('[data-pod]')?.dataset.pod)

    expect(keys).toEqual(['running', 'starting', 'waiting'])
  })

  it('AC-21 문제 색 표시는 받은 파드에만 붙고, 범례의 견본에는 없다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(cluster().querySelector('[data-down]')).toBeNull()

    rerender(<Cluster data={{ ...DATA, nodes: [node(1, [pod('running', { down: true }), pod('running', { other: true })])] }} />)
    expect(cellsIn(cluster()).map((cell) => cell.hasAttribute('data-down'))).toEqual([true, ...Array.from({ length: 7 }, () => false)])
  })

  it('AC-26 칸은 받은 요약 문장이 이름인 그림 하나이고, 바뀌어도 읽지 않는다(알림 영역이 아니다)', () => {
    const { container } = render(<Cluster data={DATA} />)

    expect(screen.getAllByRole('img')).toEqual([cluster()])
    expect(container.querySelector('[aria-live], [role="status"]')).toBeNull()
  })
})

describe('SPEC-010 클러스터 칸 — 여러 Deployment', () => {
  const OTHER = { workload: '워커', other: true, requests: { cpu: 250, memory: 3072 } }
  const SHARED: ClusterData = {
    ...DATA,
    nodes: [node(1, [pod('running'), pod('running', OTHER), pod('starting', OTHER)])],
    waiting: 2,
    waitingPods: [pod('waiting'), pod('waiting', OTHER)],
    hasOthers: true,
  }
  // 칸에는 역할도 글자도 없어(그림 하나) 자리로 찾는다
  const cells = () => [...cluster().querySelectorAll<HTMLElement>('[data-box] [data-pod]')]

  it('AC-25 AC-26 SPEC-012 AC-18 크기가 다른 Deployment 의 파드가 한 노드에 섞이고, 다른 Deployment 의 파드에만 옅은 표시가 붙고, 상태의 표시(채움·빗금·점선)는 그대로다', () => {
    render(<Cluster data={SHARED} />)
    expect(cells().map(({ dataset }) => [dataset.pod, dataset.other])).toEqual([
      ['running', undefined], ['running', 'true'], ['starting', 'true'], ['waiting', undefined], ['waiting', 'true'],
    ])
  })

  it('다른 Deployment 가 있을 때만 범례에 "다른 워크로드"가 옅은 견본과 함께 있다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(within(cluster()).queryByText('다른 워크로드')).not.toBeInTheDocument()
    rerender(<Cluster data={SHARED} />)
    expect(within(cluster()).getByText('다른 워크로드').querySelector('[data-other]')).not.toBeNull()
  })

  it('AC-28 SPEC-012 AC-21 칸에 올리면 이름과 상태, 요청량이 뜨고, 칸을 벗어나면 사라진다', () => {
    render(<Cluster data={SHARED} />)
    expect(tip()).toBeNull()
    const texts = cells().map((cell) => {
      fireEvent.pointerMove(cell)
      return tip()
    })
    expect(texts).toEqual([
      'API 서버 · Running · 450m · 1,024Mi',
      '워커 · Running · 250m · 3,072Mi',
      '워커 · ContainerCreating · 250m · 3,072Mi',
      'API 서버 · Pending · 450m · 1,024Mi',
      '워커 · Pending · 250m · 3,072Mi',
    ])

    fireEvent.pointerMove(within(cluster()).getByText('노드 1'))
    expect(tip()).toBeNull()
  })

  it('AC-28 포인터가 그대로여도 그 자리의 파드가 바뀌면 글자가 바뀌고, 자리가 없어지면 사라진다', () => {
    const { rerender } = render(<Cluster data={SHARED} />)
    fireEvent.pointerMove(cells()[2])
    rerender(<Cluster data={{ ...SHARED, nodes: [node(1, [pod('running'), pod('running'), pod('running', OTHER)])] }} />)
    expect(tip()).toMatch(/^워커 · Running · /)
    rerender(<Cluster data={{ ...SHARED, nodes: [] }} />)
    expect(tip()).toBeNull()
  })

  it('AC-28 터치로 누르면 뜨고 손가락을 떼도 남으며, 다른 곳을 누르면 사라진다', () => {
    render(<Cluster data={SHARED} />)
    fireEvent.pointerDown(cells()[1], { pointerType: 'touch' })
    fireEvent.pointerLeave(cells()[1], { pointerType: 'touch' })
    expect(tip()).toMatch(/^워커 · Running · /)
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

describe('SPEC-012 클러스터 칸 — 노드의 막대', () => {
  const barsOf = (number: number) =>
    [...boxOf(number).querySelectorAll<HTMLElement>('[data-resource]')].map((row) => ({
      resource: row.dataset.resource,
      text: row.textContent,
      length: row.querySelector<HTMLElement>('.node-usage-fill')?.style.width,
    }))
  const API = pod('running')

  it('AC-17 막대의 길이와 숫자가 그 노드에 놓인 파드의 요청량 합 ÷ 줄 수 있는 양이다. CPU 와 메모리가 따로이고, 뜨는 중인 노드는 비어 있다', () => {
    const full = node(2, [API], { usage: { used: { cpu: 1560, memory: 8000 }, allocatable: ALLOCATABLE } })
    render(<Cluster data={{ ...DATA, nodes: [node(1, [API]), full, node(3, [], { ready: false, usage: EMPTY })] }} />)
    const bars = (cpu: string, memory: string) => [{ resource: 'cpu', text: cpu, length: cpu }, { resource: 'memory', text: memory, length: memory }]
    expect(barsOf(1)).toEqual(bars('50%', '25%'))
    expect(barsOf(2)).toEqual(bars('78%', '100%'))
    expect(barsOf(3)).toEqual(bars('0%', '0%'))
  })

  it('AC-20 머리의 "파드 N · 노드 N" 뒤에 클러스터 전체의 채움이 붙고, 뜬 노드가 없으면 0% 다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(within(cluster()).getByText('파드 5 · 노드 2').nextElementSibling).toHaveTextContent('CPU 78% · 메모리 41%')
    const none = { cpu: 0, memory: 0 }
    rerender(<Cluster data={{ ...DATA, nodes: [], usage: { used: none, allocatable: none } }} />)
    expect(within(cluster()).getByText('CPU 0% · 메모리 0%')).toBeVisible()
  })

  it('AC-21 막대에 올리면 쓴 양과 줄 수 있는 양이 뜨고, 그 노드의 값이 바뀌면 따라 바뀌며, 벗어나거나 노드가 사라지면 사라진다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    fireEvent.pointerMove(within(boxOf(2)).getByText('25%'))
    expect(tip()).toBe('메모리 2,000Mi / 8,000Mi')
    fireEvent.pointerMove(within(boxOf(2)).getByText('노드 2'))
    expect(tip()).toBeNull()
    fireEvent.pointerMove(within(boxOf(2)).getByText('50%'))
    expect(tip()).toBe('CPU 1,000m / 2,000m')
    rerender(<Cluster data={{ ...DATA, nodes: [node(2, [API], { usage: { used: { cpu: 450, memory: 1024 }, allocatable: ALLOCATABLE } })] }} />)
    expect(tip()).toBe('CPU 450m / 2,000m')
    rerender(<Cluster data={{ ...DATA, nodes: [node(1, [API])] }} />)
    expect(tip()).toBeNull()
  })

  it('한 상자의 칸은 32개까지이고 넘으면 "+N" 이다', () => {
    const pods = (count: number) => Array.from({ length: count }, () => API)
    render(<Cluster data={{ ...DATA, nodes: [node(1, pods(32)), node(2, pods(58))] }} />)
    expect(cellsIn(boxOf(1))).toHaveLength(32)
    expect(within(boxOf(1)).queryByText(/^\+/)).toBeNull()
    expect(cellsIn(boxOf(2))).toHaveLength(32)
    expect(within(boxOf(2)).getByText('+26')).toBeVisible()
  })

  it('어느 막대가 CPU 이고 메모리인지 범례가 한 번 말한다', () => {
    render(<Cluster data={DATA} />)
    expect(within(cluster()).getByText('위 막대 CPU')).toBeVisible()
    expect(within(cluster()).getByText('아래 막대 메모리')).toBeVisible()
  })
})

describe('SPEC-012 클러스터 칸 — 가용 영역 묶음과 노드 밖의 한 줄', () => {
  const nodesOf = (...numbers: number[]) => numbers.map((number) => node(number, [pod('running')]))

  it('AC-19 노드 상자가 이름표가 있는 영역 셋의 묶음으로, 번호 차례로 돌아가며 놓인다', () => {
    render(<Cluster data={{ ...DATA, nodes: nodesOf(1, 2, 3, 4, 5) }} />)
    expect(zones()).toEqual([
      { label: 'ap-northeast-2a', nodes: ['1', '4'] },
      { label: 'ap-northeast-2b', nodes: ['2', '5'] },
      { label: 'ap-northeast-2c', nodes: ['3'] },
    ])
  })

  it('AC-19 노드가 사라져 한쪽이 비어도 자리를 다시 맞추지 않고, 빈 영역의 묶음도 남는다', () => {
    render(<Cluster data={{ ...DATA, nodes: nodesOf(4, 7) }} />)
    expect(zones().map(({ nodes }) => nodes)).toEqual([['4', '7'], [], []])
  })

  it.each([['pods', '파드 최대'], ['nodes', '노드 최대'], ['oversized', '노드보다 큰 파드']] as const)('AC-22 걸린 까닭 %s 는 "%s" 로, 스크롤하는 노드 상자들 밖의 줄에 Pending 과 같이 있다', (cappedBy, text) => {
    const { rerender } = render(<Cluster data={{ ...DATA, cappedBy }} />)
    const scroller = cluster().querySelector('.cluster-nodes')
    expect(scroller).toContainElement(boxOf(1))
    for (const label of [text, 'Pending 3']) {
      expect(scroller).not.toContainElement(within(cluster()).getByText(label))
      expect(cluster().querySelector('.cluster-stuck')).toContainElement(within(cluster()).getByText(label))
    }

    rerender(<Cluster data={{ ...DATA, waiting: 0, waitingPods: [] }} />)
    expect(within(cluster()).queryByText(text)).toBeNull()
    expect(cluster().querySelector('.cluster-stuck')).toBeNull()
  })
})

describe('SPEC-022 클러스터 칸 — 파드의 한살이', () => {
  const PLACED: readonly PodState[] = ['running', 'notReady', 'starting', 'terminating']
  const LIFECYCLE: ClusterData = { ...DATA, nodes: [node(1, PLACED.map((state) => pod(state)))], states: ALL_STATES }
  const legendOf = (words: readonly string[]) => words.map((word) => within(cluster()).getByText(word).querySelector<HTMLElement>('[data-pod]')?.dataset.pod)
  const legendWords = () => [...cluster().querySelectorAll('.cluster-word')].map(({ textContent }) => textContent)

  it('AC-11 다섯 상태의 칸이 저마다의 모양으로 있고, 올리면 그 상태의 말이 뜬다', () => {
    render(<Cluster data={LIFECYCLE} />)
    const cells = [...cellsIn(boxOf(1)), ...cellsIn(cluster()).filter((cell) => cell.closest('[data-box="waiting"]')).slice(0, 1)]
    expect(cells.map(({ dataset }) => dataset.pod)).toEqual([...PLACED, 'waiting'])
    const words = cells.map((cell) => {
      fireEvent.pointerMove(cell)
      return tip()?.split(' · ')[1]
    })
    expect(words).toEqual(['Running 1/1', 'Running 0/1', 'ContainerCreating', 'Terminating', 'Pending'])
  })

  it('AC-12 범례에 다섯 말이 파드가 거치는 차례로 견본과 함께 있다', () => {
    render(<Cluster data={LIFECYCLE} />)
    expect(legendWords()).toEqual(['Pending', 'ContainerCreating', 'Running 0/1', 'Running 1/1', 'Terminating'])
    expect(legendOf(['Pending', 'ContainerCreating', 'Running 0/1', 'Running 1/1', 'Terminating'])).toEqual(['waiting', 'starting', 'notReady', 'running', 'terminating'])
  })

  it('AC-12 준비까지와 끝나는 시간이 모두 0초인 문서의 범례는 말과 차례가 앞 버전과 같다', () => {
    render(<Cluster data={DATA} />)
    expect(legendWords()).toEqual(['Running', 'ContainerCreating', 'Pending'])
  })

  it.each([
    ['Running 0/1', '컨테이너는 떴지만 준비 확인(readinessProbe)을 지나기 전이다. Service 가 아직 요청을 보내지 않는다'],
    ['Running 1/1', '준비 확인을 지났다(Ready). Service 가 요청을 보낸다'],
    ['Terminating', '지워지는 중이다. 요청은 받지 않고, 끝날 때까지 노드의 자리를 차지한다'],
  ])('AC-12 범례의 %s 에 올리면 한 줄이 뜬다', (word, hint) => {
    render(<Cluster data={LIFECYCLE} />)
    fireEvent.pointerEnter(within(cluster()).getByText(word), { clientX: 10, clientY: 10 })
    expect(screen.getByRole('tooltip')).toHaveTextContent(hint)
  })
})

describe('SPEC-024 롤링 배포 — 클러스터 칸', () => {
  const FRESH = { version: 2, fresh: true }
  const data: ClusterData = { ...DATA, nodes: [node(1, [pod('running'), pod('running', FRESH), pod('starting', FRESH)])], waitingPods: [pod('waiting', FRESH)], waiting: 1, rolling: true }
  const marks = () => [...cluster().querySelectorAll<HTMLElement>('[data-box] .pod')].map(({ dataset }) => dataset.new !== undefined)

  it('AC-14 새 버전의 칸에는 어느 상태든 표시가 있고 범례에 "새 버전"이 있다', () => {
    render(<Cluster data={data} />)
    expect(marks()).toEqual([false, true, true, true])
    expect(within(cluster()).getByText('새 버전')).toBeInTheDocument()
  })

  it('AC-14 배포가 끝나면 표시도 범례의 말도 없다', () => {
    const { rerender } = render(<Cluster data={data} />)
    rerender(<Cluster data={{ ...data, nodes: [node(1, [pod('running', { version: 2 })])], waitingPods: [], waiting: 0, rolling: false }} />)
    expect(marks()).toEqual([false])
    expect(within(cluster()).queryByText('새 버전')).toBeNull()
  })

  it('AC-14 범례의 말에 올리면 설명 한 줄이 뜬다', () => {
    render(<Cluster data={data} />)
    fireEvent.pointerEnter(within(cluster()).getByText('새 버전'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('이번 배포가 띄운 파드(새 ReplicaSet)')
  })
})
