import type { Spot } from '../edit/footprint'
import { useInsertTarget } from './InsertContext'

// 끌고 있는 것을 놓으면 옮겨질 자리들(SPEC-016). 연결에 끼워질 때는 그 안내(InsertHint)가 대신한다
export function LandingSpots({ spots }: { spots: readonly Spot[] }) {
  const inserting = useInsertTarget() !== null
  if (inserting) return null
  return spots.map((spot) => <LandingSpot key={`${spot.x} ${spot.y}`} spot={spot} />)
}

// 블록 하나 크기의 점선 네모. 역할도 이름도 없는 그림이라 테스트는 식별자로 찾는다
export function LandingSpot({ spot: { x, y } }: { spot: Spot }) {
  return <div className="landing-spot" data-testid="landing-spot" style={{ left: x, top: y }} />
}
