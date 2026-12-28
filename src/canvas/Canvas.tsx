import {
  Background,
  EdgeLabelRenderer,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useNodesStore,
  useReactFlow,
  useViewportStore,
  type AriaLabelConfig,
  type EdgeMouseHandler,
  type NodeMouseHandler,
  type OnNodeDrag,
  type OnNodesChange,
  type Rect,
  type Viewport,
} from '@xyflow/react'
import '@xyflow/react/dist/base.css'
import { useCallback, useContext, useEffect, useEffectEvent, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react'
import { type Architecture, type Kind, type RegionCode, type SimElement } from '../sim/architecture'
import { regionLabelOf } from '../sim/regions'
import { RegionCopy } from '../region/RegionCopy'
import type { SimLoop } from '../loop/simLoop'
import { DotContext } from '../dots/DotContext'
import { useDotDriver, type DotSources } from '../dots/useDotDriver'
import { BlockContext } from './BlockContext'
import { createBlockStore, type BlockStore } from './blockStore'
import { LiveDiagramFrames } from './LiveDiagramFrames'
import { regionFramesOf } from '../frames/diagramRects'
import { dragPreviewOf, type Dragged } from './dragPreview'
import { blockBoxOf, unionOf } from '../frames/frameRect'
import { LandingSpots } from './LandingSpots'
import { createRoadStore } from './roadStore'
import { RoadContext } from './RoadContext'
import { GoneRoads, TraceLabels } from './RoadTrace'
import { NO_TRACE_STORE, TraceContext } from './TraceContext'
import type { TraceReader } from './traceStore'
import { InsertContext } from './InsertContext'
import { InsertHint } from './InsertHint'
import { useInserting, type Inserting } from './useInserting'
import { ConnectContext, type ConnectSession } from './ConnectContext'
import { ConnectingOverlay } from './ConnectingOverlay'
import { ConnectingFlowLine, ConnectionArrow, ConnectionEdge } from './ConnectionEdge'
import { ElementNode } from './ElementNode'
import { inPlusMenu } from './inPlusMenu'
import { CanvasButtons } from './CanvasButtons'
import { CanvasEmpty } from './CanvasEmpty'
import { EditContext, SelectedIdsContext, type EditActions } from './EditContext'
import { createFocusRequest, FocusRequestContext, type FocusRequest } from './focusRequest'
import { cardColumn, CoverContext, innerArea, innerAreaOf, pieceSizesOf, type Cover } from './innerArea'
import { blockSpotAround, isInside, type CanvasPlacement, type Size } from './placement'
import { SelectBox } from './SelectBox'
import { addElements, elementsSelection, onlyElementId, selectedElementIds, withLead, type Selection } from './selection'
import type { BlockSizes, ConnectionEdge as ConnectionEdgeType, ElementNode as ElementNodeType } from './toFlow'
import { useConnecting } from './useConnecting'
import { useFlow } from './useFlow'
import { LiveClusterFrame } from './LiveClusterFrame'
import { boundsWithFrame, fitViewport, FRAMED_PADDING, initialViewport, MAX_ZOOM, MIN_ZOOM, revealViewport, uncoverViewport } from './viewport'
import { TipContext, type TipLink } from '../tip/TipContext'
import { edgesOf, type TipAnchor } from '../tip/placeTip'
import { TipLayer } from '../tip/TipLayer'
import { createTipController, type TipController } from '../tip/tipController'
import { createTipStore } from '../tip/tipStore'
import { GRID, snap } from '../edit/fit'
import type { Spot } from '../edit/footprint'
import { wordTips } from '../tip/useWordTip'
import { lengthOf } from '../styles/lengthOf'
import './Canvas.css'

const NODE_TYPES = { element: ElementNode }
const EDGE_TYPES = { connection: ConnectionEdge }

// 바닥 점 격자의 간격과 점 크기(시안 라 그대로). 간격은 옮기는 격자(20px)와 같다. 색은 CSS 가 토큰으로 준다
const GRID_GAP = GRID
const GRID_DOT = 1
const NO_SIZES: BlockSizes = new Map()
const SNAP_GRID: [number, number] = [GRID, GRID]

// React Flow 가 보조 기술에 주는 설명(기본은 영어로 "엔터로 골라 화살표로 옮기고 지운다")을 이 캔버스에 맞게 바꾼다
const VIEW_ARIA_LABELS: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default': '보기만 하는 캔버스다. 요소를 옮기거나 고르거나 지울 수 없다',
  'node.a11yDescription.keyboardDisabled': '보기만 하는 캔버스다. 요소를 옮기거나 고르거나 지울 수 없다',
  'edge.a11yDescription.default': '보기만 하는 캔버스다. 연결을 고르거나 지울 수 없다',
}
const EDIT_ARIA_LABELS: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default': 'Enter 로 요소를 고르고 Shift + Enter 로 더하고 뺀다. 고른 요소는 화살표 키로 20px 씩 옮긴다',
  'node.a11yDescription.keyboardDisabled': 'Enter 로 요소를 고르고 Shift + Enter 로 더하고 뺀다. 고른 요소는 화살표 키로 20px 씩 옮긴다',
  'edge.a11yDescription.default': '연결 선을 누르면 고른다',
}

type CanvasProps = {
  architecture: Architecture
  loop: SimLoop
  // 바꾼 흔적(SPEC-015). 고치는 것을 아는 앱이 만들어 준다
  traces?: TraceReader
  // 흐르는 점의 프레임·동작 줄이기. 기본은 브라우저(테스트는 손으로 넘긴다)
  dotSources?: DotSources
  // 고치는 처리기(넓은 화면, SPEC-003). 없으면 보기만 하는 캔버스(좁은 화면, SPEC-002): 옮기기·고르기가 꺼진다
  editActions?: EditActions | null
  selection?: Selection | null
  // 캔버스를 가리는 것(SPEC-014 "가려지지 않게"). 넓은 화면은 조각과 펼친 그래프, 좁은 화면은 없다
  cover?: Cover
  // 그 리전(id)의 클러스터 안으로 들어간다(SPEC-017). 없으면(좁은 화면) 틀의 머리에 단추가 없다
  onEnterCluster?(region: string): void
  // 그 리전(id)을 이 코드로 복제한다(SPEC-018). 없으면(좁은 화면) 이름표 곁에 단추가 없다
  onCopyRegion?(region: string, code: RegionCode): void
  // 안쪽 화면에 덮였는가(SPEC-017). 자리 · 배율 · 고른 것을 잃지 않게 그대로 두되 누르거나 읽히지 않는다
  covered?: boolean
  // "전체 보기" 옆의 정리 단추(SPEC-016). 넓은 화면은 화면 틀이 같은 단추를 띄우므로 좁은 화면에서만 받는다
  onTidy?(): void
  // "전체 보기" 옆의 알아보기 단추(SPEC-011). 놓기 줄이 없는 좁은 화면에서만 받는다. 없으면 단추가 없다
  onShowLearn?(): void
  onSwitchLanguage?(): void // 좁은 화면의 언어 단추(SPEC-021)
  // 앱이 캔버스에 묻고 시키는 길: 놓을 자리, 포커스, 보이는 자리(placement.ts)
  ref?: Ref<CanvasPlacement>
  // 캔버스 위에 뜨는 앱의 층(알림 한 줄, SPEC-004). 캔버스(position: relative) 안, React Flow 밖에 그린다
  children?: ReactNode
}

// 캔버스: 아키텍처를 요소 블록과 연결 선으로 그린다. 밀기·확대는 늘 되고, 고치는 처리기를 받으면 블록을 끌어 옮기고(20px 격자)
// 블록·연결 선을 누르면 고르며(Shift 를 누르면 더하고 빼고, 빈 곳에서 Shift + 끌기는 네모로 고르기, SPEC-009), 붙는 자리에서 끌어 다른 블록에 놓으면 잇는다(useConnecting). React Flow 의 지우기는 꺼 두고
// 지우기는 앱이 명령으로 한다(패널의 "지우기"·Delete 키, #62). 지운 뒤 포커스를 받도록 캔버스는 tabIndex -1 이다(탭 순서에는 없다).
// React Flow 는 통제 모드다: 넘기는 nodes·edges 는 아키텍처와 고른 것에서만 나오고, React Flow 의 자리 바뀜과
// 누르기·네모는 처리기로 넘겨 앱이 명령과 고른 것으로 바꾼다. React Flow 안의 상태를 기준으로 삼지 않는다(ADR 001)
// 블록 값은 계산 고리(loop)에서 요소마다 따로 읽는다(BlockContext). 캔버스 자체는 걸음마다 다시 그리지 않는다
// 흐르는 점은 연결 선마다 붙고(ConnectionDots) 점을 그리는 쪽(dots)이 프레임마다 원을 고친다. 선의 굵기는 연결마다 따로 읽는다(RoadContext)
export function Canvas({ architecture, loop, traces = NO_TRACE_STORE, dotSources, editActions = null, selection = null, cover = 'none', onEnterCluster, onCopyRegion, covered = false, onTidy, onShowLearn, onSwitchLanguage, ref, children }: CanvasProps) {
  const editable = editActions !== null
  // 네모를 그리는 동안 걸친 요소. 블록에는 고른 것처럼 보이지만 고른 것은 놓을 때 바뀐다(그동안 패널·그래프는 그대로다)
  const [boxed, setBoxed] = useState<readonly string[] | null>(null)
  const shown = useMemo(() => (boxed === null ? selection : addElements(selection, boxed)), [selection, boxed])
  // React Flow 가 잰 블록의 크기. 요소를 새로 만들어 넘길 때(고르기 · 옮기기) 같이 실어, 다시 재는 동안 블록이 숨지 않게 한다(toFlow 의 sizes)
  const [sizes, setSizes] = useState<BlockSizes>(NO_SIZES)
  const { nodes, edges, layout } = useFlow(architecture, editable, shown, sizes)
  // 끌고 있는 것과, 놓으면 들 틀 · 옮겨질 자리(SPEC-016)
  const [dragged, setDragged] = useState<Dragged | null>(null)
  const preview = useMemo(() => dragPreviewOf(layout, dragged), [layout, dragged])
  // 리전마다의 클러스터 틀(SPEC-010)과 구성도의 틀(SPEC-016). 옮기는 동안 자리를 따라 커지고 줄어들고, 다른 리전 위에서는 놓으면 들 리전의 틀이 끌고 있는 것을 품는다(SPEC-018).
  // 자리·이름·연결이 그대로면 다시 구하지 않는다
  const framed = preview.layout
  const regionFrames = useMemo(() => regionFramesOf(framed), [framed])
  // 리전의 코드는 자리와 상관없이 바뀌므로 지금 아키텍처에서 읽는다
  const drawnRegions = regionFrames.flatMap((drawn) => {
    const region = architecture.regions.find(({ id }) => id === drawn.region)
    return region ? [{ ...drawn, region, regionName: regionLabelOf(architecture, region.id) }] : []
  })
  // 리전마다 가장 바깥의 틀과 모든 블록을 배지 · 이름표까지 감싼 네모. 전체 보기와 처음 자리가 이것에 맞춘다
  const frame = useMemo(() => (layout.elements.length === 0 ? null : unionOf([...layout.elements.map(blockBoxOf), ...regionFrames.flatMap(({ frames }) => frames.slice(0, 1)).map(({ rect }) => rect)])), [layout, regionFrames])
  const blocks = useMemo(() => createBlockStore(loop), [loop])
  const roads = useMemo(() => createRoadStore(loop), [loop])
  // 올리면 뜨는 정보(#28): 대상·자리(tips)와 떠 있는 요소의 내용(tipValues). 층은 React Flow 밖에 그린다
  const tips = useMemo(() => createTipController(), [])
  const tipValues = useMemo(() => createTipStore(loop, blocks), [loop, blocks])
  const tipId = useId()
  const tipLink = useMemo(() => ({ tips, tipId }), [tips, tipId])
  const dots = useDotDriver(loop, dotSources)
  const section = useRef<HTMLElement>(null)
  const inserting = useInserting(loop, section)
  const handlers = useMemo(() => (editActions ? flowHandlers(editActions, inserting, (measured) => setSizes((current) => new Map([...current, ...measured]))) : null), [editActions, inserting])
  const connecting = useConnecting(architecture, editActions, tips)
  // 키보드로 만든 새 요소(＋ 판 #60, 숫자 키 #185, 복제 #187)에 포커스를 넘기는 길
  const focusRequest = useMemo(() => createFocusRequest(), [])
  const homesIn = (regionId: string) => preview.homes.filter(({ region }) => region === regionId).map(({ kind }) => kind)
  // 블록을 끄는 동안에는 고른 블록이 카드에 가려져도 캔버스를 밀지 않는다(포인터 밑에서 달아난다). 놓은 뒤에 민다
  const [dragging, setDragging] = useState(false)
  const pickedId = onlyElementId(selection)
  const picked = architecture.elements.find(({ id }) => id === pickedId) ?? null

  function tipBound(): TipAnchor {
    if (cover === 'none' || section.current === null) return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }
    return edgesOf(innerAreaOf(section.current, cover, { withCard: selection !== null }))
  }

  return (
    <section ref={section} className="canvas" aria-label="캔버스" tabIndex={-1} inert={covered} onPointerDownCapture={(event) => inserting.pressed(event.clientX, event.clientY)} onPointerMoveCapture={(event) => tips.pointerSeen(event.clientX, event.clientY)}>
      <ElementContexts blocks={blocks} tipLink={tipLink} editActions={editActions} selectedIds={selectedElementIds(selection)} connecting={connecting.session}>
        <DotContext value={dots}>
        <RoadContext value={roads}>
        <TraceContext value={traces}>
        <InsertContext value={inserting.store}>
        <FocusRequestContext value={focusRequest}>
        <CoverContext value={cover}>
        <ReactFlowProvider>
          <ConnectionArrow />
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            nodesDraggable={editable}
            nodesConnectable={editable}
            // 잇기는 붙는 자리에서 끌어서만(누르기로 시작하지 않는다). 놓는 곳은 포인터 아래의 블록뿐이다(가까운 곳에 끌려 붙지 않는다)
            connectOnClick={false}
            connectionRadius={0}
            connectionLineComponent={ConnectingFlowLine}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={editable}
            snapToGrid={editable}
            snapGrid={SNAP_GRID}
            deleteKeyCode={null}
            // Shift + 빈 곳에서 끌기: 걸친 요소를 고르는 네모(SelectBox). Shift + 누르기는 우리 처리기(onNodeClick)가 받는다
            selectionKeyCode={editable ? 'Shift' : null}
            multiSelectionKeyCode={null}
            // Space 는 멈춤이다(SPEC-009). 누른 채 끌어 미는 React Flow 의 것은 끈다
            panActivationKeyCode={null}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            ariaLabelConfig={editable ? EDIT_ARIA_LABELS : VIEW_ARIA_LABELS}
            onMoveStart={tips.viewportMoved}
            onMove={wordTips.viewportMoved} // 틀의 글자(FrameWord)가 옮겨 간다. 시작에 닫으면 터치로 누른 것이 바로 닫힌다
            onNodesChange={handlers?.onNodesChange}
            onNodeClick={handlers?.onNodeClick}
            onEdgeClick={handlers?.onEdgeClick}
            onPaneClick={handlers?.onPaneClick}
            // 끄는 동안에는 올리면 뜨는 정보가 뜨지 않는다(SPEC-003)
            onNodeDragStart={(event, node, dragged) => {
              tips.dragStart()
              setDragging(true)
              setDragged({ ids: dragged.map(({ id }) => id), before: architecture })
              handlers?.onNodeDragStart(event, node, dragged)
            }}
            onNodeDragStop={() => {
              tips.dragEnd()
              setDragging(false)
              setDragged(null)
              handlers?.onNodeDragStop()
            }}
            onConnectStart={connecting.handlers?.onConnectStart}
            onConnectEnd={connecting.handlers?.onConnectEnd}
            onConnect={connecting.handlers?.onConnect}
            isValidConnection={connecting.handlers?.isValidConnection}
          >
            <Background gap={GRID_GAP} size={GRID_DOT} />
            {/* 뷰포트에 붙는 층(까닭은 LiveClusterFrame.tsx) */}
            <EdgeLabelRenderer>
              <GoneRoads />
              {drawnRegions.map(({ region, regionName, frames }) => (
                <LiveDiagramFrames
                  key={region.id}
                  loop={loop}
                  frames={frames}
                  region={region.id}
                  regionCode={region.code}
                  regionName={regionName}
                  homes={homesIn(region.id)}
                  selected={shown?.type === 'region' && shown.id === region.id}
                  onSelect={editActions ? () => editActions.select({ type: 'region', id: region.id }) : undefined}
                  copy={onCopyRegion && <RegionCopy inFrame code={region.code} used={architecture.regions.map(({ code }) => code)} onCopy={(code) => onCopyRegion(region.id, code)} />}
                />
              ))}
              <LandingSpots spots={preview.spots} />
              <TraceLabels architecture={layout} />
            </EdgeLabelRenderer>
            {drawnRegions.map(
              ({ region, regionName, cluster }) =>
                cluster && (
                  <LiveClusterFrame
                    key={region.id}
                    loop={loop}
                    rect={cluster}
                    region={region}
                    regionName={regionName}
                    pickedId={pickedId}
                    selected={shown?.type === 'cluster' && shown.region === region.id}
                    onSelect={editActions && (() => editActions.select({ type: 'cluster', region: region.id }))}
                    onEnter={onEnterCluster && (() => onEnterCluster(region.id))}
                  />
                ),
            )}
            <InitialView refit={!editable} frame={frame} />
            {editable && <UncoverPicked picked={dragging ? null : picked} section={section} />}
            <PlacementHandle ref={ref} frame={frame} section={section} focusRequest={focusRequest} tips={tips} inserting={inserting} onDragOver={setDragged} />
            {/* 넓은 화면의 "전체 보기"는 화면 틀이 캔버스 밖에 띄운다(WideFrame). 캔버스 안에 두면 조각에 가려진다 */}
            {!editable && (
              <Panel position="bottom-left">
                <CanvasTools frame={frame} section={section} onTidy={onTidy} onShowLearn={onShowLearn} onSwitchLanguage={onSwitchLanguage} />
              </Panel>
            )}
            {editable && <ConnectingOverlay onCancel={connecting.cancel} />}
            {editable && <InsertHint />}
            {editActions && <SelectBox onChange={setBoxed} onSelect={editActions.addElements} />}
          </ReactFlow>
        </ReactFlowProvider>
        </CoverContext>
        </FocusRequestContext>
        </InsertContext>
        </TraceContext>
        </RoadContext>
        </DotContext>
      </ElementContexts>
      {architecture.elements.length === 0 && <CanvasEmpty editable={editable} />}
      <TipLayer tips={tips} store={tipValues} id={tipId} getBound={tipBound} getOpened={openedPartBox} />
      {children}
    </section>
  )
}

// 조각에서 펼쳐 캔버스를 덮은 것의 네모. 높이가 내용에 달려 있어 토큰으로 구하지 못하고 그려진 것을 잰다. 한 번에 하나만 열린다(App 의 openedPart)
function openedPartBox(): TipAnchor | null {
  return document.querySelector('.sheet[data-place="traffic"], .cost-breakdown, .doc-menu')?.getBoundingClientRect() ?? null
}

// 처음 보이는 자리(viewport.ts): 요소의 크기를 잰 뒤 놓는다(React Flow 의 fitView 대신). 넓은 화면은 "전체 보기"와 같다(SPEC-014).
// 좁은 화면은 글자가 읽히지 않을 만큼 줄어야 하면 읽히는 배율에서 왼쪽(발생원)부터 보인다.
// 빈 문서는 맞출 것이 없어 열린 그대로가 처음 자리다. 미뤄 두면 첫 요소를 놓는 순간 화면이 움직인다(#357)
// refit(보기만 하는 좁은 화면)이면 캔버스의 크기가 바뀔 때(그래프 띠를 펼치고 접음) 다시 놓는다. 놓은 자리에서 사람이 밀거나 확대했으면
// 건드리지 않는다. 고칠 수 있는 화면은 처음 한 번뿐이다: 블록을 고르기만 해도 띠의 높이가 바뀌어 누른 블록이 포인터 밑에서 달아난다
function InitialView({ refit, frame }: { refit: boolean; frame: Rect | null }) {
  // 요소마다 잰 크기가 있는가. 좁은 화면은 바뀜 처리기 없는 통제 모드라 React Flow 의 useNodesInitialized 가 늘 false 다(잰 크기가 넘긴 nodes 에 실리지 않는다)
  const measured = useNodesStore(
    (state) => state.nodeLookup.size > 0 && [...state.nodeLookup.values()].every((node) => (node.measured.width ?? 0) > 0),
  )
  const width = useViewportStore((state) => state.width)
  const height = useViewportStore((state) => state.height)
  const { getNodes, getNodesBounds, getViewport, setViewport, viewportInitialized } = useReactFlow()
  const cover = useContext(CoverContext)
  const placed = useRef<Viewport | null>(null) // 마지막으로 놓은 자리

  // 요소를 잰 그 커밋에서 그리기 전에 놓는다(잠깐 1배·왼쪽 위로 보였다가 옮겨 가지 않게)
  useLayoutEffect(() => {
    // 밀기·확대(panZoom)가 준비되기 전에 놓으면 무시된다
    if (!viewportInitialized || width === 0 || height === 0) return
    if (frame === null) {
      placed.current ??= getViewport()
      return
    }
    if (!measured) return
    if (placed.current !== null && !(refit && isSameViewport(placed.current, getViewport()))) return
    // id 로 물어야 잰 크기(React Flow 안의 요소)로 범위를 구한다
    const bounds = boundsWithFrame(getNodesBounds(getNodes().map((node) => node.id)), frame)
    const area = innerArea({ width, height }, pieceSizesOf(getComputedStyle(document.documentElement)), cover)
    placed.current = cover === 'none' ? initialViewport(bounds, area) : fitViewport(bounds, area, FRAMED_PADDING)
    void setViewport(placed.current)
  }, [refit, frame, cover, viewportInitialized, measured, width, height, getNodes, getNodesBounds, getViewport, setViewport])

  return null
}

// 전체 보기: 모든 요소와 틀이 들어오게(SPEC-010 AC-20, SPEC-016). React Flow 의 fitView 는 요소만 알아 직접 놓는다. 요소가 없으면 그대로 둔다.
// 보이는 곳의 크기는 받은 캔버스(section)에서 바로 잰다: React Flow 가 가진 크기는 다음 프레임에야 바뀌어, 그래프 띠를 펼친 직후에 맞추면 펼치기 전의 높이로 놓인다
function useFitView(frame: Rect | null): (section: HTMLElement | null) => void {
  const { getNodes, getNodesBounds, setViewport } = useReactFlow()
  const cover = useContext(CoverContext)
  return useCallback((section) => {
    const ids = getNodes().map((node) => node.id)
    if (ids.length === 0 || section === null) return
    void setViewport(fitViewport(boundsWithFrame(getNodesBounds(ids), frame), innerAreaOf(section, cover), cover === 'none' ? undefined : FRAMED_PADDING))
  }, [frame, cover, getNodes, getNodesBounds, setViewport])
}

function isSameViewport(a: Viewport, b: Viewport): boolean {
  return a.x === b.x && a.y === b.y && a.zoom === b.zoom
}

// 고른 블록이 카드에 가려지면 카드 밖에 보이게 캔버스를 민다(SPEC-014 AC-11). 하나를 고르거나 끌어 놓은 때 한 번이고, 그 뒤에
// 사람이 밀거나 화살표로 옮긴 것은 따라가지 않는다. 풀어도 되돌아가지 않는다
function UncoverPicked({ picked, section }: { picked: SimElement | null; section: RefObject<HTMLElement | null> }) {
  const { getViewport, setViewport } = useReactFlow()
  const cover = useContext(CoverContext)
  const uncover = useEffectEvent(() => {
    if (picked === null || section.current === null) return
    const sizes = pieceSizesOf(getComputedStyle(section.current))
    const next = uncoverViewport(picked, getViewport(), cardColumn(innerAreaOf(section.current, cover), sizes), innerAreaOf(section.current, cover, { withCard: true }))
    if (next) void setViewport(next)
  })
  const id = picked?.id ?? null
  useEffect(() => {
    if (id !== null) uncover()
  }, [id])

  return null
}

type PlacementHandleProps = {
  ref?: Ref<CanvasPlacement>
  frame: Rect | null
  section: RefObject<HTMLElement | null>
  focusRequest: FocusRequest
  tips: TipController
  inserting: Inserting
  onDragOver(dragged: Dragged | null): void // 놓기 줄에서 끌고 있는 것의 자리(격자마다). 캔버스 밖이거나 끝났으면 null
}

// 캔버스가 앱에 내주는 길(placement.ts): 놓기 줄이 놓을 자리, 포커스, 전체 보기, 새 요소 따라가기. 화면 좌표 → 캔버스 좌표(screenToFlowPosition)는 여기 안에서만 구한다.
// 끝에 다시 맞추지 않는다(격자는 놓기 명령이 블록 왼쪽 위에 맞춘다). 블록 크기는 토큰(--block-w·--block-h)에서 읽는다
function PlacementHandle({ ref, frame, section, focusRequest, tips, inserting, onDragOver }: PlacementHandleProps) {
  const { screenToFlowPosition, getViewport, setViewport } = useReactFlow()
  const fitView = useFitView(frame)
  const cover = useContext(CoverContext)

  useImperativeHandle(ref, () => {
    let over: { readonly kind: Kind; readonly spot: Spot } | null = null
    function showOver(next: typeof over): void {
      if (next?.kind === over?.kind && next?.spot.x === over?.spot.x && next?.spot.y === over?.spot.y) return
      over = next
      onDragOver(next)
    }
    // 그 리전의 클러스터 틀(빈 글자) 또는 그 안의 것
    function clusterPart(region: string, inside: string): HTMLElement | null {
      return section.current?.querySelector<HTMLElement>(`.cluster-frame[data-region="${CSS.escape(region)}"] ${inside}`) ?? null
    }
    function regionLabel(region: string): HTMLElement | null {
      return section.current?.querySelector<HTMLElement>(`.diagram-frame[data-region="${CSS.escape(region)}"] > .frame-word`) ?? null
    }
    // 고른 틀의 단추: 클러스터 틀의 머리, 리전의 이름표. 틀을 고른 것이 아니면 null
    function frameButton(selection: Selection): HTMLElement | null {
      if (selection.type === 'cluster') return clusterPart(selection.region, 'button.cluster-frame-head')
      return selection.type === 'region' ? regionLabel(selection.id) : null
    }
    function spotAt(element: HTMLElement, x: number, y: number) {
      return blockSpotAround(screenToFlowPosition({ x, y }, { snapToGrid: false }), blockSize(element))
    }
    return {
      centerSpot() {
        const element = section.current
        if (!element) return null
        const { left, top } = element.getBoundingClientRect()
        const { x, y, width, height } = innerAreaOf(element, cover)
        return spotAt(element, left + x + width / 2, top + y + height / 2)
      },
      dropPlace(kind, x, y) {
        const element = section.current
        if (!element || !isInside(element.getBoundingClientRect(), x, y) || isCovered(element, x, y)) return null
        const connection = inserting.connectionAt({ kind }, x, y)
        return connection === null ? { spot: spotAt(element, x, y) } : { connection }
      },
      dragStart: tips.dragStart,
      dragOver(kind, x, y) {
        const element = section.current
        if (element === null) return false
        const isOver = isInside(element.getBoundingClientRect(), x, y) && !isCovered(element, x, y)
        const spot = isOver ? spotAt(element, x, y) : null
        showOver(spot && { kind, spot: { x: snap(spot.x), y: snap(spot.y) } })
        return inserting.hover({ kind }, x, y, blockSize(element))
      },
      dragEnd() {
        showOver(null)
        inserting.clear()
        tips.dragEnd()
      },
      focus() {
        section.current?.focus()
      },
      focusElement: focusRequest.request,
      focusSelection(selection) {
        const elementId = onlyElementId(selection)
        if (elementId !== null) focusRequest.request(elementId)
        else wordTips.quietly(() => (frameButton(selection) ?? section.current)?.focus())
      },
      focusPicked(selection) {
        const elementId = onlyElementId(selection)
        const block = elementId === null ? null : section.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(elementId)}"] .element-block`)
        tips.quietly(() => (block ?? frameButton(selection))?.focus())
      },
      clusterBox: (region) => clusterPart(region, '')?.getBoundingClientRect() ?? null,
      focusEnter: (region) => clusterPart(region, '.cluster-frame-enter')?.focus(),
      focusRegion: (region) => wordTips.quietly(() => regionLabel(region)?.focus()),
      fitView: () => fitView(section.current),
      reveal(spots) {
        const element = section.current
        const next = element && revealViewport(spots, getViewport(), innerAreaOf(element, cover, { withCard: true }))
        if (next) void setViewport(next)
      },
    }
  }, [screenToFlowPosition, fitView, cover, getViewport, setViewport, section, focusRequest, tips, inserting, onDragOver])

  return null
}

// 그 점에서 캔버스가 위에 뜬 것(조각 · 카드, SPEC-014)에 가려져 있는가
function isCovered(element: HTMLElement, x: number, y: number): boolean {
  const top = document.elementFromPoint(x, y)
  return top !== null && !element.contains(top)
}

function blockSize(element: HTMLElement): Size {
  const style = getComputedStyle(element)
  return { width: lengthOf(style, '--block-w'), height: lengthOf(style, '--block-h') }
}

type CanvasToolsProps = { frame: Rect | null; section: RefObject<HTMLElement | null>; onTidy?(): void; onShowLearn?(): void; onSwitchLanguage?(): void }

function CanvasTools({ frame, section, onTidy, onShowLearn, onSwitchLanguage }: CanvasToolsProps) {
  const fitView = useFitView(frame)
  return <CanvasButtons onFitView={() => fitView(section.current)} onTidy={onTidy} onShowLearn={onShowLearn} onSwitchLanguage={onSwitchLanguage} />
}

type FlowHandlers = {
  onNodesChange: OnNodesChange<ElementNodeType>
  onNodeClick: NodeMouseHandler<ElementNodeType>
  onNodeDragStart: OnNodeDrag<ElementNodeType>
  onNodeDragStop(): void
  onEdgeClick: EdgeMouseHandler<ConnectionEdgeType>
  onPaneClick(): void
}

// React Flow 의 일 → 고치는 처리기. 자리 바뀜은 옮기기(끄는 동안 묶음, 놓으면 dragging 이 false 로 와서 한 단계로 닫는다).
// 여럿을 끌면 한 번에 블록마다의 바뀜이 오므로 모아서 한 번 옮긴다(SPEC-009). 끄는 블록의 자리만 쓰고 나머지는 명령이 같은 차이로 옮긴다.
// 누르기는 고른 것. 고르기 바뀜(select)은 받지 않는다: 이미 고른 블록을 누르면 오지 않아 "그 하나만"이 되지 않는다.
// 놓은 자리에서 틀이 어긋나면 맞는 자리로 옮긴다(SPEC-016). 이어진 것이 없는 블록 하나를 끌면 놓은 자리의 연결에 끼운다(SPEC-015). 옮긴 것과 한 단계가 되게 묶음을 닫기 전에 한다.
// 크기 잼(dimensions)은 적어 두었다가 다음에 넘기는 요소에 싣는다(onMeasured). 나머지 바뀜은 React Flow 안에서 끝난다
function flowHandlers(actions: EditActions, inserting: Inserting, onMeasured: (sizes: BlockSizes) => void): FlowHandlers {
  let grabbed: string | null = null // 끌기를 시작한 블록
  let held: readonly string[] = [] // 같이 끌리는 블록들
  // 놓음. 자리가 바뀌었으면 마지막 바뀜에서, 제자리에 놓았으면 끌기의 끝(onNodeDragStop)에서 온다
  function finishDrag(): void {
    const dropped = inserting.drop()
    if (dropped) actions.insertMoved(dropped.id, dropped.connection)
    else if (held.length > 0) actions.land(held)
    held = []
    actions.settle()
  }
  return {
    onNodesChange(changes) {
      const measured = [...changes].flatMap((change) => (change.type === 'dimensions' && change.dimensions ? [[change.id, change.dimensions] as const] : []))
      if (measured.length > 0) onMeasured(new Map(measured))
      const moves = [...changes].filter((change) => change.type === 'position')
      const lead = moves.find(({ id }) => id === grabbed) ?? moves[0]
      if (lead === undefined) return
      if (lead.position) actions.moveTo(withLead(moves.map(({ id }) => id), lead.id), lead.position.x, lead.position.y)
      if (lead.dragging !== true) finishDrag()
    },
    onNodeClick(event, { id }) {
      // ＋ 판에서 고르면 새 요소가 고른 상태가 된다. 같은 누르기로 이 블록을 다시 고르지 않는다
      if (inPlusMenu(event)) return
      if (event.shiftKey) actions.toggleElement(id)
      else actions.select(elementsSelection([id]))
    },
    // 고르지 않은 블록을 끌면 그 하나를 고른다. Shift 를 누른 채면 더하고 빼는 것은 누르기의 몫이다
    // (조금 흔들린 누르기도 끌기로 시작해, 여기서 고르면 이어지는 누르기가 도로 뺀다)
    onNodeDragStart(event, { id, selected }, dragged) {
      actions.settle() // 화살표로 옮기던 묶음에 이어지지 않게. 돌아갈 자리는 끌기 바로 앞이다
      grabbed = id
      held = withLead(dragged.map((node) => node.id), id) // 끄는 블록이 격자의 기준이다
      if (dragged.length === 1) inserting.grab(id)
      if (!selected && !event.shiftKey) actions.select(elementsSelection([id]))
    },
    onNodeDragStop: finishDrag,
    onEdgeClick(_event, { id }) {
      actions.select({ type: 'connection', id })
    },
    onPaneClick() {
      actions.select(null)
    },
  }
}

type ElementContextsProps = {
  blocks: BlockStore
  tipLink: TipLink
  editActions: EditActions | null
  selectedIds: readonly string[]
  connecting: ConnectSession | null
  children: ReactNode
}

// 요소 모양(ElementNode)이 읽는 문맥 다섯: 블록 값, 올리면 뜨는 정보, 고치는 처리기(좁은 화면은 null), 고른 요소들, 잇는 중(아니면 null)
function ElementContexts({ blocks, tipLink, editActions, selectedIds, connecting, children }: ElementContextsProps) {
  return (
    <BlockContext value={blocks}>
      <TipContext value={tipLink}>
        <EditContext value={editActions}>
          <SelectedIdsContext value={selectedIds}>
            <ConnectContext value={connecting}>{children}</ConnectContext>
          </SelectedIdsContext>
        </EditContext>
      </TipContext>
    </BlockContext>
  )
}
