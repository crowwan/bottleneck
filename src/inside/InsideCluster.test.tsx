import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ClusterData, ClusterNode, ClusterPod, PodState } from '../cluster/clusterData'
import { PLAIN_STATES } from '../cluster/podStates'
import { FIRST_REGION_ID, type Architecture } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { isDeployment } from '../sim/products'
import { readResult, type SimResult } from '../sim/step'
import { clusterOf, ONE_SECOND, run } from '../sim/testing'
import { InsideCluster } from './InsideCluster'
import { createInsideReader, type InsideData, type WaitingFor } from './insideView'

const REQUESTS = { cpu: 100, memory: 256 }

function pods(count: number, deployment = 'api', state: PodState = 'running', change: Partial<ClusterPod> = {}): ClusterPod[] {
  return Array.from({ length: count }, () => ({ deployment, workload: deployment, state, version: 1, fresh: false, other: deployment !== 'api', down: false, requests: REQUESTS, ...change }))
}

function node(number: number, placed: readonly ClusterPod[] = [], change: Partial<ClusterNode> = {}): ClusterNode {
  return { number, ready: true, usage: { used: REQUESTS, allocatable: { cpu: 1930, memory: 7518 } }, pods: placed, ...change }
}

const starting = (number: number) => node(number, [], { ready: false })

function clusterWith(nodes: readonly ClusterNode[], waiting = 0): ClusterData {
  const usage = { used: REQUESTS, allocatable: REQUESTS }
  return { regionCode: 'ap-northeast-2', name: 'api', running: 0, readyNodes: nodes.length, usage, cappedBy: null, nodes, waiting, waitingPods: pods(Math.min(waiting, 8), 'api', 'waiting'), deployments: ['api', 'worker', 'batch'], workloads: [], states: PLAIN_STATES, rolling: false, instanceType: 'm7g.large', hasOthers: false, summary: 'EKS 클러스터. 노드 3' }
}

type Extra = { waiting?: number; utilizations?: ReadonlyMap<string, number>; waitingFor?: WaitingFor | null }

function dataOf(nodes: readonly ClusterNode[], { waiting = 0, utilizations = new Map(), waitingFor = null }: Extra = {}): InsideData {
  return { cluster: clusterWith(nodes, waiting), utilizations, waitingFor }
}

const picture = () => screen.getByRole('img', { name: /^EKS 클러스터/ })
const all = (selector: string) => [...picture().querySelectorAll<SVGElement>(selector)]
const marksOf = (selector: string, ...names: string[]) => all(selector).map((shape) => names.filter((name) => shape.dataset[name] !== undefined).join(' '))

// 그 파드의 찬 높이: 파드 → 끊은 값(--level-N) → 맨 바깥의 변수(--fill-N)
function fillOf(pod: SVGElement): string {
  const follow = (value: string) => picture().style.getPropertyValue(/var\((--[\w-]+)\)/.exec(value)?.[1] ?? '')
  return follow(follow(pod.style.getPropertyValue('--fill')))
}

// 그려진 차례 그대로 노드마다의 파드: "Deployment:상태"
function drawnNodes(): Map<number, string[]> {
  const drawn = new Map<number, string[]>()
  let current: string[] = []
  for (const shape of all('.inside-plate, .inside-pod')) {
    const { node: number, deployment, pod } = shape.dataset
    if (number !== undefined) drawn.set(Number(number), (current = []))
    else if (pod !== 'waiting') current.push(`${deployment}:${pod}`)
  }
  return drawn
}

describe('SPEC-017 안쪽 그림의 부품', () => {
  it('그림 하나로 읽히고 이름표는 요약 문장이다. 영역의 이름과 노드의 번호가 적힌다', () => {
    render(<InsideCluster data={dataOf([node(1), node(2), node(3)])} />)
    for (const text of ['ap-northeast-2a', 'ap-northeast-2b', 'ap-northeast-2c', '노드 1', '노드 2', '노드 3']) expect(within(picture()).getByText(text)).toBeInTheDocument()
  })

  it('판과 파드는 면 셋의 다각형이고, 찬 것은 Running 에만 있다', () => {
    render(<InsideCluster data={dataOf([node(1, [...pods(2), ...pods(1, 'api', 'starting')])])} />)
    expect(all('.inside-plate polygon')).toHaveLength(3)
    expect(all('.inside-pod').map((pod) => pod.querySelectorAll('polygon').length)).toEqual([3, 3, 0])
  })

  it('AC-8 판 다음에 그 위의 파드, 뒤 노드 다음에 앞 노드가 그려진다', () => {
    render(<InsideCluster data={dataOf([node(1, pods(1)), node(2, pods(1)), node(3), node(4, pods(1))])} />)
    expect(all('.inside-plate, .inside-pod').map((shape) => (shape.matches('.inside-plate') ? shape.textContent : '파드'))).toEqual(['노드 1', '파드', '노드 4', '파드', '노드 2', '파드', '노드 3'])
  })

  it('AC-16 넘는 파드 · Pending · 노드는 "+N"으로 적힌다', () => {
    const nodes = Array.from({ length: 40 }, (_, index) => node(index + 1, index === 0 ? pods(20) : []))
    render(<InsideCluster data={dataOf(nodes, { waiting: 1208 })} />)
    for (const text of ['+4', '+1,200', '+4 노드']) expect(within(picture()).getByText(text)).toBeInTheDocument()
    expect(within(picture()).getAllByText('+3 노드')).toHaveLength(2)
  })

  it('AC-16 끝까지면 "+N"이 없다', () => {
    render(<InsideCluster data={dataOf(Array.from({ length: 30 }, (_, index) => node(index + 1, pods(16))), { waiting: 8 })} />)
    expect(within(picture()).queryByText(/^\+/)).not.toBeInTheDocument()
  })

  it('노드가 하나도 없으면 띠만 있고 "노드가 없습니다" 한 줄이다. 노드가 있으면 없다', () => {
    const { rerender } = render(<InsideCluster data={dataOf([])} />)
    expect(all('.inside-band')).toHaveLength(3)
    expect(within(picture()).getByText('노드가 없습니다')).toBeInTheDocument()
    rerender(<InsideCluster data={dataOf([starting(1)])} />)
    expect(within(picture()).queryByText('노드가 없습니다')).not.toBeInTheDocument()
  })
})

describe('SPEC-017 AC-11 찬 높이 = 사용률', () => {
  it('그 Deployment 의 사용률을 맨 바깥의 CSS 변수로 받는다. 넘으면 가득이고 모르면 비어 있다', () => {
    const placed = [...pods(1), ...pods(1, 'worker'), ...pods(1, 'batch')]
    render(<InsideCluster data={dataOf([node(1, placed)], { utilizations: new Map([['worker', 0.33], ['api', 1.4]]) })} />)
    expect(all('.inside-pod').map(fillOf)).toEqual(['1', '0.33', '0'])
  })

  it('이름이 같은 Deployment 둘도 저마다의 높이로 찬다', () => {
    const placed = [...pods(1, 'api', 'running', { workload: 'EKS' }), ...pods(1, 'worker', 'running', { workload: 'EKS' })]
    render(<InsideCluster data={dataOf([node(1, placed)], { utilizations: new Map([['api', 0.2], ['worker', 0.9]]) })} />)
    expect(all('.inside-pod').map(fillOf)).toEqual(['0.2', '0.9'])
  })

  it('파드는 프레임마다 바뀌는 변수가 아니라 0.005 칸으로 끊은 것을 읽는다: 칸이 바뀔 때만 파드의 모양을 다시 구한다', () => {
    render(<InsideCluster data={dataOf([node(1, [...pods(1), ...pods(1, 'worker')])])} />)
    expect(all('.inside-pod').map((pod) => pod.style.getPropertyValue('--fill'))).toEqual(['var(--level-0)', 'var(--level-1)'])
    expect(picture().style.getPropertyValue('--level-1')).toBe('round(var(--fill-1), 0.005)')
  })

  it('사용률만 바뀌면 그림을 다시 그리지 않고 변수만 바꾼다', () => {
    const data = dataOf([node(1, pods(4))], { utilizations: new Map([['api', 0.2]]) })
    const { rerender } = render(<InsideCluster data={data} />)
    const changes: MutationRecord[] = []
    const observer = new MutationObserver((records) => changes.push(...records))
    observer.observe(picture(), { subtree: true, childList: true, attributes: true })
    rerender(<InsideCluster data={{ ...data, utilizations: new Map([['api', 0.8]]) }} />)
    changes.push(...observer.takeRecords())
    observer.disconnect()
    expect(changes.length).toBeGreaterThan(0)
    expect(changes.every(({ target, attributeName }) => target === picture() && attributeName === 'style')).toBe(true)
    expect(all('.inside-pod').map(fillOf)).toEqual(['0.8', '0.8', '0.8', '0.8'])
  })
})

describe('SPEC-017 AC-12 뜨는 중인 파드와 자리 없는 파드', () => {
  it('ContainerCreating 은 빗금이 있고 찬 것이 없다. Running 에는 빗금이 없다', () => {
    render(<InsideCluster data={dataOf([node(1, [...pods(1), ...pods(1, 'api', 'starting')])])} />)
    const [running, creating] = all('.inside-pod')
    expect(running.querySelector('.inside-hatch')).toBeNull()
    expect(creating.querySelector('.inside-hatch')).not.toBeNull()
    expect(creating.querySelector('polygon')).toBeNull()
  })

  it.each([
    ['nodes', '노드 최대'],
    ['oversized', '노드보다 큰 파드'],
    ['starting', '노드를 기다림'],
  ] as const)('Pending 은 노드 밖의 상자이고 곁에 까닭 한 줄이 있다(%s → "%s")', (waitingFor, text) => {
    render(<InsideCluster data={dataOf([node(1, pods(1))], { waiting: 2, waitingFor })} />)
    expect(all('.inside-pod').map(({ dataset }) => dataset.pod)).toEqual(['running', 'waiting', 'waiting'])
    expect(all('.inside-pod')[1].querySelector('polygon')).toBeNull()
    expect(all('.inside-tether')).toHaveLength(2)
    expect(within(picture()).getByText(text)).toBeInTheDocument()
  })

  it('자리 없는 파드가 없으면 까닭도 없다', () => {
    render(<InsideCluster data={dataOf([node(1, pods(1))])} />)
    expect(within(picture()).queryByText(/노드 최대|노드보다|기다림/)).not.toBeInTheDocument()
  })
})

describe('SPEC-017 AC-14 노드의 옆면 막대', () => {
  it('위가 CPU, 아래가 메모리이고 길이는 요청량 합 ÷ 줄 수 있는 양이다. 뜨는 중인 노드에는 없다', () => {
    const usage = { used: { cpu: 1500, memory: 2000 }, allocatable: { cpu: 2000, memory: 8000 } }
    render(<InsideCluster data={dataOf([node(1, [], { usage }), starting(2)])} />)
    const shares = all('[data-resource]').map((bar) => {
      const [track, fill] = [...bar.querySelectorAll('rect')].map((rect) => Number(rect.getAttribute('width')))
      return [bar.dataset.resource, fill / track]
    })
    expect(shares.map(([resource]) => resource)).toEqual(['cpu', 'memory'])
    expect(shares.map(([, share]) => share)).toEqual([expect.closeTo(0.75), expect.closeTo(0.25)])
    const tops = all('[data-resource] rect:first-child').map((track) => Number(track.getAttribute('y')))
    expect(tops[0]).toBeLessThan(tops[1])
  })
})

describe('SPEC-017 AC-15 진한 것과 빨간 것', () => {
  it('고르지 않은 Deployment 의 파드만 옅다. 상태의 모양은 그대로다', () => {
    const placed = [...pods(1), ...pods(1, 'worker'), ...pods(1, 'worker', 'starting')]
    render(<InsideCluster data={dataOf([node(1, placed)])} />)
    expect(marksOf('.inside-pod', 'other')).toEqual(['', 'other', 'other'])
    expect(all('.inside-pod').map(({ dataset }) => dataset.pod)).toEqual(['running', 'running', 'starting'])
  })

  it('무너진 Deployment 의 Running 만 문제 색이다', () => {
    const placed = [...pods(1, 'api', 'running', { down: true }), ...pods(1, 'api', 'starting'), ...pods(1, 'worker')]
    render(<InsideCluster data={dataOf([node(1, placed)], { waiting: 1 })} />)
    expect(marksOf('.inside-pod', 'down')).toEqual(['down', '', '', ''])
  })

  it.each([['api'], ['worker'], [null]])('예시에서 고른 것(%s)만 진하고, 클러스터를 고르면 모두 진하다', (picked) => {
    const { architecture } = exampleById('sharedNodes')
    render(<InsideCluster data={insideOf(architecture, resultAt(architecture, 100), picked)} />)
    const drawn = all('.inside-pod')
    expect(drawn).toHaveLength(12)
    for (const { dataset } of drawn) expect(dataset.other !== undefined).toBe(picked !== null && dataset.deployment !== picked)
  })
})

const resultAt = (architecture: Architecture, seconds: number) => readResult(run(architecture, seconds * ONE_SECOND))

function insideOf(architecture: Architecture, result: SimResult, picked: string | null, read = createInsideReader()): InsideData {
  const deployment = architecture.elements.filter(isDeployment).find(({ id }) => id === picked) ?? null
  const data = read(deployment, { regionId: FIRST_REGION_ID, current: architecture, stepped: architecture, nextResult: () => result }, result)
  if (data === null) throw new Error('클러스터가 없다')
  return data
}

describe('SPEC-017 계산의 결과를 그대로 그린다', () => {
  it.each([0, 100, 140, 180])('AC-9 AC-10 예시 "노드를 나눠 쓰는 API 와 워커"의 %i초: 노드마다 파드의 수와 Deployment 가 계산과 같고, 노드는 영역마다 번호 차례다', (seconds) => {
    const { architecture } = exampleById('sharedNodes')
    const result = resultAt(architecture, Math.max(seconds, 0.05))
    render(<InsideCluster data={insideOf(architecture, result, 'api')} />)
    const { nodes, pending } = clusterOf(result)
    expect(drawnNodes()).toEqual(new Map(nodes.map(({ number, pods: placed }) => [number, placed.map(({ deployment, phase }) => `${deployment}:${phase}`)])))
    expect([...drawnNodes().keys()]).toEqual([1, 2, 3].filter((number) => number <= nodes.length))
    expect(all('.inside-pod[data-pod=waiting]').map(({ dataset }) => dataset.deployment)).toEqual(pending.flatMap(({ deployment, count }) => Array.from({ length: count }, () => deployment)))
  })

  it('AC-13 예시 "자동 확장하는 API"의 1:15 → 2:45: 뜨는 중인 낮은 판이 뜬 판이 되고, 떠 있던 파드가 그 위에 내려앉는다', () => {
    const { architecture } = exampleById('autoscaleApi')
    const read = createInsideReader()
    const at = (seconds: number) => <InsideCluster data={insideOf(architecture, resultAt(architecture, seconds), null, read)} />
    const plate = (number: number) => all(`.inside-plate[data-node="${number}"]`)[0]
    const floating = () => all('.inside-pod[data-pod=waiting]').length

    // 1:15 노드를 부른다
    const { rerender } = render(at(74))
    expect(all('.inside-plate')).toHaveLength(1)
    rerender(at(76))
    expect(plate(2)).toHaveAttribute('data-ready', 'false')
    expect(plate(2)).toHaveTextContent('뜨는 중')
    expect(floating()).toBe(3)
    expect(within(picture()).getByText('노드를 기다림')).toBeInTheDocument()
    expect(marksOf('.inside-plate, .inside-pod[data-pod=starting]', 'rising', 'landing')).toEqual(['', 'landing', ''])

    // 2:15 노드 2 가 뜨고 넷이 놓인다. 노드 1 의 것은 움직이지 않는다
    rerender(at(136))
    expect(plate(2)).toHaveAttribute('data-ready', 'true')
    expect(plate(2)).toHaveTextContent('노드 2')
    expect(plate(1)).not.toHaveAttribute('data-rising')
    expect(plate(2)).toHaveAttribute('data-rising')
    expect(drawnNodes().get(2)).toEqual(['api:starting', 'api:starting', 'api:starting', 'api:starting'])
    expect(floating()).toBe(1)
    const landed = all('.inside-pod[data-landing]')
    expect(landed).toHaveLength(5)

    // 2:45 놓인 것이 Running 이 된다. 같은 상자라 다시 내려앉지 않는다
    rerender(at(166))
    expect(drawnNodes().get(2)).toEqual(['api:running', 'api:running', 'api:running', 'api:running'])
    expect(floating()).toBe(0)
    expect(within(picture()).queryByText('노드를 기다림')).not.toBeInTheDocument()
    expect(all('.inside-pod[data-landing]').slice(0, 5)).toEqual(landed)
  })

  it('AC-13 처음 그릴 때 이미 있던 판과 파드는 움직이지 않는다', () => {
    const { architecture } = exampleById('autoscaleApi')
    render(<InsideCluster data={insideOf(architecture, resultAt(architecture, 180), null)} />)
    expect(all('.inside-plate')).toHaveLength(3)
    expect(all('[data-rising], [data-landing]')).toEqual([])
  })
})

describe('SPEC-022 파드의 한살이', () => {
  const LIFE: readonly PodState[] = ['running', 'notReady', 'starting', 'terminating']
  const shapeOf = (shape: SVGElement) => ({ pod: shape.dataset.pod, filled: shape.querySelector('polygon') !== null, hatched: shape.querySelector('.inside-hatch') !== null })

  it('AC-11 찬 상자는 요청을 받는 Running 1/1 뿐이고 빗금은 ContainerCreating 뿐이다. 준비 전과 Terminating 은 상태로 갈린다', () => {
    render(<InsideCluster data={dataOf([node(1, LIFE.flatMap((state) => pods(1, 'api', state)))], { waiting: 1 })} />)
    expect(all('.inside-pod').map(shapeOf)).toEqual([
      { pod: 'running', filled: true, hatched: false },
      { pod: 'notReady', filled: false, hatched: false },
      { pod: 'starting', filled: false, hatched: true },
      { pod: 'terminating', filled: false, hatched: false },
      { pod: 'waiting', filled: false, hatched: false },
    ])
  })

  it('Terminating 이 되고 사라지는 것은 움직임이 없고, 비운 자리에 놓인 파드만 새 상자로 내려앉는다', () => {
    const { rerender } = render(<InsideCluster data={dataOf([node(1, pods(2))])} />)
    const [first, second] = all('.inside-pod')
    rerender(<InsideCluster data={dataOf([node(1, [...pods(1), ...pods(1, 'api', 'terminating')])])} />)
    expect(all('.inside-pod')).toEqual([first, second])
    expect(marksOf('.inside-pod', 'landing')).toEqual(['', ''])
    rerender(<InsideCluster data={dataOf([node(1, [...pods(1), ...pods(1, 'api', 'starting')])])} />)
    expect(all('.inside-pod')[0]).toBe(first)
    expect(all('.inside-pod')[1]).not.toBe(second)
    expect(marksOf('.inside-pod', 'landing')).toEqual(['', 'landing'])
  })

  it('그리는 끝(노드마다 파드 16)에는 Terminating 도 센다', () => {
    render(<InsideCluster data={dataOf([node(1, [...pods(12), ...pods(8, 'api', 'terminating')])])} />)
    expect(all('.inside-pod')).toHaveLength(16)
    expect(within(picture()).getByText('+4')).toBeInTheDocument()
  })
})

describe('SPEC-024 롤링 배포 — 안쪽 그림', () => {
  const FRESH = { version: 2, fresh: true }

  it('AC-14 새 버전의 상자는 어느 상태든, 떠 있는 것도 윗면에 띠가 하나 있고 옛 버전의 상자에는 없다', () => {
    const placed = [...pods(1), ...pods(1, 'api', 'running', FRESH), ...pods(1, 'api', 'notReady', FRESH), ...pods(1, 'api', 'starting', FRESH), ...pods(1, 'worker', 'terminating', FRESH)]
    const data = dataOf([node(1, placed)], { waiting: 1 })
    render(<InsideCluster data={{ ...data, cluster: { ...data.cluster, waitingPods: pods(1, 'api', 'waiting', FRESH) } }} />)
    expect(all('.inside-pod').map((box) => box.querySelectorAll('.inside-new').length)).toEqual([0, 1, 1, 1, 1, 1])
  })

  it('AC-14 배포가 끝나면 상자는 그대로인 채 띠만 사라진다', () => {
    const { rerender } = render(<InsideCluster data={dataOf([node(1, pods(2, 'api', 'running', FRESH))])} />)
    const before = all('.inside-pod')
    rerender(<InsideCluster data={dataOf([node(1, pods(2, 'api', 'running', { version: 2 }))])} />)
    expect(all('.inside-pod')).toEqual(before)
    expect(all('.inside-new')).toHaveLength(0)
  })
})
