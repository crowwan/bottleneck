// 구성도 틀의 이름표 글자(SPEC-016). 틀의 네모(src/frames)는 고치는 명령도 쓰는 순수 모듈이라 글자를 모른다
import type { DiagramFrameKind } from '../frames/diagramRects'
import { frameWords } from '../language/words/frames'
import type { RegionCode } from '../sim/architecture'

// 리전의 틀은 제 코드를 적고, 이름(regionName)이 있으면 붙인다(SPEC-018: 리전이 둘 이상일 때, regionNames.ts 의 regionLabelOf)
export function diagramFrameNameOf(kind: DiagramFrameKind, regionCode: RegionCode, regionName: string | null): string {
  const words = frameWords()
  if (kind !== 'region') return words[kind]
  return regionName === null ? words.region(regionCode) : `${words.region(regionCode)} · ${regionName}`
}
