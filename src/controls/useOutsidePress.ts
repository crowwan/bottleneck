import { useEffect, useEffectEvent, type RefObject } from 'react'

// 열려 있는 동안 zone(누르는 단추와 그 아래 뜬 것을 감싸는 상자) 밖을 누르면 부른다. 포커스는 누른 곳의 것이다.
// ＋ 의 종류 판(PlusMenu) · 이름 메뉴(NameMenu) · 비용 내역(LiveCost) · 트래픽 판(TrafficPart)이 같이 쓴다. 누른 곳이 이벤트를 멈춰도 알게 문서에서 먼저 받는다(capture)
export function useOutsidePress(zone: RefObject<HTMLElement | null>, open: boolean, onPress: (event: PointerEvent) => void): void {
  const onPointerDown = useEffectEvent((event: PointerEvent): void => {
    if (event.target instanceof Node && zone.current?.contains(event.target)) return
    onPress(event)
  })
  useEffect(() => {
    if (!open) return
    const listener = (event: PointerEvent): void => onPointerDown(event)
    document.addEventListener('pointerdown', listener, true)
    return () => document.removeEventListener('pointerdown', listener, true)
  }, [open])
}
