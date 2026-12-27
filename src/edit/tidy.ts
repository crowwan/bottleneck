// 정리 (SPEC-016 "정리"): 모든 블록을 구성도 모양으로. 열은 왼쪽부터 사용자 | Route 53 | 퍼블릭 | 프라이빗 | 데이터 | 외부 API 이고 SQS 는 VPC 아래 줄이다. 순수 함수.
// 리전이 여럿이면(SPEC-018) 리전마다 이 모양으로 놓고 만든 차례대로 위에서 아래로 쌓는다. 틀 밖의 것은 이어진 리전의 높이에 선다.
// 같은 구성이면 늘 같은 결과이고, 정리한 것을 다시 정리하면 그대로다(왼쪽 위 끝의 자리를 지키고, 열 안의 차례는 지금의 위아래를 따른다)
import { diagramFramesOf, type DiagramFrameKind } from '../frames/diagramRects'
import { BADGE_SPACE, blockBoxOf, clusterFrameOf, unionOf } from '../frames/frameRect'
import { regionIdOf, type Architecture, type SimElement } from '../sim/architecture'
import { isDeployment, PRODUCTS, type NetworkPlace } from '../sim/products'
import { topologyOf } from '../sim/topology'
import { GRID, isMisfit, snap } from './fit'
import type { Rect, Spot } from './footprint'

// 자리를 JS 가 구하므로 값으로 갖는다. 토큰(--tidy-*)과 같은지는 src/styles/tokens.test.ts 가 본다
export const TIDY_ROW = 180 // 위아래 블록의 간격
export const TIDY_COLUMN = 200 // 같은 틀 안에서 옆으로 이어진 블록의 간격
export const TIDY_ASIDE = 240 // SQS 가 넣는 요소에서 왼쪽으로 비키는 거리. 아랫줄의 Deployment 로 올라가는 선이 옆면에 닿는다
export const TIDY_GAP: Spot = { x: 32, y: 12 } // 나란한 틀 사이. 격자에 맞추느라 조금 더 벌어진다
export const TIDY_REGION_GAP = 40 // 위아래로 쌓은 리전의 틀 사이(SPEC-018). 격자에 맞추느라 조금 더 벌어진다
export const TIDY_OUTSIDE_GAP = 80 // 사용자와 Route 53 사이. 틀이 사이에 없어 블록끼리의 거리이고, 선이 화살촉만 남지 않는 값이다

// 구성도의 열. SQS(regional)는 열이 아니라 VPC 아래 줄이다
export type Zone = 'source' | 'dns' | 'public' | 'private' | 'data' | 'external' | 'regional'
export const COLUMNS = ['source', 'dns', 'public', 'private', 'data', 'external'] as const satisfies readonly Zone[]
const OUTSIDE_ZONES: ReadonlySet<Zone> = new Set(['source', 'dns', 'external'])
const VPC_COLUMNS = ['public', 'private', 'data'] as const satisfies readonly NetworkPlace[]

export function zoneOf({ product, kind }: Pick<SimElement, 'product' | 'kind'>): Zone {
  const { network } = PRODUCTS[product]
  if (network !== 'internet') return network
  return kind === 'source' || kind === 'dns' ? kind : 'external'
}

export function tidied(architecture: Architecture): Architecture {
  const { elements } = architecture
  if (elements.length === 0) return architecture
  const order = tidyOrder(architecture)
  const regions = architecture.regions.filter(({ id }) => elements.some((element) => regionIdOf(element) === id))
  const spotsWith = regions.length > 1 ? stackedSpots(architecture, regions.map(({ id }) => id), order) : wholeSpots(architecture, order)
  // Service 이름표가 여럿 쌓이면 클러스터 틀이 한 줄보다 높아진다. 맞을 때까지 띄움을 한 칸씩 늘린다
  let spots = spotsWith(0)
  for (let extra = GRID; extra <= GRID * 20 && isMisfit(placedAt(architecture, spots)); extra += GRID) spots = spotsWith(extra)

  const corner = cornerOf(elements)
  const from = cornerOf([...spots.values()])
  const next = elements.map((element) => {
    const spot = spots.get(element.id) ?? element
    const [x, y] = [spot.x - from.x + snap(corner.x), spot.y - from.y + snap(corner.y)]
    return x === element.x && y === element.y ? element : { ...element, x, y }
  })
  return next.every((element, index) => element === elements[index]) ? architecture : { ...architecture, elements: next }
}

// 띄움을 extra 만큼 늘렸을 때의 자리
type SpotsWith = (extra: number) => ReadonlyMap<string, Spot>

function wholeSpots(architecture: Architecture, order: readonly SimElement[]): SpotsWith {
  const cells = cellsOf(architecture, order)
  return (extra) => spotsOf(architecture, order, cells, extra)
}

// 리전이 여럿: 리전마다 따로 놓은 것을 왼쪽 끝을 맞춰 위에서 아래로 쌓고, 틀 밖의 것을 그 양쪽에 세운다
function stackedSpots(architecture: Architecture, regions: readonly string[], order: readonly SimElement[]): SpotsWith {
  const parts = regions.map((region) => {
    const part = partOf(architecture, region)
    return { part, spotsWith: wholeSpots(part, order.filter((element) => regionIdOf(element) === region)) }
  })
  return (extra) => {
    const spots = new Map<string, Spot>()
    const rects: Rect[] = []
    let end = -TIDY_REGION_GAP - extra
    for (const { part, spotsWith } of parts) {
      const loose = spotsWith(extra)
      const frame = framesOf(placedAt(part, loose)).get('region')
      if (frame === undefined) continue
      const by = { x: snappedUp(-frame.x), y: snappedUp(end + TIDY_REGION_GAP + extra - frame.y) }
      for (const [id, spot] of loose) spots.set(id, { x: spot.x + by.x, y: spot.y + by.y })
      rects.push({ ...frame, x: frame.x + by.x, y: frame.y + by.y })
      end = frame.y + by.y + frame.height
    }
    placeOutsideRows(architecture, spots, TIDY_ROW + extra)
    placeOutsideColumns(architecture, spots, unionOf(rects), extra)
    return spots
  }
}

// 리전 하나의 요소와 그 사이의 연결만
function partOf(architecture: Architecture, region: string): Architecture {
  const elements = architecture.elements.filter((element) => regionIdOf(element) === region)
  const ids = new Set(elements.map(({ id }) => id))
  return { ...architecture, elements, connections: architecture.connections.filter(({ from, to }) => ids.has(from) && ids.has(to)) }
}

// 틀 밖의 것이 설 높이: 이어진 것의 줄. 여러 리전에 이어져 있으면 그 가운데이고, 이어진 것이 없으면 맨 아래다.
// 같은 높이에 설 것이 여럿이면 위아래로 고르게 나눠 서고, 그래도 닿으면 아래로 민다. 사용자는 Route 53 의 높이를 따르므로 뒤에 놓는다
function placeOutsideRows(architecture: Architecture, spots: Map<string, Spot>, row: number): void {
  const { incoming, outgoing } = topologyOf(architecture)
  const regionById = new Map(architecture.elements.map((element) => [element.id, regionIdOf(element)]))
  // 리전마다 맨 위의 줄 하나만 본다
  function wishOf(neighbors: readonly string[]): number {
    const tops = new Map<string | null, number>()
    for (const id of neighbors) {
      const y = spots.get(id)?.y
      const region = regionById.get(id) ?? null
      if (y !== undefined) tops.set(region, Math.min(tops.get(region) ?? Infinity, y))
    }
    return tops.size === 0 ? Infinity : (Math.min(...tops.values()) + Math.max(...tops.values())) / 2
  }
  for (const zone of ['dns', 'source', 'external'] as const) {
    const wished = architecture.elements
      .filter((element) => zoneOf(element) === zone)
      .map((element) => ({ element, wish: wishOf(zone === 'external' ? incoming(element.id).map(({ from }) => from) : outgoing(element.id).map(({ to }) => to)) }))
      .sort((a, b) => (a.wish === b.wish ? a.element.y - b.element.y || a.element.x - b.element.x : a.wish - b.wish))
    let next = -Infinity
    for (const wish of new Set(wished.map((each) => each.wish))) {
      const group = wished.filter((each) => each.wish === wish)
      const centered = Number.isFinite(wish) ? snap(wish - ((group.length - 1) * row) / 2) : 0
      let y = Math.max(centered, next)
      for (const { element } of group) {
        spots.set(element.id, { x: 0, y })
        y += row
      }
      next = y
    }
  }
}

// 열 안에서의 자리: 옆으로 몇째(같은 틀 안에서 이어진 것은 옆으로 놓여 선이 이름표를 지나지 않는다)와 위에서 몇째
type Cell = { readonly column: number; readonly row: number }

// order: 놓는 차례(tidyOrder). 리전 하나만 놓을 때도 문서 전체의 이어진 깊이를 따르게 받는다
function cellsOf(architecture: Architecture, order: readonly SimElement[]): ReadonlyMap<string, Cell> {
  const { incoming } = topologyOf(architecture)
  const byId = new Map(order.map((element) => [element.id, element]))
  const cells = new Map<string, Cell>()
  const groupOf = (element: SimElement) => (isDeployment(element) ? 'cluster' : zoneOf(element))

  const columns = new Map<string, number>()
  for (const element of topologyOf(architecture).order) {
    const inGroup = incoming(element.id).filter(({ from }) => {
      const front = byId.get(from)
      return front !== undefined && groupOf(front) === groupOf(element)
    })
    columns.set(element.id, Math.max(0, ...inGroup.map(({ from }) => (columns.get(from) ?? 0) + 1)))
  }

  // 앞 요소와 같은 줄(followsFront)이나 top 에서 시작해 비어 있는 첫 줄에 놓는다. 마지막 줄의 다음을 돌려준다
  function stack(group: readonly SimElement[], top: number, followsFront: boolean): number {
    const taken = new Set<string>()
    let end = top
    for (const { id } of group) {
      const fronts = incoming(id).flatMap(({ from }) => (cells.has(from) ? [cells.get(from)?.row ?? top] : []))
      const column = columns.get(id) ?? 0
      let row = followsFront && fronts.length > 0 ? Math.max(top, Math.min(...fronts)) : top
      while (taken.has(`${column}/${row}`)) row += 1
      taken.add(`${column}/${row}`)
      cells.set(id, { column, row })
      end = Math.max(end, row + 1)
    }
    return end
  }

  const inZone = (zone: Zone) => order.filter((element) => zoneOf(element) === zone)
  stack(inZone('source'), 0, false)
  stack(inZone('dns'), 0, true)
  stack(inZone('public'), 0, false)
  // 클러스터 틀이 Lambda 를 품지 않게 Deployment 는 한 덩어리로 모은다. 첫 Deployment 보다 앞선 Lambda 는 그 위에,
  // 반 칸 왼쪽에 놓는다: SQS 로 내려가는 선이 클러스터 틀의 머리를 지나지 않는다
  const inPrivate = inZone('private')
  const first = inPrivate.findIndex(isDeployment)
  const lambdas = inPrivate.filter((element) => !isDeployment(element))
  const above = lambdas.filter((element) => inPrivate.indexOf(element) < first)
  const clusterTop = stack(above, 0, false)
  if (first > 0) for (const { id } of above) cells.set(id, { ...(cells.get(id) ?? { row: 0 }), column: (columns.get(id) ?? 0) - 0.5 })
  const clusterEnd = stack(inPrivate.filter(isDeployment), clusterTop, false)
  stack(lambdas.filter((element) => !above.includes(element)), clusterEnd, false)
  stack(inZone('data'), 0, true)
  stack(inZone('external'), 0, true)
  return cells
}

// 발생원에서 가까운 것 먼저 → 지금의 위아래 → 왼쪽부터. 발생원에서 닿지 않는 것은 맨 뒤
function tidyOrder(architecture: Architecture): readonly SimElement[] {
  const { order, incoming } = topologyOf(architecture)
  const depths = new Map<string, number>()
  for (const { id, kind } of order) {
    const fronts = incoming(id).map(({ from }) => depths.get(from) ?? Infinity)
    const reached = fronts.filter(Number.isFinite)
    depths.set(id, kind === 'source' ? 0 : reached.length === 0 ? Infinity : Math.max(...reached) + 1)
  }
  const depthOf = ({ id }: SimElement) => depths.get(id) ?? Infinity
  return [...architecture.elements].sort((a, b) => {
    if (depthOf(a) !== depthOf(b)) return depthOf(a) < depthOf(b) ? -1 : 1
    return a.y - b.y || a.x - b.x
  })
}

function spotsOf(architecture: Architecture, order: readonly SimElement[], cells: ReadonlyMap<string, Cell>, extra: number): ReadonlyMap<string, Spot> {
  const gap = { x: TIDY_GAP.x + extra, y: TIDY_GAP.y + extra }
  const spots = new Map<string, Spot>()
  const inZone = (zone: Zone) => architecture.elements.filter((element) => zoneOf(element) === zone)

  // 열마다 멀찍이 떼어 놓고 틀의 네모를 잰 다음, 앞 열의 오른쪽 끝에 붙인다
  const apart = 100_000
  const columnOf = (zone: Zone) => COLUMNS.findIndex((column) => column === zone)
  for (const element of architecture.elements) {
    const { column, row } = cells.get(element.id) ?? { column: 0, row: 0 }
    spots.set(element.id, { x: columnOf(zoneOf(element)) * apart + column * TIDY_COLUMN, y: row * (TIDY_ROW + extra) })
  }
  const loose = placedAt({ ...architecture, elements: architecture.elements.filter((element) => zoneOf(element) !== 'regional') }, spots)
  const subnetFrames = framesOf(loose)
  let end: number | null = null
  for (const zone of VPC_COLUMNS) {
    const frame = subnetFrames.get(zone)
    if (frame === undefined) continue
    const by: number = end === null ? -columnOf(zone) * apart : snappedUp(end + gap.x - frame.x)
    moveAside(inZone(zone), spots, by)
    end = frame.x + by + frame.width
  }

  placeQueues(architecture, order, spots, gap)
  const region = framesOf(placedAt(within(architecture, (zone) => !OUTSIDE_ZONES.has(zone)), spots)).get('region')
  placeOutsideColumns(architecture, spots, region, extra)
  return spots
}

function moveAside(elements: readonly SimElement[], spots: Map<string, Spot>, by: number): void {
  for (const { id } of elements) {
    const spot = spots.get(id)
    if (spot) spots.set(id, { ...spot, x: spot.x + by })
  }
}

// 틀 밖의 것은 리전(여럿이면 모두를 감싼 네모)의 양쪽에. 높이는 이미 정해져 있다
function placeOutsideColumns(architecture: Architecture, spots: Map<string, Spot>, region: Rect | undefined, extra: number): void {
  const inZone = (zone: Zone) => architecture.elements.filter((element) => zoneOf(element) === zone)
  const gap = TIDY_GAP.x + extra
  let [left, beside] = [region, gap] // 다음 열이 붙을 것과 거기서 띄울 거리
  for (const zone of ['dns', 'source'] as const) {
    const box = boxAround(inZone(zone), spots)
    if (box === null) continue
    const by = left === undefined ? 0 : snappedDown(left.x - beside - (box.x + box.width))
    moveAside(inZone(zone), spots, by)
    left = { ...box, x: box.x + by }
    beside = TIDY_OUTSIDE_GAP + extra
  }
  const last = region ?? boxAround([...inZone('source'), ...inZone('dns')], spots)
  const externals = boxAround(inZone('external'), spots)
  if (externals && last) moveAside(inZone('external'), spots, snappedUp(last.x + last.width + gap - externals.x))
}

// VPC 아래 한 줄. 넣는 요소보다 왼쪽이라, 내려가는 선이 그 요소의 이름표와 아래에 놓인 블록을 비켜 지난다
function placeQueues(architecture: Architecture, order: readonly SimElement[], spots: Map<string, Spot>, gap: Spot): void {
  const { incoming, outgoing } = topologyOf(architecture)
  const vpc = framesOf(placedAt(within(architecture, (zone) => zone !== 'regional'), spots)).get('vpc')
  const y = vpc ? snappedUp(vpc.y + vpc.height + gap.y + BADGE_SPACE) : 0
  let next = -Infinity
  for (const { id } of order.filter((element) => zoneOf(element) === 'regional')) {
    const neighbor = spots.get(incoming(id)[0]?.from ?? outgoing(id)[0]?.to ?? '')
    const wished: number = vpc ? (neighbor?.x ?? snap(vpc.x) + TIDY_ASIDE) - TIDY_ASIDE : 0
    const x = Math.max(wished, next)
    spots.set(id, { x, y })
    next = x + TIDY_COLUMN
  }
}

function within(architecture: Architecture, includes: (zone: Zone) => boolean): Architecture {
  return { ...architecture, elements: architecture.elements.filter((element) => includes(zoneOf(element))) }
}

function placedAt(architecture: Architecture, spots: ReadonlyMap<string, Spot>): Architecture {
  return { ...architecture, elements: architecture.elements.map((element) => ({ ...element, ...spots.get(element.id) })) }
}

function framesOf(architecture: Architecture): ReadonlyMap<DiagramFrameKind, Rect> {
  return new Map(diagramFramesOf(architecture.elements, clusterFrameOf(architecture)).map(({ kind, rect }) => [kind, rect]))
}

function boxAround(elements: readonly SimElement[], spots: ReadonlyMap<string, Spot>): Rect | null {
  return elements.length === 0 ? null : unionOf(elements.map((element) => blockBoxOf({ ...element, ...spots.get(element.id) })))
}

function cornerOf(spots: readonly Spot[]): Spot {
  return { x: Math.min(...spots.map(({ x }) => x)), y: Math.min(...spots.map(({ y }) => y)) }
}

const snappedUp = (value: number): number => Math.ceil(value / GRID) * GRID || 0
const snappedDown = (value: number): number => Math.floor(value / GRID) * GRID || 0
