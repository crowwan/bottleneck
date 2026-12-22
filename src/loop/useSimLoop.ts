// 계산 고리를 화면에 붙이는 훅. 고리는 화면에 있는 동안 한 번 만들고, 아키텍처·빠르기·멈춤은 바뀔 때 고리에 넘긴다.
// 조작 줄(멈춤/이어 가기, 처음부터, 빠르기, 트래픽)은 이 자리(running·speed·architecture, loop.reset)에 붙는다(src/App.tsx)
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Architecture } from '../sim/architecture'
import type { SimResult } from '../sim/step'
import { createSimLoop, type FrameSource, type SimLoop, type Visibility } from './simLoop'

// 브라우저의 프레임: requestAnimationFrame 이 넘기는 시각이 고리의 시계다
export const browserFrames: FrameSource = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
}

// 브라우저의 탭 가림
export const documentVisibility: Visibility = {
  hidden: () => document.visibilityState === 'hidden',
  subscribe(listener) {
    document.addEventListener('visibilitychange', listener)
    return () => document.removeEventListener('visibilitychange', listener)
  },
}

export type SimLoopSettings = {
  frames?: FrameSource
  visibility?: Visibility
  speed?: number
  running?: boolean
  // 고리가 스스로 멈추거나 다시 돌 때(부하 테스트의 끝). 멈춤을 가진 쪽이 받아 running 을 맞춘다
  onRunningChange?: (running: boolean) => void
}

export function useSimLoop(
  architecture: Architecture,
  { frames = browserFrames, visibility = documentVisibility, speed = 1, running = true, onRunningChange }: SimLoopSettings = {},
): SimLoop {
  // 프레임·탭 가림·onRunningChange 는 처음 받은 것을 쓴다(테스트가 넣거나 브라우저 것, App 의 상태 바꾸기)
  const [loop] = useState(() => createSimLoop(architecture, { frames, visibility, speed, running, onRunningChange }))

  useEffect(() => {
    loop.start()
    return () => loop.stop()
  }, [loop])
  useEffect(() => loop.setArchitecture(architecture), [loop, architecture])
  useEffect(() => loop.setSpeed(speed), [loop, speed])
  useEffect(() => loop.setRunning(running), [loop, running])

  return loop
}

// 고리의 결과에서 고른 값. 걸음이 있었던 프레임마다 고르되, 고른 값이 그대로면(Object.is) 다시 그리지 않는다.
// 위 줄의 요약(src/summary/Summary.tsx)도 이것으로 읽는다
export function useSimValue<T>(loop: SimLoop, select: (result: SimResult) => T): T {
  return useSyncExternalStore(loop.subscribe, () => select(loop.getResult()))
}
