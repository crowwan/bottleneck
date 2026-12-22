import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Cluster, MAX_WAITING_PODS } from './Cluster'
import type { ClusterData } from './clusterData'

const SUMMARY = 'API 서버 클러스터. 노드 2, 뜨는 중 1. 파드 도는 중 5, 뜨는 중 2, 자리 없음 3'
const DATA: ClusterData = {
  name: 'API 서버',
  running: 5,
  readyNodes: 2,
  cappedBy: null,
  nodes: [
    { number: 1, ready: true, slots: ['running', 'running', 'running', 'running'] },
    { number: 2, ready: true, slots: ['running', 'starting', 'starting', 'empty'] },
    { number: 3, ready: false, slots: ['empty', 'empty', 'empty', 'empty'] },
  ],
  waiting: 3,
  down: false,
  summary: SUMMARY,
}

function cluster() {
  return screen.getByRole('img', { name: SUMMARY })
}

// 상자와 칸에는 역할이 없어(그림 하나) 어느 상자(data-box)·칸(data-pod)인지로 찾는다. 범례의 견본은 상자 밖이라 들지 않는다
function boxes() {
  return [...cluster().querySelectorAll<HTMLElement>('[data-box]')].map((box) => ({
    box: box.dataset.box,
    label: box.textContent,
    pods: [...box.querySelectorAll<HTMLElement>('[data-pod]')].map((pod) => pod.dataset.pod),
  }))
}

describe('SPEC-006 클러스터 칸', () => {
  it('AC-18 노드 상자가 번호 차례로 뜬 것·뜨는 중으로 있고, 상자마다 파드 칸의 수와 상태가 받은 값과 같다', () => {
    render(<Cluster data={{ ...DATA, waiting: 0 }} />)

    expect(boxes()).toEqual([
      { box: 'ready', label: '노드 1', pods: ['running', 'running', 'running', 'running'] },
      { box: 'ready', label: '노드 2', pods: ['running', 'starting', 'starting', 'empty'] },
      { box: 'starting', label: '뜨는 중', pods: ['empty', 'empty', 'empty', 'empty'] },
    ])
  })

  it('AC-19 자리 없는 파드는 맨 뒤의 "자리 없음 N" 묶음에 그 수만큼 있고, 없으면 묶음이 없다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(boxes().at(-1)).toEqual({ box: 'waiting', label: '자리 없음 3', pods: ['waiting', 'waiting', 'waiting'] })

    rerender(<Cluster data={{ ...DATA, waiting: 0 }} />)
    expect(boxes().map(({ box }) => box)).toEqual(['ready', 'ready', 'starting'])
  })

  it(`AC-19 자리 없는 파드가 ${MAX_WAITING_PODS}개를 넘으면 칸은 거기까지만 그리고 나머지는 "+N", 글자는 정확한 수다`, () => {
    const { rerender } = render(<Cluster data={{ ...DATA, waiting: MAX_WAITING_PODS }} />)
    expect(boxes().at(-1)?.label).toBe(`자리 없음 ${MAX_WAITING_PODS}`)
    expect(boxes().at(-1)?.pods).toHaveLength(MAX_WAITING_PODS)

    rerender(<Cluster data={{ ...DATA, waiting: 999_968 }} />)
    expect(within(cluster()).getByText('자리 없음 999,968')).toBeVisible()
    expect(within(cluster()).getByText('+999,936')).toBeVisible()
    expect(boxes().at(-1)?.pods).toHaveLength(MAX_WAITING_PODS)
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

  it('AC-21 범례에 도는 중·뜨는 중·자리 없음이 저마다 다른 모양의 견본과 함께 있다', () => {
    render(<Cluster data={{ ...DATA, nodes: [], waiting: 0 }} />)
    const keys = ['도는 중', '뜨는 중', '자리 없음'].map((label) => within(cluster()).getByText(label).querySelector<HTMLElement>('[data-pod]')?.dataset.pod)

    expect(keys).toEqual(['running', 'starting', 'waiting'])
  })

  it('AC-21 무너진 동안에만 노드 상자들에 문제 색 표시가 붙고, 범례는 그 밖이다', () => {
    const { rerender } = render(<Cluster data={DATA} />)
    expect(cluster().querySelector('[data-down="true"]')).toBeNull()

    rerender(<Cluster data={{ ...DATA, down: true }} />)
    const marked = cluster().querySelector<HTMLElement>('[data-down="true"]')
    expect(marked?.querySelectorAll('[data-pod="running"]')).toHaveLength(5)
    expect(marked).not.toContainElement(within(cluster()).getByText('도는 중'))
  })

  it('AC-26 칸은 받은 요약 문장이 이름인 그림 하나이고, 바뀌어도 읽지 않는다(알림 영역이 아니다)', () => {
    const { container } = render(<Cluster data={DATA} />)

    expect(screen.getAllByRole('img')).toEqual([cluster()])
    expect(container.querySelector('[aria-live], [role="status"]')).toBeNull()
  })
})
