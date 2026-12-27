import type { PointerEvent } from 'react'

// 포인터가 올라 있는 자리(축의 비율 0~1), 벗어나면 null. 터치는 누르고 있는 동안이다(손을 떼면 벗어난 것으로 온다)
export type OnPointer = (ratio: number | null) => void

// 그래프, 또는 그래프와 같은 폭의 층에 다는 처리기
export function pointerHandlers(onPointer: OnPointer | undefined) {
  if (onPointer === undefined) return {}
  const point = (event: PointerEvent<HTMLElement>) => onPointer(pointedRatio(event))
  const leave = () => onPointer(null)
  return { onPointerDown: point, onPointerMove: point, onPointerLeave: leave, onPointerCancel: leave }
}

// 그래프의 폭이 곧 시간 축이다. 누른 채 끌면 그래프 밖에서도 오므로 양 끝에서 멈춘다
function pointedRatio({ clientX, currentTarget }: PointerEvent<HTMLElement>): number {
  const { left, width } = currentTarget.getBoundingClientRect()
  return Math.min(1, Math.max(0, (clientX - left) / width))
}
