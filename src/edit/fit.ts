// 구성도 틀의 어긋남과 맞는 자리 찾기 (SPEC-016 "맞는 자리에 놓이기"). 순수 함수.
// 어긋남은 둘이다: ① 남의 블록이 틀 안에 들어 있다 ② 나란한 틀끼리(서브넷끼리, 클러스터 틀과 Lambda) 겹친다.
// 전에 저장한 문서는 어긋난 채로 열리므로, 놓고 옮길 때는 앞에 없던 어긋남이 생기는지만 본다(known).
// 틀은 드는 블록을 따라 커지므로 자리마다 틀을 다시 구해 본다. 네모를 구하는 곳은 src/canvas 의 diagramRects · frameRect 하나다
import { FRAMES_OF_PLACE, framesAround, type DiagramFrame, type PlacedBox } from '../canvas/diagramRects'
import { blockBoxOf, clusterFrameOf, FRAME_HEAD_H, FRAME_PAD, unionOf } from '../canvas/frameRect'
import type { Architecture } from '../sim/architecture'
import { isDeployment, PRODUCTS } from '../sim/products'
import { BLOCK_SIZE, overlapsAny, type Rect, type Spot } from './footprint'

export type Layout = Pick<Architecture, 'elements' | 'connections'>

// 어긋남 하나하나의 이름("db>public", "private|data"). 앞에도 있던 것인지 견주는 데만 쓴다. 겹치지는 않고 gap 보다 가까운 것은 뒤에 "~" 가 붙는다:
// 가깝기만 하던 것이 겹치면 새로 생긴 어긋남이다
export type Misfits = ReadonlySet<string>

export const GRID = 20 // 놓고 옮기는 격자
export const REACH = BLOCK_SIZE.width * 6 // 맞는 자리를 찾는 거리. 블록 여섯의 폭

// 가까운 격자 자리. 0 쪽으로 반올림한 음수(-6 → -0)는 0 으로 둔다. -0 은 값 비교(Object.is)에서 0 과 달라 제자리 끌기가 단계로 쌓인다
export function snap(value: number): number {
  return Math.round(value / GRID) * GRID || 0
}

const FLUSH: Spot = { x: 0, y: 0 } // 틀끼리 맞닿아도 된다

type Box = PlacedBox & { readonly id: string; readonly deployment: boolean }

export function misfitsOf(layout: Layout, gap: Spot = FLUSH): Misfits {
  const boxes = boxesOf(layout)
  const cluster = clusterFrameOf(layout)
  const frames = framesAround(boxes, cluster)
  return new Set([...strangersIn(boxes, frames, cluster, gap), ...crowdedSubnets(frames, gap)])
}

// 앞에도 있던 어긋남뿐인가. 겹치던 것이 가깝기만 하게 된 것도 새로 생긴 것이 아니다
export function isAllKnown(misfits: Iterable<string>, known: Misfits): boolean {
  for (const misfit of misfits) if (!known.has(misfit) && !(misfit.endsWith('~') && known.has(misfit.slice(0, -1)))) return false
  return true
}

export function isMisfit(layout: Layout): boolean {
  return misfitsOf(layout).size > 0
}

type Search = {
  readonly known: Misfits // 앞에도 있던 어긋남. 이것은 그대로여도 된다
  readonly gap?: Spot // 나란한 틀 사이와 틀 밖의 블록까지 띄울 거리
}

// 옮기거나 놓은 ids 가 지금 자리에서 얼마나 옮겨져야 맞는가. 이미 맞으면 (0, 0) — 블록끼리 겹쳐도 그대로 둔다(SPEC-003).
// 옮겨야 하면 다른 블록과도 겹치지 않는 가장 가까운 격자 자리이고, reach 안에 없으면 null
export function nearestFit(layout: Layout, ids: readonly string[], search: Search, reach = REACH): Spot | null {
  const fits = fitting(layout, ids, search)
  if (fits(FLUSH, { crowded: true })) return FLUSH
  return (reach === REACH ? NEAR_SHIFTS : shiftsWithin(reach)).find((shift) => fits(shift)) ?? null
}

// step 쪽으로 한 걸음씩 가며 처음 맞는 자리(지금 자리도 본다). 블록끼리도 겹치지 않는다. reach 안에 없으면 null
export function fitToward(layout: Layout, ids: readonly string[], step: Spot, search: Search, reach = REACH): Spot | null {
  const fits = fitting(layout, ids, search)
  const steps = Math.floor(reach / Math.hypot(step.x, step.y))
  for (let count = 0; count <= steps; count += 1) {
    const shift = { x: step.x * count, y: step.y * count }
    if (fits(shift)) return shift
  }
  return null
}

// 가까운 것부터. 거리가 같으면 옆이 위아래보다, 오른쪽 · 아래가 먼저다(늘 같은 결과)
function shiftsWithin(reach: number): readonly Spot[] {
  const cells = Math.floor(reach / GRID)
  const line = Array.from({ length: cells * 2 + 1 }, (_, index) => (index - cells) * GRID)
  return line
    .flatMap((x) => line.map((y) => ({ x, y })))
    .filter(({ x, y }) => (x !== 0 || y !== 0) && Math.hypot(x, y) <= reach)
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || Math.abs(a.y) - Math.abs(b.y) || b.x - a.x || b.y - a.y)
}

const NEAR_SHIFTS = shiftsWithin(REACH)

// ids 를 그만큼 옮기면 맞는가. 끄는 동안 움직일 때마다 자리를 수천 군데 보므로 값싼 것부터 가른다:
// 블록끼리의 겹침 → Service 이름표를 뺀 틀(실제보다 작거나 같다) → 실제 틀
function fitting(layout: Layout, ids: readonly string[], { known, gap = FLUSH }: Search) {
  const moving = new Set(ids)
  const boxes = boxesOf(layout)
  const [movedBoxes, otherBoxes] = [boxes.filter(({ id }) => moving.has(id)), boxes.filter(({ id }) => !moving.has(id))]
  const [movedGroups, otherGroups] = [groupsOf(movedBoxes), groupsOf(otherBoxes)]
  const moved = layout.elements.filter(({ id }) => moving.has(id))
  const others = layout.elements.filter(({ id }) => !moving.has(id))
  const at = <Placed extends PlacedBox>(placed: readonly Placed[], shift: Spot) =>
    placed.map((box) => ({ ...box, rect: { ...box.rect, x: box.rect.x + shift.x, y: box.rect.y + shift.y } }))

  return (shift: Spot, { crowded = false } = {}): boolean => {
    if (!crowded && moved.some((element) => overlapsAny(others, shifted(element, shift)))) return false
    const groups = [...otherGroups, ...at(movedGroups, shift)]
    const cluster = leastClusterFrame(groups)
    const frames = framesAround(groups, cluster)
    // 옮긴 블록이 남의 틀에 드는 일이 가장 잦아 먼저 본다
    if (!isAllKnown(strangersIn(at(movedBoxes, shift), frames, cluster, gap), known)) return false
    if (!isAllKnown(crowdedSubnets(frames, gap), known)) return false
    if (!isAllKnown(strangersIn(otherBoxes, frames, cluster, gap), known)) return false
    return isAllKnown(misfitsOf({ ...layout, elements: shiftElements(layout.elements, moving, shift) }, gap), known)
  }
}

type Group = PlacedBox & { readonly deployment: boolean }

// 틀은 감싸는 것들의 바깥 끝만 보므로, 드는 자리마다 하나의 네모로 미리 합쳐 둔다
function groupsOf(boxes: readonly Box[]): Group[] {
  return (['internet', 'regional', 'public', 'private', 'data'] as const).flatMap((network) =>
    [true, false].flatMap((deployment) => {
      const rects = boxes.filter((box) => box.network === network && box.deployment === deployment).map(({ rect }) => rect)
      return rects.length === 0 ? [] : [{ network, deployment, rect: unionOf(rects) }]
    }),
  )
}

export function shiftElements(elements: Architecture['elements'], ids: ReadonlySet<string>, by: Spot): Architecture['elements'] {
  return elements.map((element) => (ids.has(element.id) ? { ...element, ...shifted(element, by) } : element))
}

export function shifted(spot: Spot, by: Spot): Spot {
  return { x: spot.x + by.x, y: spot.y + by.y }
}

function boxesOf({ elements }: Layout): Box[] {
  return elements.map((element) => ({
    id: element.id,
    network: PRODUCTS[element.product].network,
    deployment: isDeployment(element),
    rect: blockBoxOf(element),
  }))
}

// 어긋남 ①: 틀 안에 든 남의 블록. 하나씩 낸다: 받는 쪽이 새로 생긴 어긋남을 하나라도 보면 그만둔다
function* strangersIn(boxes: readonly Box[], frames: readonly DiagramFrame[], cluster: Rect | null, gap: Spot): Generator<string> {
  for (const { id, network, deployment, rect } of boxes) {
    for (const frame of frames) if (!FRAMES_OF_PLACE[network].includes(frame.kind)) if (areClose(rect, frame.rect, gap)) yield named(`${id}>${frame.kind}`, rect, frame.rect)
    if (cluster && !deployment && areClose(rect, cluster, gap)) yield named(`${id}>cluster`, rect, cluster)
  }
}

// 어긋남 ②: 겹친 서브넷끼리
function* crowdedSubnets(frames: readonly DiagramFrame[], gap: Spot): Generator<string> {
  const subnets = frames.filter(({ kind }) => kind !== 'region' && kind !== 'vpc')
  for (const [index, subnet] of subnets.entries()) {
    for (const next of subnets.slice(index + 1)) if (areClose(subnet.rect, next.rect, gap)) yield named(`${subnet.kind}|${next.kind}`, subnet.rect, next.rect)
  }
}

// 겹치지는 않고 가깝기만 하면 뒤에 "~"
function named(name: string, a: Rect, b: Rect): string {
  return areClose(a, b, FLUSH) ? name : `${name}~`
}

// Deployment 의 블록만 감싼 클러스터 틀. Service 이름표와 가장 좁은 폭(FRAME_MIN_W)은 넣지 않아 늘 실제 틀 안이다
function leastClusterFrame(boxes: readonly Group[]): Rect | null {
  const deployments = boxes.filter(({ deployment }) => deployment).map(({ rect }) => rect)
  if (deployments.length === 0) return null
  const { x, y, width, height } = unionOf(deployments)
  return { x: x - FRAME_PAD, y: y - FRAME_HEAD_H, width: width + 2 * FRAME_PAD, height: height + FRAME_HEAD_H + FRAME_PAD }
}

// 두 네모가 겹치거나 gap 보다 가까운가. gap 이 0 이면 맞닿은 것은 아니다
function areClose(a: Rect, b: Rect, gap: Spot): boolean {
  return a.x < b.x + b.width + gap.x && b.x < a.x + a.width + gap.x && a.y < b.y + b.height + gap.y && b.y < a.y + a.height + gap.y
}
