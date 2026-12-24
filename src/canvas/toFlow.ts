// 아키텍처 → React Flow 의 요소·연결. 아키텍처 데이터가 기준이고 React Flow 는 그것을 그리는 쪽이다(ADR 001)
// 무엇을 할 수 있는지(옮기기·잇기·고르기)와 고른 상태를 하나하나에 적어 둔다. 보기만 하는 캔버스(SPEC-002, 좁은 화면)는 모두 끈다.
// 지우기는 React Flow 에서 늘 끈다: 앱이 고른 것을 명령으로 지운다(패널의 "지우기"·Delete 키, #62)
import type { Edge, Node } from '@xyflow/react'
import { connectionMode, type Architecture, type ConnectionMode, type SimElement } from '../sim/architecture'
import { MODE_LABELS } from '../element/kinds'
import { isDeployment } from '../sim/products'
import type { Line } from './overflowPlace'
import { lineEndOf, servicePlaces, type InboundLine, type ServicePlace } from './servicePlace'
import { hasManyElements, selectedElementIds, type Selection } from './selection'

// 요소에는 블록 값을 싣지 않는다. 값은 요소 모양(ElementNode)이 자기 id 로 저장소에서 읽는다(blockStore.ts).
// 그래서 nodes 는 아키텍처가 바뀔 때만 새로 만들어지고, 걸음마다 React Flow 가 요소 전부를 다시 맞추지 않는다
export type ElementNodeData = Record<string, never>
export type ElementNode = Node<ElementNodeData, 'element'>

// service: Service 이름표가 붙는 연결(SPEC-010)이면 그 자리
export type ConnectionEdgeData = { mode: ConnectionMode; service?: ServicePlace }
export type ConnectionEdge = Edge<ConnectionEdgeData, 'connection'> & { data: ConnectionEdgeData }

export type Side = 'top' | 'right' | 'bottom' | 'left'

// 캔버스를 어떻게 쓰는가. editable: 넓은 화면(SPEC-003)에서 옮기고 고른다. 좁은 화면은 보기만(SPEC-002)
// sizes: React Flow 가 잰 블록의 크기(요소 id 마다). 새로 만든 요소에 앞에서 잰 것을 실어 준다: 없으면 React Flow 는 다시 잴 때까지
// 블록을 숨기고(visibility: hidden), 그 사이에 포커스가 떨어져 누른 키가 사라진다(#310)
export type FlowView = { readonly editable: boolean; readonly selection: Selection | null; readonly sizes?: BlockSizes }
export type BlockSizes = ReadonlyMap<string, { readonly width: number; readonly height: number }>

const VIEW_ONLY: FlowView = { editable: false, selection: null }

export type Flow = { nodes: ElementNode[]; edges: ConnectionEdge[] }

export function architectureToFlow(architecture: Architecture, view: FlowView = VIEW_ONLY): Flow {
  const byId = new Map(architecture.elements.map((element) => [element.id, element]))
  const { editable } = view
  const selection = editable ? view.selection : null
  const selectedIds = new Set(selectedElementIds(selection))
  // 여럿을 고른 동안에는 붙는 자리가 없다(SPEC-009)
  const connectable = editable && !hasManyElements(selection)

  const nodes = architecture.elements.map(
    (element): ElementNode => ({
      id: element.id,
      type: 'element',
      position: { x: element.x, y: element.y },
      measured: view.sizes?.get(element.id),
      data: {},
      draggable: editable,
      connectable,
      selectable: editable,
      selected: selectedIds.has(element.id),
      deletable: false,
      // 요소 블록이 이미 포커스를 받는다(tabIndex 0). React Flow 의 감싸개가 한 번 더 받지 않게
      focusable: false,
      // Shift 를 누른 채 블록 위에서 끌기 시작하면 네모가 아니라 그 블록의 것이다(SPEC-009). React Flow 는 nokey 안에서 네모를 시작하지 않는다
      className: 'nokey',
    }),
  )

  const places = servicePlacesOf(architecture)

  // 검사를 통과한 아키텍처만 받으므로 앞·뒤 요소는 늘 있다. 없으면 그리지 않는다
  const edges = architecture.connections.flatMap((connection): ConnectionEdge[] => {
    const from = byId.get(connection.from)
    const to = byId.get(connection.to)
    if (from === undefined || to === undefined) return []
    const [out, into] = facingSides(from, to)
    const mode = connectionMode(from.kind, to.kind)
    const selected = selection?.type === 'connection' && selection.id === connection.id
    return [
      {
        id: connection.id,
        type: 'connection',
        source: from.id,
        target: to.id,
        sourceHandle: `out-${out}`,
        targetHandle: `in-${into}`,
        data: { mode, service: places.get(connection.id) },
        // 선은 그림이라 이름으로 방식과 앞·뒤를 읽힌다. 조사가 이름의 받침에 따라 바뀌지 않게 "에서 … 까지"
        // 고른 선은 요소 블록처럼 이름 끝에 "고름"
        ariaLabel: `${MODE_LABELS[mode]}: ${from.name}에서 ${to.name}까지${selected ? ', 고름' : ''}`,
        selectable: editable,
        selected,
        deletable: false,
        focusable: false,
      },
    ]
  })

  return { nodes, edges }
}

// 그리는 모양이 같은가: 요소의 id·종류·제품·이름·자리와 연결의 id·앞·뒤. 제품은 Service 이름표가 있고 없음을 가른다
// (EKS 와 Lambda, SPEC-010. 멈춘 동안 바꿔도 걸음을 기다리지 않고 붙고 사라진다). 트래픽·설정값·연결의 값은 보지 않는다.
// 같으면 캔버스가 React Flow 의 요소·연결을 새로 만들지 않는다(걸음마다 바뀌는 값으로 React Flow 가 다시 맞추지 않게)
export function sameLayout(a: Architecture, b: Architecture): boolean {
  if (a === b) return true
  if (a.elements.length !== b.elements.length || a.connections.length !== b.connections.length) return false
  const elementsSame = a.elements.every((element, index) => {
    const other = b.elements[index]
    return (
      element.id === other.id &&
      element.kind === other.kind &&
      element.product === other.product &&
      element.name === other.name &&
      element.x === other.x &&
      element.y === other.y
    )
  })
  return (
    elementsSame &&
    a.connections.every((connection, index) => {
      const other = b.connections[index]
      return connection.id === other.id && connection.from === other.from && connection.to === other.to
    })
  )
}

// Service 이름표가 붙는 연결마다의 자리. 클러스터 틀(frameRect.ts)도 같은 자리를 읽어 이름표까지 감싼다
export function servicePlacesOf(architecture: Pick<Architecture, 'elements' | 'connections'>): Map<string, ServicePlace> {
  return servicePlaces(inboundLines(architecture))
}

// Deployment 로 들어오는 연결들. Service 이름표의 자리를 같은 끝에 닿는 연결끼리 견줘 정한다
function inboundLines(architecture: Pick<Architecture, 'elements' | 'connections'>): InboundLine[] {
  const byId = new Map(architecture.elements.map((element) => [element.id, element]))
  return architecture.connections.flatMap((connection) => {
    const from = byId.get(connection.from)
    const to = byId.get(connection.to)
    if (from === undefined || to === undefined || !isDeployment(to)) return []
    const hasService = connectionMode(from.kind, to.kind) === 'call'
    return [{ id: connection.id, to: to.id, side: facingSides(from, to)[1], dx: to.x - from.x, dy: to.y - from.y, hasService }]
  })
}

// 두 요소를 잇는 선의 두 끝(캔버스 좌표). React Flow 가 그리지 않는 없어진 연결의 자리(SPEC-015 "바꾼 흔적")를 같은 규칙으로 구한다
export function connectionLineOf(from: SimElement, to: SimElement): Line {
  const [out, into] = facingSides(from, to)
  const [start, end] = [lineEndOf(from, out), lineEndOf(to, into)]
  return { x1: start.x, y1: start.y, x2: end.x, y2: end.y }
}

// 두 요소가 놓인 방향에서 마주 보는 면: 가로로 더 떨어졌으면 옆면끼리, 세로로 더 떨어졌으면 위·아래끼리
function facingSides(from: SimElement, to: SimElement): [Side, Side] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['right', 'left'] : ['left', 'right']
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom']
}
