// SPEC-005(저장 형식 판 2)가 쓴 예시(savedV2.ts)를 읽으면 나올 모습
// 자리는 구성도 틀 전의 것이고(examplesBeforeFrames.ts), 값은 넷째 "자동 확장하는 API"만 지금과 다르다: 그때의 DB 는 RDS 보통이고 지금은 RDS 크게다(SPEC-006 #138). 저장한 값은 그대로 열린다
import type { Example } from '../sim/examples'
import { createElement } from '../sim/products'
import { exampleBeforeFrames, type OldExampleId } from './examplesBeforeFrames'

// 판 2·3 이 쓴 글자(savedV2·savedV3)가 있는 예시. 다섯째 "쉬다가 깨어나는 워커"는 판 4 부터 있다(SPEC-008 #179)
export const OLD_EXAMPLES = (['apiDb', 'cachedApi', 'asyncQueue', 'autoscaleApi'] as const).map((id) => ({ ...exampleBeforeFrames(id), id }))

export function exampleInV2(id: OldExampleId): Example {
  const example = exampleBeforeFrames(id)
  if (id !== 'autoscaleApi') return example
  const elements = example.architecture.elements.map((element) => (element.id === 'db' ? createElement('rdsMedium', element) : element))
  return { ...example, architecture: { ...example.architecture, elements } }
}
