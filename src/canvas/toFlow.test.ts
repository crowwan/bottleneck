// @vitest-environment node
// 아키텍처 → React Flow 의 요소·연결로 바꾸는 순수 함수. 화면 없이 돈다
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement } from '../sim/products'
import { architectureToFlow, frozenBlock } from './toFlow'

describe('SPEC-002 흐름 보기 — 아키텍처를 캔버스의 요소·연결로', () => {
  const { nodes, edges } = architectureToFlow(BASELINE_ARCHITECTURE, frozenBlock)

  it('AC-1 기준 예시의 요소 여덟 개가 아키텍처에 적힌 자리(x, y)에 놓인다', () => {
    expect(nodes.map((node) => [node.id, node.position])).toEqual(
      BASELINE_ARCHITECTURE.elements.map((element) => [element.id, { x: element.x, y: element.y }]),
    )
  })

  it('AC-1 요소마다 이름표에 쓰일 요소 이름과 종류가 블록 값에 들어간다', () => {
    expect(nodes.map((node) => [node.data.block.kind, node.data.block.name])).toEqual([
      ['source', '사용자'],
      ['loadBalancer', 'ALB'],
      ['compute', 'API 서버'],
      ['cache', '캐시'],
      ['db', 'DB'],
      ['queue', '큐'],
      ['compute', '작업 처리'],
      ['externalApi', '외부 AI API'],
    ])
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
    const flow = architectureToFlow(architecture, frozenBlock)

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

  it('블록 값을 만드는 함수를 받아 요소마다 부른다(#25 가 계산 결과로 바꿔 끼우는 자리)', () => {
    const flow = architectureToFlow(BASELINE_ARCHITECTURE, (element) => ({
      kind: 'source',
      name: element.name,
      primary: element.id,
    }))

    expect(flow.nodes.map((node) => node.data.block.primary)).toEqual(
      BASELINE_ARCHITECTURE.elements.map((element) => element.id),
    )
  })
})

describe('SPEC-002 흐름 보기 — 계산 전의 멈춘 블록 값', () => {
  const [user, alb] = BASELINE_ARCHITECTURE.elements

  it('발생원은 설정값의 초당 요청 수를 보인다', () => {
    expect(frozenBlock(user)).toEqual({ kind: 'source', name: '사용자', primary: '초당 500' })
  })

  it('나머지 종류는 상태 괜찮음, 사용률 0% 로 그린다', () => {
    expect(frozenBlock(alb)).toEqual({ kind: 'loadBalancer', name: 'ALB', state: 'ok', usage: 0, primary: '0%' })
  })

  it('초당 요청 수는 천 단위로 끊어 쓴다', () => {
    const busy = createElement('user', { id: 'busy', name: '많은 사용자', x: 0, y: 0 })
    const settings = { requestsPerSecond: 1500 }

    expect(frozenBlock({ ...busy, kind: 'source', settings })).toMatchObject({ primary: '초당 1,500' })
  })
})
