// 캔버스가 React Flow 에 넘기는 요소·연결을 새로 만드는 때 (SPEC-003 기술 메모, SPEC-002 가 넘긴 것)
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { baselineAt } from '../test/architectures'
import { moveBy } from '../edit/moves'
import { createEditor } from '../edit/editor'
import type { Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import type { Selection } from './selection'
import { useFlow } from './useFlow'

type Props = { architecture: Architecture; editable: boolean; selection: Selection | null }

function renderFlow(initial: Props) {
  return renderHook((props: Props) => useFlow(props.architecture, props.editable, props.selection), { initialProps: initial })
}

const START: Props = { architecture: BASELINE_ARCHITECTURE, editable: true, selection: null }

describe('SPEC-003 놓고 잇기 — React Flow 의 요소·연결을 새로 만드는 때', () => {
  it('트래픽이 바뀌어도 요소·연결은 같은 객체 그대로다(React Flow 가 다시 맞추지 않는다)', () => {
    const { result, rerender } = renderFlow(START)
    const before = result.current

    rerender({ ...START, architecture: baselineAt(1500) })
    rerender({ ...START, architecture: baselineAt(900) })

    expect(result.current.nodes).toBe(before.nodes)
    expect(result.current.edges).toBe(before.edges)
    // 틀의 네모(SPEC-016)는 layout 에서 구하므로 이때 다시 구해지지 않는다
    expect(result.current.layout).toBe(before.layout)
  })

  it('AC-8 요소의 자리가 바뀌면 새로 만들고, 그 요소가 새 자리에 놓인다', () => {
    const { result, rerender } = renderFlow(START)
    const before = result.current
    const moved = moveBy(createEditor(BASELINE_ARCHITECTURE), ['db'], 20, 0).present

    rerender({ ...START, architecture: moved })

    expect(result.current.nodes).not.toBe(before.nodes)
    expect(result.current.nodes.find((node) => node.id === 'db')?.position.x).toBe(
      (BASELINE_ARCHITECTURE.elements.find((element) => element.id === 'db')?.x ?? 0) + 20,
    )
  })

  it('AC-9 고른 것이 바뀌면 새로 만들고, 고른 것이 그대로면 그대로다', () => {
    const { result, rerender } = renderFlow(START)
    const selection: Selection = { type: 'elements', ids: ['api'] }

    rerender({ ...START, selection })
    const selected = result.current
    expect(selected.nodes.find((node) => node.id === 'api')?.selected).toBe(true)

    rerender({ ...START, selection, architecture: baselineAt(1500) })
    expect(result.current.nodes).toBe(selected.nodes)
  })

  it('AC-3 화면이 좁아지면(보기만) 새로 만들어 옮기기·고르기가 꺼진다', () => {
    const { result, rerender } = renderFlow(START)

    rerender({ ...START, editable: false })

    expect(result.current.nodes.every((node) => node.draggable === false && node.selectable === false)).toBe(true)
  })
})
