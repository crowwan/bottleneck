// 리전의 화면 이름(SPEC-018). 글자는 사전에 있고 부를 때의 언어로 읽는다(SPEC-021)
import { regionWords } from '../language/words/region'
import type { Architecture, RegionCode } from '../sim/architecture'

export function regionNameOf(code: RegionCode): string {
  return regionWords().names[code]
}

// 화면에 적을 리전의 이름. 리전이 하나면 가를 것이 없어 null 이다
export function regionLabelOf({ regions }: Pick<Architecture, 'regions'>, regionId: string): string | null {
  const region = regions.length > 1 ? regions.find(({ id }) => id === regionId) : undefined
  return region ? regionNameOf(region.code) : null
}
