// 계산 결과 → 연결 하나의 길 (SPEC-015 "굵기"). 굵기는 흐르는 양이고, 모든 연결이 같은 자를 쓴다(한 화면 안에서 견준 값이 아니다).
// 굵기를 구하는 곳은 여기 하나다. 길 위에 얹는 것(못 받는 몫의 줄 등)도 이 굵기에서 나눈다
import type { ConnectionResult } from '../sim/step'

// 굵기(캔버스의 px) = 2 + 0.3 × √(초당 흐르는 양), 16 까지
const BASE_WIDTH = 2
const WIDTH_PER_SQRT_FLOW = 0.3
export const MAX_ROAD_WIDTH = 16

export type Road = {
  readonly width: number | null // 길의 굵기(캔버스의 px, 소수 첫째 자리까지). 흐르지 않으면 null = 가는 선
}

export const THIN_ROAD: Road = { width: null }

export function roadOf(connection: ConnectionResult | undefined): Road {
  const flow = connection?.flow ?? 0
  if (!(flow > 0)) return THIN_ROAD
  const width = Math.min(MAX_ROAD_WIDTH, BASE_WIDTH + WIDTH_PER_SQRT_FLOW * Math.sqrt(flow))
  // 눈에 보이지 않는 차이로 선을 다시 그리지 않게 0.1 까지만 둔다
  return { width: Math.round(width * 10) / 10 }
}

export function sameRoad(a: Road, b: Road): boolean {
  return a.width === b.width
}
