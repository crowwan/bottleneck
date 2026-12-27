import { useState } from 'react'
import { sliderMax, type TrafficSource } from './traffic'

// 발생원마다 트래픽 슬라이더의 끝(SPEC-002 AC-15): 처음 본 값의 4배에서 시작하고, 숫자 칸에 더 큰 값을 넣으면 는다.
// 슬라이더를 내려도 줄지 않는다(끄는 중에 끝이 움직이지 않게). 조작 조각과 트래픽 판의 슬라이더가 같은 끝을 쓴다(SPEC-014 AC-18)
export type SliderEnds = {
  endOf(source: TrafficSource): number
  extend(id: string, value: number): void
}

export function useSliderEnds(sources: readonly TrafficSource[]): SliderEnds {
  const [ends, setEnds] = useState<ReadonlyMap<string, number>>(() => withUnseen(new Map(), sources))
  if (sources.some(({ id }) => !ends.has(id))) setEnds(withUnseen(ends, sources))
  return {
    endOf: ({ id, requestsPerSecond }) => Math.max(ends.get(id) ?? sliderMax(requestsPerSecond), requestsPerSecond),
    extend: (id, value) => setEnds((current) => new Map(current).set(id, Math.max(current.get(id) ?? 0, value))),
  }
}

function withUnseen(ends: ReadonlyMap<string, number>, sources: readonly TrafficSource[]): ReadonlyMap<string, number> {
  return new Map([...sources.map(({ id, requestsPerSecond }): [string, number] => [id, sliderMax(requestsPerSecond)]), ...ends])
}
