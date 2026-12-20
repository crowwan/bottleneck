// @vitest-environment node
// 아키텍처 → React Flow 의 요소·연결로 바꾸는 순수 함수. 화면 없이 돈다
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement } from '../sim/products'
import { architectureToFlow } from './toFlow'

describe('SPEC-002 흐름 보기 — 아키텍처를 캔버스의 요소·연결로', () => {
  const { nodes, edges } = architectureToFlow(BASELINE_ARCHITECTURE)

  it('AC-1 기준 예시의 요소 여덟 개가 아키텍처에 적힌 자리(x, y)에 놓인다', () => {
    expect(nodes.map((node) => [node.id, node.position])).toEqual(
      BASELINE_ARCHITECTURE.elements.map((element) => [element.id, { x: element.x, y: element.y }]),
    )
  })

  it('AC-2 연결 일곱 개가 앞·뒤 요소를 잇고, 방식은 끝이 큐인지로 정해진다(넣기·꺼내기 하나씩, 나머지 호출)', () => {
    expect(edges.map((edge) => [edge.id, edge.source, edge.target, edge.data.mode])).toEqual([
      ['c1', 'user', 'alb', 'call'],
      ['c2', 'alb', 'api', 'call'],
      ['c3', 'api', 'cache', 'call'],
      ['c4', 'cache', 'db', 'call'],
      ['c5', 'api', 'queue', 'enqueue'],
      ['c6', 'queue', 'worker', 'dequeue'],
      ['c7', 'worker', 'ai', 'call'],
    ])
  })

  it('AC-2 연결마다 방식과 앞·뒤 요소 이름을 읽을 수 있는 이름이 붙는다', () => {
    expect(edges.map((edge) => edge.ariaLabel)).toEqual([
      '호출: 사용자에서 ALB까지',
      '호출: ALB에서 API 서버까지',
      '호출: API 서버에서 캐시까지',
      '호출: 캐시에서 DB까지',
      '넣기: API 서버에서 큐까지',
      '꺼내기: 큐에서 작업 처리까지',
      '호출: 작업 처리에서 외부 AI API까지',
    ])
  })

  it('AC-2 연결은 두 요소가 놓인 방향의 면끼리 잇는다(옆이면 오른쪽 → 왼쪽, 아래면 아래 → 위)', () => {
    const sides = Object.fromEntries(edges.map((edge) => [edge.id, [edge.sourceHandle, edge.targetHandle]]))

    expect(sides.c1).toEqual(['out-right', 'in-left'])
    expect(sides.c5).toEqual(['out-bottom', 'in-top'])
  })

  it('AC-2 앞 요소가 뒤 요소보다 오른쪽·아래에 있으면 반대 면에서 나간다', () => {
    const architecture: Architecture = {
      elements: [
        createElement('user', { id: 'user', name: '사용자', x: 400, y: 400 }),
        createElement('alb', { id: 'left', name: '왼쪽', x: 0, y: 400 }),
        createElement('alb', { id: 'up', name: '위', x: 400, y: 0 }),
      ],
      connections: [createConnection('a', 'user', 'left'), createConnection('b', 'user', 'up')],
    }
    const flow = architectureToFlow(architecture)

    expect(flow.edges.map((edge) => [edge.sourceHandle, edge.targetHandle])).toEqual([
      ['out-left', 'in-right'],
      ['out-top', 'in-bottom'],
    ])
  })

  it('AC-4 요소는 옮기거나 잇거나 고르거나 지울 수 없고, 포커스는 요소 블록 하나만 받는다', () => {
    for (const node of nodes) {
      expect(node).toMatchObject({ draggable: false, connectable: false, selectable: false, deletable: false })
      expect(node.focusable).toBe(false)
    }
    for (const edge of edges) {
      expect(edge).toMatchObject({ selectable: false, deletable: false, focusable: false })
    }
  })
})
