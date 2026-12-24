import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ClusterData, ClusterNode, ClusterPod, PodState } from '../cluster/clusterData'
import { InsideCluster } from './InsideCluster'

const REQUESTS = { cpu: 100, memory: 256 }

function pods(count: number, workload = 'api', state: PodState = 'running'): ClusterPod[] {
  return Array.from({ length: count }, () => ({ workload, state, other: workload !== 'api', down: false, requests: REQUESTS }))
}

function node(number: number, placed: readonly ClusterPod[] = []): ClusterNode {
  return { number, ready: true, usage: { used: REQUESTS, allocatable: { cpu: 1930, memory: 7518 } }, pods: placed }
}

function dataOf(nodes: readonly ClusterNode[], waiting = 0): ClusterData {
  const usage = { used: REQUESTS, allocatable: REQUESTS }
  return { name: 'api', running: 0, readyNodes: nodes.length, usage, cappedBy: null, nodes, waiting, waitingPods: pods(Math.min(waiting, 8), 'api', 'waiting'), hasOthers: false, summary: 'EKS 클러스터. 노드 3' }
}

const NONE: ReadonlyMap<string, number> = new Map()
const picture = () => screen.getByRole('img', { name: 'EKS 클러스터. 노드 3' })
const all = (selector: string) => [...picture().querySelectorAll<SVGElement>(selector)]

describe('SPEC-017 안쪽 그림의 부품', () => {
  it('그림 하나로 읽히고 이름표는 요약 문장이다. 영역의 이름과 노드의 번호가 적힌다', () => {
    render(<InsideCluster data={dataOf([node(1), node(2), node(3)])} utilizations={NONE} />)
    for (const text of ['ap-northeast-2a', 'ap-northeast-2b', 'ap-northeast-2c', '노드 1', '노드 2', '노드 3']) expect(within(picture()).getByText(text)).toBeInTheDocument()
  })

  it('판과 파드는 면 셋의 다각형이고, 찬 것은 Running 에만 있다', () => {
    render(<InsideCluster data={dataOf([node(1, [...pods(2), ...pods(1, 'api', 'starting')])])} utilizations={NONE} />)
    expect(all('.inside-plate polygon')).toHaveLength(3)
    expect(all('.inside-pod').map((pod) => pod.querySelectorAll('polygon').length)).toEqual([3, 3, 0])
  })

  it('AC-8 판 다음에 그 위의 파드, 뒤 노드 다음에 앞 노드가 그려진다', () => {
    render(<InsideCluster data={dataOf([node(1, pods(1)), node(2, pods(1)), node(3), node(4, pods(1))])} utilizations={NONE} />)
    expect(all('.inside-plate, .inside-pod').map((shape) => (shape.matches('.inside-plate') ? shape.textContent : '파드'))).toEqual(['노드 1', '파드', '노드 4', '파드', '노드 2', '파드', '노드 3'])
  })

  it('찬 높이는 그 Deployment 의 사용률을 CSS 변수로 받는다. 넘으면 가득이고 모르면 비어 있다', () => {
    const data = dataOf([node(1, [...pods(1), ...pods(1, 'worker'), ...pods(1, 'batch')])])
    render(<InsideCluster data={data} utilizations={new Map([['worker', 0.33], ['api', 1.4]])} />)
    const fillOf = (pod: SVGElement) => picture().style.getPropertyValue(/var\((.+)\)/.exec(pod.style.getPropertyValue('--fill'))?.[1] ?? '')
    expect(all('.inside-pod').map(fillOf)).toEqual(['1', '0.33', '0'])
  })

  it('사용률만 바뀌면 그림을 다시 그리지 않고 변수만 바꾼다', async () => {
    const data = dataOf([node(1, pods(4))])
    const { rerender } = render(<InsideCluster data={data} utilizations={new Map([['api', 0.2]])} />)
    const changes: MutationRecord[] = []
    const observer = new MutationObserver((records) => changes.push(...records))
    observer.observe(picture(), { subtree: true, childList: true, attributes: true })
    rerender(<InsideCluster data={data} utilizations={new Map([['api', 0.8]])} />)
    changes.push(...observer.takeRecords())
    observer.disconnect()
    expect(changes.length).toBeGreaterThan(0)
    expect(changes.every(({ target, attributeName }) => target === picture() && attributeName === 'style')).toBe(true)
  })

  it('AC-16 넘는 파드 · Pending · 노드는 "+N"으로 적힌다', () => {
    const nodes = Array.from({ length: 40 }, (_, index) => node(index + 1, index === 0 ? pods(20) : []))
    render(<InsideCluster data={dataOf(nodes, 1208)} utilizations={NONE} />)
    for (const text of ['+4', '+1,200', '+4 노드']) expect(within(picture()).getByText(text)).toBeInTheDocument()
    expect(within(picture()).getAllByText('+3 노드')).toHaveLength(2)
  })

  it('AC-16 끝까지면 "+N"이 없다', () => {
    render(<InsideCluster data={dataOf(Array.from({ length: 30 }, (_, index) => node(index + 1, pods(16))), 8)} utilizations={NONE} />)
    expect(within(picture()).queryByText(/^\+/)).not.toBeInTheDocument()
  })
})
