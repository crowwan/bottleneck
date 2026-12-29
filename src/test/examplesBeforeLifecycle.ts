// 파드의 한살이(SPEC-022) 전의 값을 가진 예시. 판 9 까지 저장한 문서는 이 값으로 열린다: 뜨는 시간 30초, 준비까지 0초, 끝나는 시간 0초
import type { Architecture, SimElement } from '../sim/architecture'
import { exampleById, type Example, type ExampleId } from '../sim/examples'
import { OLD_LIFECYCLE } from '../sim/testing'

function withoutLifecycle(element: SimElement): SimElement {
  if (element.kind !== 'compute' || element.settings.autoscale === null) return element
  return { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, ...OLD_LIFECYCLE } } }
}

export function beforeLifecycle(architecture: Architecture): Architecture {
  return { ...architecture, elements: architecture.elements.map(withoutLifecycle) }
}

export function exampleBeforeLifecycle(id: ExampleId): Example {
  const example = exampleById(id)
  return { ...example, architecture: beforeLifecycle(example.architecture) }
}
