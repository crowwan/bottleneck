// 구성도 틀(SPEC-016) 전의 자리에 놓인 예시. v0.3 까지 저장한 문서는 이 자리로 열린다(전에 저장한 문서의 자리는 고치지 않는다).
// 값은 파드의 한살이 전의 것이고(examplesBeforeLifecycle.ts) 자리도 다르다. 예시의 자리를 바꾸면 여기에 앞의 자리를 더한다
import type { Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import type { Example, ExampleId } from '../sim/examples'
import { beforeLifecycle, exampleBeforeLifecycle } from './examplesBeforeLifecycle'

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

// 가로 한 줄: 200 간격
const inRow = (...ids: string[]): Places => Object.fromEntries(ids.map((id, index) => [id, { x: 200 * index, y: 0 }]))

const PLACES = {
  apiDb: inRow('user', 'alb', 'api', 'db'),
  cachedApi: inRow('user', 'alb', 'api', 'cache', 'db'),
  asyncQueue: BASELINE_PLACES,
  autoscaleApi: inRow('user', 'alb', 'api', 'db'),
  // 윗줄은 오른쪽으로, 아랫줄은 왼쪽으로
  idleWorker: { user: { x: 0, y: 0 }, api: { x: 320, y: 0 }, queue: { x: 520, y: 90 }, worker: { x: 180, y: 180 }, db: { x: 0, y: 180 } },
  sharedNodes: { user: { x: 0, y: 0 }, alb: { x: 200, y: 0 }, api: { x: 520, y: 0 }, queue: { x: 720, y: 90 }, worker: { x: 380, y: 180 } },
  memoryWorker: inRow('user', 'intake', 'queue', 'worker'),
} satisfies Partial<Record<ExampleId, Places>>

// 틀 전부터 있던 예시 일곱. 그 뒤에 생긴 예시(여덟째부터)에는 앞의 자리가 없다
export type OldExampleId = keyof typeof PLACES

function placedAt(architecture: Architecture, places: Places): Architecture {
  return { ...architecture, elements: architecture.elements.map((element) => ({ ...element, ...places[element.id] })) }
}

export const BASELINE_BEFORE_FRAMES = placedAt(beforeLifecycle(BASELINE_ARCHITECTURE), BASELINE_PLACES)

export function exampleBeforeFrames<Id extends OldExampleId>(id: Id): Example & { readonly id: Id } {
  const example = exampleBeforeLifecycle(id)
  return { ...example, id, architecture: placedAt(example.architecture, PLACES[id]) }
}

export const EXAMPLES_BEFORE_FRAMES = (['apiDb', 'cachedApi', 'asyncQueue', 'autoscaleApi', 'idleWorker', 'sharedNodes', 'memoryWorker'] as const).map((id) => exampleBeforeFrames<OldExampleId>(id))
