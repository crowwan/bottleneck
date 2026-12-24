import { useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState, type PointerEvent, type Ref } from 'react'
import type { Viewport } from '@xyflow/react'
import { innerAreaOf, type Cover } from '../canvas/innerArea'
import type { Spot } from '../canvas/placement'
import { fitViewport, followFingers, shifted, wheelFactor, zoomAround } from '../canvas/viewport'
import { layerDuration, moveLayer } from '../layout/layerMotion'
import { InsideCluster } from './InsideCluster'
import { placeInside } from './insidePlace'
import type { InsideData } from './insideView'
import './InsideStage.css'

// 앱이 안쪽 화면에 시키는 것
export type InsideHandle = {
  focus(): void // 포커스를 그림에
  fitView(): void // "전체 보기"
}

export type InsideStageProps = {
  data: InsideData
  cover: Cover // 창을 가리는 조각. 카드는 안에서 늘 떠 있어 따로 받지 않는다
  leaving: boolean // 나오는 중: 층은 이미 바깥이고, 그림만 클러스터 틀로 줄어드는 동안 남아 있다
  frameBox(): DOMRect | null // 바깥 캔버스에서 클러스터 틀이 화면에 있는 네모
  onLeft(): void // 다 줄어들었다. 받는 쪽이 이 화면을 치운다
  ref?: Ref<InsideHandle>
}

// 안쪽 화면(SPEC-017): 바깥 캔버스를 덮고 클러스터의 안을 그린다. 들어올 때마다 새로 세운다(그림이 처음 본 것은 움직이지 않는다, settled.ts).
// 밀기(끌기) · 확대(휠, 두 손가락)와 "전체 보기". 보는 자리는 사람이 정한 대로 둔다: 노드나 떠 있는 파드가 늘어 그림이 커져도 저절로 맞추지 않는다
export function InsideStage({ data, cover, leaving, frameBox, onLeft, ref }: InsideStageProps) {
  const stage = useRef<HTMLDivElement>(null)
  const picture = useRef<SVGSVGElement>(null)
  const fitted = (): Viewport => fitViewport(placeInside(data.cluster).bounds, innerAreaOf(document.documentElement, cover, { withCard: true }))
  const [viewport, setViewport] = useState(fitted)

  useImperativeHandle(ref, () => ({ focus: () => picture.current?.focus(), fitView: () => setViewport(fitted()) }))
  const pan = usePan(setViewport)
  useWheelZoom(stage, setViewport)

  const move = useEffectEvent((direction: 'grow' | 'shrink') => {
    const box = frameBox()
    const duration = layerDuration()
    if (stage.current === null || box === null || duration === 0) return
    return moveLayer(stage.current, { box, duration, direction, onFinish: direction === 'shrink' ? onLeft : undefined })
  })
  useLayoutEffect(() => move(leaving ? 'shrink' : 'grow'), [leaving])

  const { x, y, zoom } = viewport
  return (
    <div ref={stage} className="inside-stage" inert={leaving} {...pan}>
      <div className="inside-world" style={{ transform: `translate(${x}px, ${y}px) scale(${zoom})` }}>
        <InsideCluster ref={picture} data={data} />
      </div>
    </div>
  )
}

type SetViewport = (change: (current: Viewport) => Viewport) => void

const spotOf = ({ clientX, clientY }: Pick<MouseEvent, 'clientX' | 'clientY'>): Spot => ({ x: clientX, y: clientY })

// 끌어서 밀기와 두 손가락으로 벌리기. 안쪽 화면은 창 전체라 화면 좌표를 그대로 쓴다
function usePan(setViewport: SetViewport) {
  const pointers = useRef(new Map<number, Spot>())

  function onPointerDown(event: PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, spotOf(event))
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>): void {
    if (!pointers.current.has(event.pointerId)) return
    const [from, otherFrom] = [...pointers.current.values()]
    pointers.current.set(event.pointerId, spotOf(event))
    const [to, otherTo] = [...pointers.current.values()]
    setViewport((current) => (otherFrom === undefined ? shifted(current, to.x - from.x, to.y - from.y) : followFingers(current, [from, otherFrom], [to, otherTo])))
  }
  // 떼거나, 브라우저가 손동작을 가져가거나(cancel), 붙잡은 것을 잃으면 끝난다
  function onLostPointerCapture(event: PointerEvent<HTMLDivElement>): void {
    pointers.current.delete(event.pointerId)
  }
  return { onPointerDown, onPointerMove, onLostPointerCapture }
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
