import { useReactFlow, useReactFlowStoreApi } from '@xyflow/react'
import { useEffect, useEffectEvent } from 'react'

type SelectBoxProps = {
  onChange(ids: readonly string[] | null): void // 그리는 동안: 지금 걸친 요소. 네모가 끝나거나 그만두면 null
  onSelect(ids: readonly string[]): void // 놓음: 걸친 요소를 고른 것에 더한다
}

// 고르는 네모(SPEC-009, Shift + 빈 곳에서 끌기). 네모를 그리고 따라가는 것은 React Flow 이고, 여기서는 그 네모(userSelectionRect)에
// 조금이라도 걸친 요소를 구해 앱에 넘긴다. React Flow 의 고르기 바뀜(onNodesChange 의 select)은 쓰지 않는다: 앞 네모와 견주어
// 달라졌을 때만 와서, Esc 로 그만둔 뒤 같은 요소를 다시 덮으면 오지 않고, 고른 것을 먼저 모두 풀며, 닿은 연결까지 고른다.
// Esc 는 다른 Esc(고른 것 풀기)보다 먼저 받아 네모만 지운다
export function SelectBox({ onChange, onSelect }: SelectBoxProps) {
  const { optionsStore, selectionStore } = useReactFlowStoreApi()
  const { getIntersectingNodes, getViewport } = useReactFlow()
  const change = useEffectEvent(onChange)
  const select = useEffectEvent(onSelect)

  useEffect(() => {
    let inside: readonly string[] | null = null // 네모를 그리는 중이면 걸친 요소

    function touchedBy({ x, y, width, height }: { x: number; y: number; width: number; height: number }): readonly string[] {
      const view = getViewport()
      const rect = { x: (x - view.x) / view.zoom, y: (y - view.y) / view.zoom, width: width / view.zoom, height: height / view.zoom }
      return getIntersectingNodes(rect, true).map((node) => node.id)
    }

    const unsubscribe = selectionStore.subscribe(({ userSelectionRect: rect }) => {
      if (rect === null) {
        if (inside === null) return
        const picked = inside
        inside = null
        select(picked)
        change(null)
        return
      }
      // 누르기만 한 네모(크기 0)는 아직 그리는 것이 아니다
      if (rect.width === 0 && rect.height === 0) return
      const next = touchedBy(rect)
      if (inside !== null && inside.length === next.length && inside.every((id, index) => id === next[index])) return
      inside = next
      change(next)
    })

    function clearBox(): void {
      selectionStore.setState({ userSelectionRect: null })
      optionsStore.setState({ userSelectionActive: false })
    }

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || inside === null) return
      event.stopPropagation()
      inside = null
      change(null)
      clearBox()
    }

    // 움직이기 전에 Shift 를 먼저 떼면 React Flow 가 네모의 시작점을 남긴다. 그대로 두면 다음에 Shift 만 눌러도 네모가 그려진다
    function onPointerUp(): void {
      if (selectionStore.getState().userSelectionRect !== null) clearBox()
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      unsubscribe()
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      change(null)
    }
  }, [optionsStore, selectionStore, getIntersectingNodes, getViewport])

  return null
}
