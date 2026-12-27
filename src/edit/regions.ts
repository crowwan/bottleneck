// 놓은 곳이 어느 리전인가 (SPEC-018 "놓기와 옮기기"). 순수 함수
import { regionFramesOf } from '../frames/diagramRects'
import { firstRegionOf, isInRegion, regionIdOf, type Architecture, type SimElement } from '../sim/architecture'
import { BLOCK_SIZE, type Rect, type Spot } from './footprint'

// 새 요소를 끌어 놓은 자리(블록의 왼쪽 위)의 리전: 블록의 가운데를 품은 리전의 틀, 없으면 가장 가까운 틀, 틀이 하나도 없으면 첫 리전
export function regionAt(architecture: Architecture, spot: Spot): string {
  const center = centerOf(spot)
  const rects = regionRectsOf(architecture).map(({ region, rect }) => ({ region, distance: distanceTo(rect, center) }))
  const [first, ...rest] = rects
  if (first === undefined) return firstRegionOf(architecture).id
  return rest.reduce((nearest, each) => (each.distance < nearest.distance ? each : nearest), first).region
}

// 끌고 있는 ids 가운데 지금 자리에 놓으면 다른 리전의 것이 되는 것(요소의 id → 새 리전의 id). 블록마다 제 가운데가 든 틀을 따르고, 남의 틀 안이 아니면 제 리전에 남는다.
// 틀은 끌고 있는 것을 빼고 구한다: 끄는 블록을 따라 커진 틀로 물으면 들어간 리전에서 빠져나오지 못한다
export function crossingsOf(architecture: Architecture, ids: readonly string[]): ReadonlyMap<string, string> {
  if (architecture.regions.length < 2) return NO_CROSSINGS
  const rects = regionRectsOf({ ...architecture, elements: architecture.elements.filter(({ id }) => !ids.includes(id)) })
  const crossings = new Map<string, string>()
  for (const element of architecture.elements) {
    const own = regionIdOf(element)
    if (own === null || !ids.includes(element.id)) continue
    const around = rects.filter(({ rect }) => distanceTo(rect, centerOf(element)) === 0).map(({ region }) => region)
    if (around.length > 0 && !around.includes(own)) crossings.set(element.id, around[0])
  }
  return crossings
}

const NO_CROSSINGS: ReadonlyMap<string, string> = new Map()

// 요소들의 리전만 바꾼 것. 바뀌는 것이 없으면 받은 객체 그대로다. 비게 된 리전은 남는다(빼는 것은 명령이 한다)
export function withRegions(architecture: Architecture, regions: ReadonlyMap<string, string>): Architecture {
  if (regions.size === 0) return architecture
  return { ...architecture, elements: architecture.elements.map((element) => inRegion(element, regions.get(element.id))) }
}

function inRegion(element: SimElement, region: string | undefined): SimElement {
  return region !== undefined && isInRegion(element) ? { ...element, region } : element
}

// 리전마다 가장 바깥의 틀. 요소가 없는 리전은 없다
export function regionRectsOf(architecture: Pick<Architecture, 'regions' | 'elements' | 'connections'>): { readonly region: string; readonly rect: Rect }[] {
  return regionFramesOf(architecture).map(({ region, frames }) => ({ region, rect: frames[0].rect }))
}

function centerOf({ x, y }: Spot): Spot {
  return { x: x + BLOCK_SIZE.width / 2, y: y + BLOCK_SIZE.height / 2 }
}

// 점에서 네모까지. 안이면 0
function distanceTo({ x, y, width, height }: Rect, point: Spot): number {
  return Math.hypot(Math.max(x - point.x, 0, point.x - x - width), Math.max(y - point.y, 0, point.y - y - height))
}
