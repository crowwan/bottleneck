// @vitest-environment node
// 아키텍처 → React Flow 의 요소·연결로 바꾸는 순수 함수. 화면 없이 돈다
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, DEFAULT_CLUSTER } from '../sim/products'
import { baselineAt } from '../test/architectures'
import { architectureToFlow, sameLayout } from './toFlow'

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
      duration: 300,
      cluster: DEFAULT_CLUSTER,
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

describe('SPEC-003 놓고 잇기 — 고칠 수 있는 캔버스의 요소·연결', () => {
  it('AC-8·9·10 넓은 화면(고칠 수 있음)에서는 요소를 옮기고 잇고 고를 수 있고, 연결은 고를 수 있다. 지우기는 React Flow 가 하지 않는다(앱이 명령으로)', () => {
    const flow = architectureToFlow(BASELINE_ARCHITECTURE, { editable: true, selection: null })

    for (const node of flow.nodes) {
      expect(node).toMatchObject({ draggable: true, selectable: true, connectable: true, deletable: false, selected: false })
      // 포커스는 여전히 요소 블록 하나만 받는다(화살표 키는 블록이 받는다)
      expect(node.focusable).toBe(false)
    }
    for (const edge of flow.edges) {
      expect(edge).toMatchObject({ selectable: true, deletable: false, focusable: false, selected: false })
    }
  })

  it('AC-9 고른 요소 하나만 selected 이고, 연결은 아무것도 고른 상태가 아니다', () => {
    const flow = architectureToFlow(BASELINE_ARCHITECTURE, { editable: true, selection: { type: 'elements', ids: ['db'] } })

    expect(flow.nodes.filter((node) => node.selected).map((node) => node.id)).toEqual(['db'])
    expect(flow.edges.some((edge) => edge.selected)).toBe(false)
  })

  it('SPEC-009 AC-13 여럿을 고르면 모두 selected 이고, 그동안 어느 요소에도 붙는 자리가 없다(connectable)', () => {
    const flow = architectureToFlow(BASELINE_ARCHITECTURE, { editable: true, selection: { type: 'elements', ids: ['db', 'api'] } })

    expect(flow.nodes.filter((node) => node.selected).map((node) => node.id)).toEqual(['api', 'db'])
    expect(flow.nodes.some((node) => node.connectable)).toBe(false)
    expect(flow.edges.some((edge) => edge.selected)).toBe(false)
  })

  it('AC-9 고른 연결 하나만 selected 이고 이름 끝에 ", 고름" 이 붙는다', () => {
    const flow = architectureToFlow(BASELINE_ARCHITECTURE, { editable: true, selection: { type: 'connection', id: 'c2' } })

    expect(flow.edges.filter((edge) => edge.selected).map((edge) => edge.ariaLabel)).toEqual(['호출: ALB에서 API 서버까지, 고름'])
    expect(flow.nodes.some((node) => node.selected)).toBe(false)
  })

  it('AC-3 좁은 화면(보기만)에서는 고른 것을 받아도 아무것도 고른 상태가 아니다', () => {
    const flow = architectureToFlow(BASELINE_ARCHITECTURE, { editable: false, selection: { type: 'elements', ids: ['db'] } })

    expect(flow.nodes.some((node) => node.selected)).toBe(false)
  })
})

describe('SPEC-003 놓고 잇기 — 캔버스를 다시 맞추는 때(sameLayout)', () => {
  it('트래픽만 바꾼 아키텍처는 그리는 모양이 같다', () => {
    expect(sameLayout(BASELINE_ARCHITECTURE, baselineAt(1500))).toBe(true)
  })

  it('요소의 설정값만 바꾼 아키텍처는 그리는 모양이 같다', () => {
    const changed: Architecture = {
      ...BASELINE_ARCHITECTURE,
      elements: BASELINE_ARCHITECTURE.elements.map((element) =>
        element.kind === 'cache' ? { ...element, settings: { ...element.settings, hitRate: 0.5 } } : element,
      ),
    }
    expect(sameLayout(BASELINE_ARCHITECTURE, changed)).toBe(true)
  })

  it('연결의 값(비율·타임아웃)만 바꾼 아키텍처는 그리는 모양이 같다', () => {
    const changed: Architecture = {
      ...BASELINE_ARCHITECTURE,
      connections: BASELINE_ARCHITECTURE.connections.map((connection) => ({ ...connection, timeout: 9 })),
    }
    expect(sameLayout(BASELINE_ARCHITECTURE, changed)).toBe(true)
  })

  it.each([
    ['자리', (element: Architecture['elements'][number]) => ({ ...element, x: element.x + 20 })],
    ['이름(연결 이름에 들어간다)', (element: Architecture['elements'][number]) => ({ ...element, name: `${element.name}!` })],
  ])('요소의 %s 가 바뀌면 그리는 모양이 다르다', (_, change) => {
    const changed: Architecture = {
      ...BASELINE_ARCHITECTURE,
      elements: BASELINE_ARCHITECTURE.elements.map((element) => (element.id === 'api' ? change(element) : element)),
    }
    expect(sameLayout(BASELINE_ARCHITECTURE, changed)).toBe(false)
  })

  it('요소나 연결이 늘거나 줄면 그리는 모양이 다르다', () => {
    expect(sameLayout(BASELINE_ARCHITECTURE, { ...BASELINE_ARCHITECTURE, connections: BASELINE_ARCHITECTURE.connections.slice(1) })).toBe(false)
    expect(sameLayout(BASELINE_ARCHITECTURE, { ...BASELINE_ARCHITECTURE, elements: BASELINE_ARCHITECTURE.elements.slice(1) })).toBe(false)
  })

  it('연결의 앞·뒤가 바뀌면 그리는 모양이 다르다', () => {
    const changed: Architecture = {
      ...BASELINE_ARCHITECTURE,
      connections: BASELINE_ARCHITECTURE.connections.map((connection) => (connection.id === 'c3' ? { ...connection, to: 'db' } : connection)),
    }
    expect(sameLayout(BASELINE_ARCHITECTURE, changed)).toBe(false)
  })
})
