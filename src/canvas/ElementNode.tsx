import { Handle, Position, type NodeProps } from '@xyflow/react'
import { useContext, type KeyboardEvent } from 'react'
import { GRID } from '../edit/commands'
import { ElementBlock } from '../element/ElementBlock'
import { useTipTrigger } from '../tip/TipContext'
import { useBlock } from './BlockContext'
import { EditContext, type EditActions } from './EditContext'
import type { ElementNode as ElementNodeType, Side } from './toFlow'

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

// React Flow 의 요소 모양: 디자인 바탕의 요소 블록에 연결 선이 붙는 자리(면마다 나가는 곳·들어오는 곳)를 더한다.
// 붙는 자리는 보이지 않고 잡을 수도 없다(잇기는 #59). 어느 면을 쓸지는 toFlow 가 정한다.
// 블록 값은 자기 id 의 것만 저장소에서 읽는다. 값이 그대로면 다시 그리지 않는다(blockStore.ts).
// 블록에 포인터를 올리거나 누르거나 포커스를 주면 자세한 값이 뜬다(src/tip). 감싸는 곳이 그 처리기를 받는다.
// 넓은 화면(고치는 처리기가 있음)에서는 블록에서 Enter·Space 로 고르고, 고른 블록은 화살표 키로 옮긴다.
// 화살표로 잇달아 옮긴 것은 블록을 떠날 때 한 단계가 된다
export function ElementNode({ id, selected }: NodeProps<ElementNodeType>) {
  const block = useBlock(id)
  const tip = useTipTrigger(id)
  const actions = useContext(EditContext)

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

  return (
    <>
      <div className="element-node" {...tip.handlers} onKeyDown={onKeyDown} onBlur={() => leave(tip.handlers.onBlur, actions)}>
        <ElementBlock {...block} describedBy={tip.describedBy} selected={selected} />
      </div>
      {SIDES.map((side) => (
        <Handle key={`out-${side}`} id={`out-${side}`} type="source" position={POSITIONS[side]} isConnectable={false} />
      ))}
      {SIDES.map((side) => (
        <Handle key={`in-${side}`} id={`in-${side}`} type="target" position={POSITIONS[side]} isConnectable={false} />
      ))}
    </>
  )
}

// 블록을 떠남: 뜬 정보를 닫고(포커스로 떴으면), 화살표로 옮긴 묶음을 닫는다
function leave(tipBlur: () => void, actions: EditActions | null): void {
  tipBlur()
  actions?.settle()
}
