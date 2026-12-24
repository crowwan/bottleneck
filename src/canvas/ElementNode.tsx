import { Handle, Position, type NodeProps } from '@xyflow/react'
import { useContext, useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { nudgeOf } from '../edit/moves'
import { ElementBlock } from '../element/ElementBlock'
import type { Kind } from '../sim/architecture'
import { useTipTrigger } from '../tip/TipContext'
import { useBlock } from './BlockContext'
import { useUsageTrace } from './TraceContext'
import { ConnectContext } from './ConnectContext'
import { EditContext, SelectedIdsContext, type EditActions } from './EditContext'
import { FocusRequestContext } from './focusRequest'
import { inPlusMenu } from './inPlusMenu'
import { useIsInserting } from './InsertContext'
import { PlusMenu } from './PlusMenu'
import { elementsSelection, withLead } from './selection'
import type { Side } from '../frames/connectionLine'
import type { ElementNode as ElementNodeType } from './toFlow'
// 붙는 자리의 모양(부품 ConnectPoints 와 같은 클래스). 붙는 자리를 React Flow 의 Handle 로 그리므로 CSS 만 가져온다
import '../element/ConnectPoints.css'

const POSITIONS: Record<Side, Position> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
}
const SIDES = ['top', 'right', 'bottom', 'left'] as const

// React Flow 의 요소 모양: 디자인 바탕의 요소 블록에 React Flow 의 붙는 곳(Handle) 세 가지를 더한다.
// - 연결 선이 닿는 곳(edge-anchor): 면마다 나가는 곳·들어오는 곳. 보이지 않고 잡을 수 없다. 어느 면을 쓸지는 toFlow 가 정한다
// - 붙는 자리(connect-point, SPEC-003 "잇기"): 네 면 가운데의 점. 넓은 화면에서 블록에 올리거나 블록을 고르면 보이고,
//   끌기 시작하는 곳이다. 어느 면에서 끌었는지는 방향과 상관없다(선이 닿는 면은 toFlow 가 두 블록의 자리로 정한다)
// - 받는 곳(connect-target): 블록 전체를 덮는 보이지 않는 곳. 잇는 중에만 포인터를 받아 블록 어디에 놓아도 붙는다
// 잇는 동안 이을 수 없는 블록은 흐려진다(ConnectContext). 블록과 붙는 자리·받는 곳을 감싸는 상자(position: relative)가
// 붙는 자리의 기준이다(＋ 도 여기에 놓는다).
// 끌고 있는 이 블록이 놓으면 끼워질 연결 위에 있으면 옅어진다(밑의 파란 길이 비친다, SPEC-015).
// 고른 블록의 오른쪽 아래에는 ＋(PlusMenu, #60). 잇는 중에는 숨고, 뒤에 이을 종류가 없는 요소(DB·외부 API)에는 없다.
// ＋ 와 판 위의 포인터·포커스로는 올리면 뜨는 정보를 띄우지 않고, 그 안의 키는 블록의 키로 받지 않는다.
// 블록 값은 자기 id 의 것만 저장소에서 읽는다. 값이 그대로면 다시 그리지 않는다(blockStore.ts). 사라진 요소면 아무것도 그리지 않는다.
// 블록에 포인터를 올리거나 누르거나 포커스를 주면 자세한 값이 뜬다(src/tip). 감싸는 곳이 그 처리기를 받는다.
// 넓은 화면(고치는 처리기가 있음)에서는 블록에서 Enter 로 고르고 Shift + Enter 로 더하고 뺀다(Space 는 앱의 멈춤이다, SPEC-009). 고른 블록은 화살표 키로 고른 것 모두를 옮긴다(블록 밖에서 누른 화살표는 앱이 받는다).
// 화살표로 잇달아 옮긴 것은 블록을 떠날 때 한 단계가 된다
export function ElementNode({ id, selected, isConnectable }: NodeProps<ElementNodeType>) {
  const block = useBlock(id)
  const usageBefore = useUsageTrace(id)
  const tip = useTipTrigger(id)
  const actions = useContext(EditContext)
  const selectedIds = useContext(SelectedIdsContext)
  const connecting = useContext(ConnectContext)
  const focusRequest = useContext(FocusRequestContext)
  const inserting = useIsInserting(id)
  const [hovered, setHovered] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  // 붙는 자리는 잇는 중이 아닐 때만 보인다(잇는 동안은 잇는 중의 선과 흐려진 블록이 보인다)
  const pointsShown = isConnectable && connecting === null && (hovered || selected)
  // 끈 블록 자신은 흐리지 않는다(자기 자신은 이유 없이 안 붙는다)
  const dimmed = connecting !== null && connecting.from !== id && connecting.blockers.has(id)
  // 이 블록 하나만 골랐는가. 여럿을 고른 동안에는 toFlow 가 붙는 자리를 끈다(isConnectable)
  const alone = selected && isConnectable
  const plusShown = actions !== null && alone && connecting === null
  // ＋ 판의 종류는 고른 블록 하나만 구한다. 요소의 종류는 바뀌지 않고(제품만 같은 종류 안에서 바뀐다), 새 요소는 나가는 연결이 없어
  // 순환·이미 이어짐이 생기지 않으므로 목록은 요소의 종류로만 정해진다. 그래서 고를 때 한 번 구하고 아키텍처가 바뀌어도 다시 구하지 않는다
  const kinds = useMemo<readonly Kind[]>(() => (plusShown && actions !== null ? actions.connectableKinds(id) : []), [plusShown, actions, id])

  // 키보드로 만든 새 요소면 블록에 포커스를 받는다. 이 포커스로는 올리면 뜨는 정보를 띄우지 않는다(다음 놓일 자리를 가린다, SPEC-009).
  // React Flow 가 크기를 재기 전(숨김)에는 받지 못해 다음 그리기에서 다시 한다
  useEffect(() => {
    if (focusRequest === null || !focusRequest.isFor(id)) return
    const blockElement = wrapper.current?.querySelector<HTMLElement>('.element-block')
    tip.quietly(() => blockElement?.focus())
    if (blockElement && document.activeElement === blockElement) focusRequest.done()
  })

  function pickKind(kind: Kind, viaKeyboard: boolean): void {
    if (actions === null) return
    const created = actions.addConnected(id, kind)
    if (created !== null && viaKeyboard) focusRequest?.request(created)
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (actions === null || inPlusMenu(event)) return
    if (event.key === 'Enter') {
      event.preventDefault()
      // 누르고 있어 되풀이된 것으로 더하고 빼기를 오가지 않게
      if (event.repeat) return
      if (event.shiftKey) actions.toggleElement(id)
      else actions.select(elementsSelection([id]))
      return
    }
    const nudge = nudgeOf(event.key)
    if (nudge === null || !selected) return
    // 화살표가 캔버스나 페이지를 움직이지 않게
    event.preventDefault()
    actions.moveBy(withLead(selectedIds, id), nudge.dx, nudge.dy)
  }

  function onPointerEnter(event: PointerEvent<HTMLElement>): void {
    hover(event)
    setHovered(true)
  }

  // ＋ 와 판 위에서는 뜬 정보를 닫는다(블록에서 ＋ 로 옮겨 가면 사라진다)
  function hover(event: PointerEvent<HTMLElement>): void {
    if (inPlusMenu(event)) tip.handlers.onPointerLeave()
    else tip.handlers.onPointerMove(event)
  }

  function onPointerDown(event: PointerEvent<HTMLElement>): void {
    if (!inPlusMenu(event)) tip.handlers.onPointerDown(event)
  }

  function onFocus(event: FocusEvent<HTMLElement>): void {
    if (!inPlusMenu(event)) tip.handlers.onFocus(event)
  }

  function onPointerLeave(): void {
    tip.handlers.onPointerLeave()
    setHovered(false)
  }

  // 아키텍처에서 사라진 요소(지우기·되돌리기)가 React Flow 가 목록을 따라잡기 전에 한 번 더 그려지면 아무것도 그리지 않는다(blockStore.ts)
  if (block === null) return null

  return (
    <>
      <div
        ref={wrapper}
        className="element-node"
        data-inserting={inserting || undefined}
        onPointerEnter={onPointerEnter}
        onPointerMove={hover}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        onBlur={() => leave(tip.handlers.onBlur, actions)}
      >
        <ElementBlock {...block} describedBy={tip.describedBy} selected={selected} dimmed={dimmed} usageBefore={usageBefore} />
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
        {kinds.length > 0 && <PlusMenu kinds={kinds} onPick={pickKind} />}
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
