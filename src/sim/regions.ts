// 리전의 표와 리전을 건너는 지연 (SPEC-018 "리전과 그 안에 드는 것" · "리전을 건너는 지연")
// 지연은 공개 측정(cloudping.co, 2026-12-26 의 하루 중앙값)이고 AWS 가 낸 표가 아니다. 출처와 어림한 법은 docs/ideas/multi-region.md
import { isInRegion, type Architecture, type RegionCode, type SimElement, type UserLocation } from './architecture'

export const MAX_REGIONS = 3 // 한 문서에 두는 리전의 끝

type RegionInfo = {
  readonly name: string
  readonly zones: readonly [string, string, string] // 가용 영역의 줄임. 온 이름은 zonePrefixOf 를 앞에 붙인 것이다
}

export const REGION_INFO: Readonly<Record<RegionCode, RegionInfo>> = {
  'ap-northeast-2': { name: '서울', zones: ['2a', '2b', '2c'] },
  'ap-northeast-1': { name: '도쿄', zones: ['1a', '1c', '1d'] },
  'us-east-1': { name: '버지니아', zones: ['1a', '1b', '1c'] },
  'eu-central-1': { name: '프랑크푸르트', zones: ['1a', '1b', '1c'] },
}

// 화면에 적을 리전의 이름. 리전이 하나면 가를 것이 없어 null 이다
export function regionLabelOf({ regions }: Pick<Architecture, 'regions'>, regionId: string): string | null {
  const region = regions.length > 1 ? regions.find(({ id }) => id === regionId) : undefined
  return region ? REGION_INFO[region.code].name : null
}

// 줄인 영역 이름 앞에 붙는 것: "ap-northeast-2" 의 "2a" 는 "ap-northeast-" + "2a"
export function zonePrefixOf(code: RegionCode): string {
  return code.slice(0, -1)
}

// 사용자의 위치마다 곁에 있는 것으로 치는 리전
const REGION_NEAR: Readonly<Record<UserLocation, RegionCode>> = {
  korea: 'ap-northeast-2',
  japan: 'ap-northeast-1',
  usEast: 'us-east-1',
  centralEurope: 'eu-central-1',
}

// 두 리전 사이의 왕복(ms). 두 방향의 값은 같다
const ROUND_TRIP_MS: Readonly<Record<RegionCode, Readonly<Record<RegionCode, number>>>> = {
  'ap-northeast-2': { 'ap-northeast-2': 0, 'ap-northeast-1': 34, 'us-east-1': 177, 'eu-central-1': 228 },
  'ap-northeast-1': { 'ap-northeast-2': 34, 'ap-northeast-1': 0, 'us-east-1': 150, 'eu-central-1': 230 },
  'us-east-1': { 'ap-northeast-2': 177, 'ap-northeast-1': 150, 'us-east-1': 0, 'eu-central-1': 91 },
  'eu-central-1': { 'ap-northeast-2': 228, 'ap-northeast-1': 230, 'us-east-1': 91, 'eu-central-1': 0 },
}

// 요소가 있는 곳: 틀 안의 것은 제 리전, 사용자는 위치 곁의 리전, 외부 API 는 없음(null)
export function placeOf({ regions }: Architecture, element: SimElement): RegionCode | null {
  if (isInRegion(element)) return regions.find(({ id }) => id === element.region)?.code ?? null
  return element.kind === 'source' ? REGION_NEAR[element.settings.location] : null
}

// 두 곳 사이의 왕복 지연(ms). 같은 곳은 0, 곳이 없는 것(외부 API)과의 사이도 0
export function latencyMsBetween(a: RegionCode | null, b: RegionCode | null): number {
  return a === null || b === null ? 0 : ROUND_TRIP_MS[a][b]
}
