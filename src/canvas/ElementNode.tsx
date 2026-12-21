import { Handle, Position, type NodeProps } from '@xyflow/react'
import { useContext, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { GRID } from '../edit/commands'
import { ElementBlock } from '../element/ElementBlock'
import { useTipTrigger } from '../tip/TipContext'
import { useBlock } from './BlockContext'
import { ConnectContext } from './ConnectContext'
import { EditContext, type EditActions } from './EditContext'
import type { ElementNode as ElementNodeType, Side } from './toFlow'
// 붙는 자리의 모양(부품 ConnectPoints 와 같은 클래스). 붙는 자리를 React Flow 의 Handle 로 그리므로 CSS 만 가져온다
import '../element/ConnectPoints.css'

const POSITIONS: Record<Side, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
}
const SIDES = ['top', 'right', 'bottom', 'left'] as const

// 고른 블록을 옮기는 화살표 키: 한 번에 격자 한 칸(20px)
const NUDGES: Readonly<Record<string, { readonly x: number; readonly y: number }>> = {
  ArrowRight: { x: GRID, y: 0 },
  ArrowLeft: { x: -GRID, y: 0 },
  ArrowDown: { x: 0, y: GRID },
  ArrowUp: { x: 0, y: -GRID },
}

// React Flow 의 요소 모양: 디자인 바탕의 요소 블록에 React Flow 의 붙는 곳(Handle) 세 가지를 더한다.
// - 연결 선이 닿는 곳(edge-anchor): 면마다 나가는 곳·들어오는 곳. 보이지 않고 잡을 수 없다. 어느 면을 쓸지는 toFlow 가 정한다
// - 붙는 자리(connect-point, SPEC-003 "잇기"): 네 면 가운데의 점. 넓은 화면에서 블록에 올리거나 블록을 고르면 보이고,
//   끌기 시작하는 곳이다. 어느 면에서 끌었는지는 방향과 상관없다(선이 닿는 면은 toFlow 가 두 블록의 자리로 정한다)
// - 받는 곳(connect-target): 블록 전체를 덮는 보이지 않는 곳. 잇는 중에만 포인터를 받아 블록 어디에 놓아도 붙는다
// 잇는 동안 이을 수 없는 블록은 흐려진다(ConnectContext). 블록과 붙는 자리·받는 곳을 감싸는 상자(position: relative)가
// 붙는 자리의 기준이다(＋ 도 여기에 놓는다).
// 블록 값은 자기 id 의 것만 저장소에서 읽는다. 값이 그대로면 다시 그리지 않는다(blockStore.ts).
// 블록에 포인터를 올리거나 누르거나 포커스를 주면 자세한 값이 뜬다(src/tip). 감싸는 곳이 그 처리기를 받는다.
// 넓은 화면(고치는 처리기가 있음)에서는 블록에서 Enter·Space 로 고르고, 고른 블록은 화살표 키로 옮긴다.
// 화살표로 잇달아 옮긴 것은 블록을 떠날 때 한 단계가 된다
export function ElementNode({ id, selected, isConnectable }: NodeProps<ElementNodeType>) {
  const block = useBlock(id)
  const tip = useTipTrigger(id)
  const actions = useContext(EditContext)
  const connecting = useContext(ConnectContext)
  const [hovered, setHovered] = useState(false)
  // 붙는 자리는 잇는 중이 아닐 때만 보인다(잇는 동안은 잇는 중의 선과 흐려진 블록이 보인다)
  const pointsShown = isConnectable && connecting === null && (hovered || selected)
  // 끈 블록 자신은 흐리지 않는다(자기 자신은 이유 없이 안 붙는다)
  const dimmed = connecting !== null && connecting.from !== id && connecting.blockers.has(id)

  function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (actions === null) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      actions.select({ type: 'element', id })
      return
    }
    const nudge = NUDGES[event.key]
    if (nudge === undefined || !selected) return
    // 화살표가 캔버스나 페이지를 움직이지 않게
    event.preventDefault()
    actions.moveBy(id, nudge.x, nudge.y)
  }

  function onPointerEnter(event: PointerEvent<HTMLElement>): void {
    tip.handlers.onPointerEnter(event)
    setHovered(true)
  }

  function onPointerLeave(): void {
    tip.handlers.onPointerLeave()
    setHovered(false)
  }

  return (
    <>
      <div
        className="element-node"
        {...tip.handlers}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onKeyDown={onKeyDown}
        onBlur={() => leave(tip.handlers.onBlur, actions)}
      >
        <ElementBlock {...block} describedBy={tip.describedBy} selected={selected} dimmed={dimmed} />
        {SIDES.map((side) => (
          // 끌기 손잡이라 장식이다(같은 일은 ＋ 로 키보드로도 된다, #60). 식별자는 테스트가 센다(ConnectPoints 와 같다)
          <Handle
            key={`connect-${side}`}
            id={`connect-${side}`}
            type="source"
            position={POSITIONS[side]}
            className="connect-point"
            data-side={side}
            data-shown={pointsShown}
            data-testid="connect-point"
            aria-hidden="true"
            isConnectable={isConnectable}
            isConnectableStart={isConnectable}
            isConnectableEnd={false}
          />
        ))}
        <Handle
          id="connect-target"
          type="target"
          position={Position.Left}
          className="connect-target"
          aria-hidden="true"
          isConnectable={isConnectable}
          isConnectableStart={false}
        />
      </div>
      {SIDES.map((side) => (
        <Handle key={`out-${side}`} id={`out-${side}`} type="source" position={POSITIONS[side]} className="edge-anchor" isConnectable={false} />
      ))}
      {SIDES.map((side) => (
        <Handle key={`in-${side}`} id={`in-${side}`} type="target" position={POSITIONS[side]} className="edge-anchor" isConnectable={false} />
      ))}
    </>
  )
}

// 블록을 떠남: 뜬 정보를 닫고(포커스로 떴으면), 화살표로 옮긴 묶음을 닫는다
function leave(tipBlur: () => void, actions: EditActions | null): void {
  tipBlur()
  actions?.settle()
}
