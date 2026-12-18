// 값을 [min, max] 안으로 자른다. 계산 모듈(src/sim) 자리를 여는 예시
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}
