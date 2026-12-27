import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState, type PointerEvent, type Ref } from 'react'
import { createPortal } from 'react-dom'
import type { Viewport } from '@xyflow/react'
import { innerAreaOf, type Cover } from '../canvas/innerArea'
import type { Spot } from '../canvas/placement'
import { fitViewport, followFingers, shifted, wheelFactor, zoomAround } from '../canvas/viewport'
import { PodTip } from '../cluster/PodTip'
import { layerDuration, moveLayer } from '../layout/layerMotion'
import { DRAG_THRESHOLD } from '../palette/paletteDrag'
import { InsideCluster } from './InsideCluster'
import type { InsidePick } from './insidePick'
import { placeInside } from './insidePlace'
import { FIT_GAP } from './insideSize'
import { pickAt, spotAt, tipAt, type HoverSpot } from './insideTarget'
import type { InsideData } from './insideView'
import './InsideStage.css'

// 앱이 안쪽 화면에 시키는 것
export type InsideHandle = {
  focus(): void // 포커스를 그림에
  fitView(): void // "전체 보기"
}

export type InsideStageProps = {
  data: InsideData
  pickedNode: number | null // 고른 노드의 번호
  onPick(pick: InsidePick): void // 그림에서 누른 것. 빈 곳이면 클러스터다
  cover: Cover // 창을 가리는 조각. 카드는 안에서 늘 떠 있어 따로 받지 않는다
  leaving: boolean // 나오는 중: 층은 이미 바깥이고, 그림만 클러스터 틀로 줄어드는 동안 남아 있다
  frameBox(): DOMRect | null // 바깥 캔버스에서 클러스터 틀이 화면에 있는 네모
  onLeft(): void // 다 줄어들었다. 받는 쪽이 이 화면을 치운다
  ref?: Ref<InsideHandle>
}

// 안쪽 화면(SPEC-017): 바깥 캔버스를 덮고 클러스터의 안을 그린다. 들어올 때마다 새로 세운다(그림이 처음 본 것은 움직이지 않는다, settled.ts).
// 밀기(끌기) · 확대(휠, 두 손가락) · 고르기(누르기)와 "전체 보기". 보는 자리는 사람이 정한 대로 둔다: 노드나 떠 있는 파드가 늘어 그림이 커져도 저절로 맞추지 않는다
export function InsideStage({ data, pickedNode, onPick, cover, leaving, frameBox, onLeft, ref }: InsideStageProps) {
  const stage = useRef<HTMLDivElement>(null)
  const picture = useRef<SVGSVGElement>(null)
  const fitted = (): Viewport => fitViewport(placeInside(data.cluster).bounds, innerAreaOf(document.documentElement, cover, { withCard: true }), FIT_GAP)
  const [viewport, setViewport] = useState(fitted)

  useImperativeHandle(ref, () => ({ focus: () => picture.current?.focus({ preventScroll: true }), fitView: () => setViewport(fitted()) }))
  const [hover, setHover] = useState<Hover | null>(null)
  const closeTip = useCallback(() => setHover(null), [])
  const tip = hover === null ? undefined : tipAt(data.cluster, hover.spot)
  const drag = useDrag({
    onChange: setViewport,
    onPress: (target) => onPick(pickAt(target)),
    onHover(event) {
      const spot = event === null ? null : spotAt(event.target)
      setHover(event === null || spot === null ? null : { spot, x: event.clientX, y: event.clientY })
    },
  })
  const zoomBy = useCallback((change: (current: Viewport) => Viewport) => {
    setHover(null) // 포인터 아래의 것이 밀려난다
    setViewport(change)
  }, [])
  useWheelZoom(stage, zoomBy)

  const move = useEffectEvent((direction: 'grow' | 'shrink') => {
    const box = frameBox()
    const duration = layerDuration()
    if (stage.current === null || box === null || duration === 0) return
    return moveLayer(stage.current, { box, duration, direction, onFinish: direction === 'shrink' ? onLeft : undefined })
  })
  useLayoutEffect(() => move(leaving ? 'shrink' : 'grow'), [leaving])

  const { x, y, zoom } = viewport
  return (
    <div ref={stage} className="inside-stage" inert={leaving} {...drag}>
      <div className="inside-world" style={{ transform: `translate(${x}px, ${y}px) scale(${zoom})` }}>
        <InsideCluster ref={picture} data={data} pickedNode={pickedNode} />
      </div>
      {/* 바닥은 조각과 카드보다 아래에 쌓인다. 뜨는 정보가 그 밑으로 들어가지 않게 body 에 그린다 */}
      {hover !== null && tip !== undefined && createPortal(<PodTip text={tip} x={hover.x} y={hover.y} onClose={closeTip} />, document.body)}
    </div>
  )
}

type Hover = { readonly spot: HoverSpot; readonly x: number; readonly y: number }

type SetViewport = (change: (current: Viewport) => Viewport) => void

const spotOf = ({ clientX, clientY }: Pick<MouseEvent, 'clientX' | 'clientY'>): Spot => ({ x: clientX, y: clientY })

// 이만큼 움직여야 끌기다. 그 아래는 손이 흔들린 누르기로 본다(놓기 조각의 끌기와 같은 문턱)
const isDragged = (from: Spot, to: Spot): boolean => Math.hypot(to.x - from.x, to.y - from.y) >= DRAG_THRESHOLD

type DragHandlers = {
  onChange: SetViewport
  onPress(target: EventTarget): void // 끌지 않고 뗐다. target 은 누른 순간 포인터 아래에 있던 것
  onHover(event: PointerEvent<HTMLDivElement> | null): void // 누르지 않은 채 지나간다. null 이면 떠났거나 누르기 시작했다
}

// 끌어서 밀기 · 두 손가락으로 벌리기 · 누르기. 안쪽 화면은 창 전체라 화면 좌표를 그대로 쓴다.
// 포인터를 붙잡으면 뗄 때의 target 이 이 화면이 되므로 누른 것은 누를 때 적어 둔다
function useDrag({ onChange, onPress, onHover }: DragHandlers) {
  const pointers = useRef(new Map<number, Spot>())
  const press = useRef<{ readonly at: Spot; readonly target: EventTarget } | null>(null) // 아직 끌기가 되지 않은 누르기

  function onPointerDown(event: PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, spotOf(event))
    press.current = pointers.current.size === 1 ? { at: spotOf(event), target: event.target } : null
    onHover(null)
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>): void {
    if (!pointers.current.has(event.pointerId)) {
      if (event.pointerType !== 'touch') onHover(event)
      return
    }
    if (press.current !== null && !isDragged(press.current.at, spotOf(event))) return
    press.current = null
    const [from, otherFrom] = [...pointers.current.values()]
    pointers.current.set(event.pointerId, spotOf(event))
    const [to, otherTo] = [...pointers.current.values()]
    onChange((current) => (otherFrom === undefined ? shifted(current, to.x - from.x, to.y - from.y) : followFingers(current, [from, otherFrom], [to, otherTo])))
  }
  function onPointerUp(): void {
    if (press.current !== null) onPress(press.current.target)
    press.current = null
  }
  // 떼거나, 브라우저가 손동작을 가져가거나(cancel), 붙잡은 것을 잃으면 끝난다
  function onLostPointerCapture(event: PointerEvent<HTMLDivElement>): void {
    pointers.current.delete(event.pointerId)
    press.current = null
  }
  return { onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture, onPointerLeave: () => onHover(null) }
}

// 휠과 트랙패드의 벌리기. 페이지가 확대되지 않게 막아야 해서 passive 가 아닌 처리기를 직접 단다
function useWheelZoom(stage: { readonly current: HTMLElement | null }, setViewport: SetViewport): void {
  useEffect(() => {
    const element = stage.current
    if (element === null) return
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      const { deltaY, deltaMode, ctrlKey } = event
      setViewport((current) => zoomAround(current, wheelFactor({ deltaY, deltaMode, pinch: ctrlKey }), spotOf(event)))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [stage, setViewport])
}
