import { Handle, Position, type NodeProps } from '@xyflow/react'
import { ElementBlock } from '../element/ElementBlock'
import { useBlock } from './BlockContext'
import type { ElementNode as ElementNodeType, Side } from './toFlow'

const POSITIONS: Record<Side, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
}
const SIDES = ['top', 'right', 'bottom', 'left'] as const

// React Flow 의 요소 모양: 디자인 바탕의 요소 블록에 연결 선이 붙는 자리(면마다 나가는 곳·들어오는 곳)를 더한다.
// 붙는 자리는 보이지 않고 잡을 수도 없다(잇기는 SPEC-003). 어느 면을 쓸지는 toFlow 가 정한다.
// 블록 값은 자기 id 의 것만 저장소에서 읽는다. 값이 그대로면 다시 그리지 않는다(blockStore.ts)
export function ElementNode({ id }: NodeProps<ElementNodeType>) {
  const block = useBlock(id)
  return (
    <>
      <ElementBlock {...block} />
      {SIDES.map((side) => (
        <Handle key={`out-${side}`} id={`out-${side}`} type="source" position={POSITIONS[side]} isConnectable={false} />
      ))}
      {SIDES.map((side) => (
        <Handle key={`in-${side}`} id={`in-${side}`} type="target" position={POSITIONS[side]} isConnectable={false} />
      ))}
    </>
  )
}
