import {
  Background,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type AriaLabelConfig,
  type FitViewOptions,
} from '@xyflow/react'
import '@xyflow/react/dist/base.css'
import { useId, useMemo, type ReactNode } from 'react'
import type { Architecture } from '../sim/architecture'
import type { SimLoop } from '../loop/simLoop'
import { DotContext } from '../dots/DotContext'
import { useDotDriver, type DotSources } from '../dots/useDotDriver'
import { BlockContext } from './BlockContext'
import { createBlockStore, type BlockStore } from './blockStore'
import { ConnectionArrow, ConnectionEdge } from './ConnectionEdge'
import { ElementNode } from './ElementNode'
import { architectureToFlow } from './toFlow'
import { TipContext, type TipLink } from '../tip/TipContext'
import { TipLayer } from '../tip/TipLayer'
import { createTipController } from '../tip/tipController'
import { createTipStore } from '../tip/tipStore'
import './Canvas.css'

const NODE_TYPES = { element: ElementNode }
const EDGE_TYPES = { connection: ConnectionEdge }

// 확대의 끝. 0.25 는 폭 390 화면에도 기준 예시(가로 약 900)가 다 들어오고 요소 30개 아키텍처도 한 화면에 담기는 값,
// 2 는 블록 안 글자(12px 안팎)가 본문 글자보다 커지는 데서 멈추는 값
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 2

// 전체 보기: 모든 요소가 들어오게 맞추되 설계한 크기(1배)보다 키우지 않는다.
// 둘레 여백은 블록 위 배지와 아래 이름표(요소 크기에 들어가지 않는다)가 잘리지 않을 만큼
const FIT_VIEW: FitViewOptions = { padding: '48px', maxZoom: 1 }

// 바닥 점 격자의 간격과 점 크기(시안 라 그대로). 색은 CSS 가 토큰으로 준다
const GRID_GAP = 20
const GRID_DOT = 1

// React Flow 가 보조 기술에 주는 설명(기본은 영어로 "엔터로 골라 화살표로 옮기고 지운다")을 이 캔버스에 맞게 바꾼다
const ARIA_LABELS: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default': '보기만 하는 캔버스다. 요소를 옮기거나 고르거나 지울 수 없다',
  'node.a11yDescription.keyboardDisabled': '보기만 하는 캔버스다. 요소를 옮기거나 고르거나 지울 수 없다',
  'edge.a11yDescription.default': '보기만 하는 캔버스다. 연결을 고르거나 지울 수 없다',
}

type CanvasProps = {
  architecture: Architecture
  loop: SimLoop
  // 흐르는 점의 프레임·동작 줄이기. 기본은 브라우저(테스트는 손으로 넘긴다)
  dotSources?: DotSources
}

// 캔버스: 아키텍처를 요소 블록과 연결 선으로 그린다. 밀기·확대만 되고 옮기기·잇기·고르기·지우기는 꺼져 있다(SPEC-002)
// 블록 값은 계산 고리(loop)에서 요소마다 따로 읽는다(BlockContext). 캔버스 자체는 걸음마다 다시 그리지 않는다
// 흐르는 점은 연결 선마다 붙고(ConnectionDots) 점을 그리는 쪽(dots)이 프레임마다 원을 고친다
export function Canvas({ architecture, loop, dotSources }: CanvasProps) {
  const { nodes, edges } = useMemo(() => architectureToFlow(architecture), [architecture])
  const blocks = useMemo(() => createBlockStore(loop), [loop])
  // 올리면 뜨는 정보(#28): 대상·자리(tips)와 떠 있는 요소의 내용(tipValues). 층은 React Flow 밖에 그린다
  const tips = useMemo(() => createTipController(), [])
  const tipValues = useMemo(() => createTipStore(loop, blocks), [loop, blocks])
  const tipId = useId()
  const tipLink = useMemo(() => ({ tips, tipId }), [tips, tipId])
  const dots = useDotDriver(loop, dotSources)

  return (
    <section className="canvas" aria-label="캔버스">
      <ElementContexts blocks={blocks} tipLink={tipLink}>
        <DotContext value={dots}>
        <ReactFlowProvider>
          <ConnectionArrow />
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            deleteKeyCode={null}
            selectionKeyCode={null}
            multiSelectionKeyCode={null}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            fitView
            fitViewOptions={FIT_VIEW}
            ariaLabelConfig={ARIA_LABELS}
            onMoveStart={tips.viewportMoved}
          >
            <Background gap={GRID_GAP} size={GRID_DOT} />
            <Panel position="bottom-left">
              <FitViewButton />
            </Panel>
          </ReactFlow>
        </ReactFlowProvider>
        </DotContext>
      </ElementContexts>
      <TipLayer tips={tips} store={tipValues} id={tipId} />
    </section>
  )
}

function FitViewButton() {
  const { fitView } = useReactFlow()
  return (
    <button type="button" className="canvas-button" onClick={() => void fitView(FIT_VIEW)}>
      전체 보기
    </button>
  )
}

// 요소 모양(ElementNode)이 읽는 문맥 둘: 블록 값과 올리면 뜨는 정보
function ElementContexts({ blocks, tipLink, children }: { blocks: BlockStore; tipLink: TipLink; children: ReactNode }) {
  return (
    <BlockContext value={blocks}>
      <TipContext value={tipLink}>{children}</TipContext>
    </BlockContext>
  )
}
