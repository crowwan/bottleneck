// 정리 (SPEC-016 "정리"): 모든 블록을 구성도 모양으로. 열은 왼쪽부터 사용자 | Route 53 | 퍼블릭 | 프라이빗 | 데이터 | 외부 API 이고 SQS 는 VPC 아래 줄이다. 순수 함수.
// 같은 구성이면 늘 같은 결과이고, 정리한 것을 다시 정리하면 그대로다(왼쪽 위 끝의 자리를 지키고, 열 안의 차례는 지금의 위아래를 따른다)
import { diagramFramesOf, type DiagramFrameKind } from '../frames/diagramRects'
import { BADGE_SPACE, blockBoxOf, clusterFrameOf, unionOf } from '../frames/frameRect'
import type { Architecture, SimElement } from '../sim/architecture'
import { isDeployment, PRODUCTS, type NetworkPlace } from '../sim/products'
import { topologyOf } from '../sim/topology'
import { GRID, isMisfit, snap } from './fit'
import type { Rect, Spot } from './footprint'

// 자리를 JS 가 구하므로 값으로 갖는다. 토큰(--tidy-*)과 같은지는 src/styles/tokens.test.ts 가 본다
export const TIDY_ROW = 180 // 위아래 블록의 간격
export const TIDY_COLUMN = 200 // 같은 틀 안에서 옆으로 이어진 블록의 간격
export const TIDY_ASIDE = 240 // SQS 가 넣는 요소에서 왼쪽으로 비키는 거리. 아랫줄의 Deployment 로 올라가는 선이 옆면에 닿는다
export const TIDY_REGION_GAP = 40 // 위아래 리전의 틀 사이(SPEC-018)
export const TIDY_GAP: Spot = { x: 32, y: 12 } // 나란한 틀 사이. 격자에 맞추느라 조금 더 벌어진다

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
  const cells = cellsOf(architecture)
  // Service 이름표가 여럿 쌓이면 클러스터 틀이 한 줄보다 높아진다. 맞을 때까지 띄움을 한 칸씩 늘린다
  let spots = spotsOf(architecture, cells, 0)
  for (let extra = GRID; extra <= GRID * 20 && isMisfit(placedAt(architecture, spots)); extra += GRID) spots = spotsOf(architecture, cells, extra)

  const corner = cornerOf(elements)
  const from = cornerOf([...spots.values()])
  const next = elements.map((element) => {
    const spot = spots.get(element.id) ?? element
    const [x, y] = [spot.x - from.x + snap(corner.x), spot.y - from.y + snap(corner.y)]
    return x === element.x && y === element.y ? element : { ...element, x, y }
  })
  return next.every((element, index) => element === elements[index]) ? architecture : { ...architecture, elements: next }
}

// 열 안에서의 자리: 옆으로 몇째(같은 틀 안에서 이어진 것은 옆으로 놓여 선이 이름표를 지나지 않는다)와 위에서 몇째
type Cell = { readonly column: number; readonly row: number }

function cellsOf(architecture: Architecture): ReadonlyMap<string, Cell> {
  const order = tidyOrder(architecture)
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

function spotsOf(architecture: Architecture, cells: ReadonlyMap<string, Cell>, extra: number): ReadonlyMap<string, Spot> {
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
  const move = (zone: Zone, by: number) => {
    for (const { id } of inZone(zone)) {
      const spot = spots.get(id)
      if (spot) spots.set(id, { ...spot, x: spot.x + by })
    }
  }
  let end: number | null = null
  for (const zone of VPC_COLUMNS) {
    const frame = subnetFrames.get(zone)
    if (frame === undefined) continue
    const by: number = end === null ? -columnOf(zone) * apart : snappedUp(end + gap.x - frame.x)
    move(zone, by)
    end = frame.x + by + frame.width
  }

  placeQueues(architecture, spots, gap)

  // 틀 밖의 것은 리전의 양쪽에
  const region = framesOf(placedAt(within(architecture, (zone) => !OUTSIDE_ZONES.has(zone)), spots)).get('region')
  const externals = boxAround(inZone('external'), spots)
  let left = region
  for (const zone of ['dns', 'source'] as const) {
    const box = boxAround(inZone(zone), spots)
    if (box === null) continue
    const by = left === undefined ? 0 : snappedDown(left.x - gap.x - (box.x + box.width))
    move(zone, by)
    left = { ...box, x: box.x + by }
  }
  const last = region ?? boxAround([...inZone('source'), ...inZone('dns')], spots)
  if (externals && last) move('external', snappedUp(last.x + last.width + gap.x - externals.x))
  return spots
}

// VPC 아래 한 줄. 넣는 요소보다 왼쪽이라, 내려가는 선이 그 요소의 이름표와 아래에 놓인 블록을 비켜 지난다
function placeQueues(architecture: Architecture, spots: Map<string, Spot>, gap: Spot): void {
  const { incoming, outgoing } = topologyOf(architecture)
  const vpc = framesOf(placedAt(within(architecture, (zone) => zone !== 'regional'), spots)).get('vpc')
  const y = vpc ? snappedUp(vpc.y + vpc.height + gap.y + BADGE_SPACE) : 0
  let next = -Infinity
  for (const { id } of tidyOrder(architecture).filter((element) => zoneOf(element) === 'regional')) {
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
