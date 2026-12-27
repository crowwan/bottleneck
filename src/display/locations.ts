import type { UserLocation } from '../sim/architecture'

// 사용자의 위치의 화면 이름(SPEC-018)
export const LOCATION_LABELS: Readonly<Record<UserLocation, string>> = { korea: '한국', japan: '일본', usEast: '미국 동부', centralEurope: '유럽 중부' }
