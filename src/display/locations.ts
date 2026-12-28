import { regionWords } from '../language/words/region'
import type { UserLocation } from '../sim/architecture'

// 사용자의 위치의 화면 이름(SPEC-018)
export function locationLabel(location: UserLocation): string {
  return regionWords().locations[location]
}
