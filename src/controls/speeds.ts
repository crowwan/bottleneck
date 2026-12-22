// 고를 수 있는 빠르기(배). 조작 줄의 칸(TimeControls)과 키 ] · [ (SPEC-009)가 같이 쓴다
export const SPEEDS = [1, 4, 16] as const

// 한 칸 빠르게(1)·느리게(-1). 끝에서는 그대로다
export function stepSpeed(speed: number, step: 1 | -1): number {
  const next = SPEEDS.findIndex((value) => value === speed) + step
  return SPEEDS[Math.min(Math.max(next, 0), SPEEDS.length - 1)]
}
