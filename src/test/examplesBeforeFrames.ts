// 구성도 틀(SPEC-016) 전의 자리에 놓인 예시. v0.3 까지 저장한 문서는 이 자리로 열린다(전에 저장한 문서의 자리는 고치지 않는다).
// 값은 지금과 같고 자리만 다르다. 예시의 자리를 바꾸면 여기에 앞의 자리를 더한다
import type { Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { exampleById, type Example, type ExampleId } from '../sim/examples'

type Places = Readonly<Record<string, { readonly x: number; readonly y: number }>>

// 가로 200 · 세로 180 간격의 두 줄
const BASELINE_PLACES: Places = {
  user: { x: 0, y: 0 },
  alb: { x: 200, y: 0 },
  api: { x: 400, y: 0 },
  cache: { x: 600, y: 0 },
  db: { x: 800, y: 0 },
  queue: { x: 400, y: 180 },
  worker: { x: 600, y: 180 },
  ai: { x: 800, y: 180 },
}

const PLACES: Partial<Record<ExampleId, Places>> = { asyncQueue: BASELINE_PLACES }

function placedAt(architecture: Architecture, places: Places): Architecture {
  return { ...architecture, elements: architecture.elements.map((element) => ({ ...element, ...places[element.id] })) }
}

export const BASELINE_BEFORE_FRAMES = placedAt(BASELINE_ARCHITECTURE, BASELINE_PLACES)

export function exampleBeforeFrames(id: ExampleId): Example {
  const example = exampleById(id)
  return { ...example, architecture: placedAt(example.architecture, PLACES[id] ?? {}) }
}
