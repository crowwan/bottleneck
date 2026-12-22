// SPEC-005(저장 형식 판 2)가 쓴 예시(savedV2.ts)를 읽으면 나올 모습
// 넷째 "자동 확장하는 API"만 지금과 다르다: 그때의 DB 는 RDS 보통이고 지금은 RDS 크게다(SPEC-006 #138). 저장한 값은 그대로 열린다
import { exampleById, type Example, type ExampleId } from '../sim/examples'
import { createElement } from '../sim/products'

export function exampleInV2(id: ExampleId): Example {
  const example = exampleById(id)
  if (id !== 'autoscaleApi') return example
  const elements = example.architecture.elements.map((element) => (element.id === 'db' ? createElement('rdsMedium', element) : element))
  return { ...example, architecture: { ...example.architecture, elements } }
}
