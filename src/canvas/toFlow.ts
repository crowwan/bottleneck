// 아키텍처 → React Flow 의 요소·연결. 아키텍처 데이터가 기준이고 React Flow 는 그것을 그리는 쪽이다(ADR 001)
// 요소·연결을 옮기거나 잇거나 고르거나 지울 수 없게 하나하나에 적어 둔다(SPEC-002 "캔버스", 놓기·잇기는 SPEC-003)
import type { Edge, Node } from '@xyflow/react'
import type { ElementBlockProps } from '../element/ElementBlock'
import { connectionMode, type Architecture, type ConnectionMode, type SimElement } from '../sim/architecture'

export type ElementNodeData = { block: ElementBlockProps }
export type ElementNode = Node<ElementNodeData, 'element'>

export type ConnectionEdgeData = { mode: ConnectionMode }
export type ConnectionEdge = Edge<ConnectionEdgeData, 'connection'> & { data: ConnectionEdgeData }

// 요소 하나의 화면 값(블록의 숫자·게이지·상태)을 만드는 함수. 지금은 멈춘 값(frozenBlock), #25 가 계산 결과로 바꿔 끼운다
export type BlockOf = (element: SimElement) => ElementBlockProps

export type Side = 'top' | 'right' | 'bottom' | 'left'

// 연결 방식의 화면 이름(GLOSSARY). src/sim 은 방식의 코드만 안다
const MODE_LABELS: Record<ConnectionMode, string> = { call: '호출', enqueue: '넣기', dequeue: '꺼내기' }

export function architectureToFlow(
  architecture: Architecture,
  blockOf: BlockOf,
): { nodes: ElementNode[]; edges: ConnectionEdge[] } {
  const byId = new Map(architecture.elements.map((element) => [element.id, element]))

  const nodes = architecture.elements.map(
    (element): ElementNode => ({
      id: element.id,
      type: 'element',
      position: { x: element.x, y: element.y },
      data: { block: blockOf(element) },
      draggable: false,
      connectable: false,
      selectable: false,
      deletable: false,
      // 요소 블록이 이미 포커스를 받는다(tabIndex 0). React Flow 의 감싸개가 한 번 더 받지 않게
      focusable: false,
    }),
  )

  // 검사를 통과한 아키텍처만 받으므로 앞·뒤 요소는 늘 있다. 없으면 그리지 않는다
  const edges = architecture.connections.flatMap((connection): ConnectionEdge[] => {
    const from = byId.get(connection.from)
    const to = byId.get(connection.to)
    if (from === undefined || to === undefined) return []
    const [out, into] = facingSides(from, to)
    const mode = connectionMode(from.kind, to.kind)
    return [
      {
        id: connection.id,
        type: 'connection',
        source: from.id,
        target: to.id,
        sourceHandle: `out-${out}`,
        targetHandle: `in-${into}`,
        data: { mode },
        // 선은 그림이라 이름으로 방식과 앞·뒤를 읽힌다. 조사가 이름의 받침에 따라 바뀌지 않게 "에서 … 까지"
        ariaLabel: `${MODE_LABELS[mode]}: ${from.name}에서 ${to.name}까지`,
        selectable: false,
        deletable: false,
        focusable: false,
      },
    ]
  })

  return { nodes, edges }
}

// 두 요소가 놓인 방향에서 마주 보는 면: 가로로 더 떨어졌으면 옆면끼리, 세로로 더 떨어졌으면 위·아래끼리
function facingSides(from: SimElement, to: SimElement): [Side, Side] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['right', 'left'] : ['left', 'right']
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom']
}

// 계산 전의 멈춘 값: 상태 괜찮음, 사용률 0%, 발생원은 설정값의 초당 요청 수
export function frozenBlock(element: SimElement): ElementBlockProps {
  if (element.kind === 'source') {
    return { kind: 'source', name: element.name, primary: `초당 ${element.settings.requestsPerSecond.toLocaleString('ko-KR')}` }
  }
  return { kind: element.kind, name: element.name, state: 'ok', usage: 0, primary: '0%' }
}
