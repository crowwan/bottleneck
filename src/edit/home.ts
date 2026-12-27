// 자리를 정하지 않고 놓은 요소의 자리 (SPEC-016 "맞는 자리에 놓이기"): 제 틀의 블록들 곁. 순수 함수
import { regionIdOf, type Architecture, type SimElement } from '../sim/architecture'
import { isDeployment } from '../sim/products'
import { fitToward, GRID, misfitsOf, nearestFit, REACH, shifted, type Misfits } from './fit'
import { freeSpot, type Spot } from './footprint'
import { COLUMNS, TIDY_ASIDE, TIDY_COLUMN, TIDY_GAP, TIDY_ROW, zoneOf } from './tidy'

const RIGHT: Spot = { x: GRID, y: 0 }
const LEFT: Spot = { x: -GRID, y: 0 }
const DOWN: Spot = { x: 0, y: GRID }
const UP: Spot = { x: 0, y: -GRID }
const FAR = 10_000 // 이웃한 틀 너머로 가는 거리. 틀이 아무리 커도 그 끝을 지난다

type Way = { readonly start: Spot; readonly step: Spot; readonly reach?: number }

// 제 틀에 블록이 있으면 그 마지막 블록 아래, 없으면 틀의 차례로 이웃한 틀의 곁.
// block 은 놓을 요소이고, 그 자리(x, y)는 요소가 하나도 없을 때의 자리다. 리전이 여럿이면 제 리전의 틀과 틀 밖의 것만 보고 찾는다(SPEC-018). front(앞 요소)를 주면 이웃한 틀의 곁에 놓일 때 그 줄에 맞춘다
export function homeSpot(architecture: Architecture, block: SimElement, front: SimElement | null = null): Spot {
  if (architecture.elements.length === 0) return { x: block.x, y: block.y }
  const { start: beside, step, reach } = wayHome(...nearHome(architecture.elements, block, front))
  const start = freeSpot(architecture.elements, beside, step) // 어디에도 맞는 자리가 없어 여기에 두게 되더라도 다른 블록에 겹치지 않게
  const placed = { ...architecture, elements: [...architecture.elements, { ...block, ...start }] }
  const roomy = fitToward(placed, [block.id], step, { known: misfitsOf(architecture, TIDY_GAP), gap: TIDY_GAP }, reach)
  const known: Misfits = misfitsOf(architecture)
  // 그쪽이 막혔으면(아래에 SQS 가 있어 VPC 가 더 커질 수 없는 때) 가까운 데 아무 쪽이나. 다른 블록을 밀지 않고는 놓을 데가 없으면 그 자리에 둔다
  const shift = roomy ?? nearestFit(placed, [block.id], { known }) ?? nearestFit(placed, [block.id], { known }, REACH * 3) ?? { x: 0, y: 0 }
  return shifted(start, shift)
}

// 다른 리전의 것을 뺀 요소들과, 줄을 맞출 앞 요소. 다른 리전이 있으면 틀 밖의 것(사용자)이 어느 리전의 높이에 있는지 알 수 없어 줄을 맞추지 않는다
function nearHome(elements: readonly SimElement[], block: SimElement, front: SimElement | null): [readonly SimElement[], SimElement, SimElement | null] {
  const region = regionIdOf(block)
  const isOther = (element: SimElement) => region !== null && regionIdOf(element) !== null && regionIdOf(element) !== region
  if (!elements.some(isOther)) return [elements, block, front]
  const own = elements.filter((element) => regionIdOf(element) === region)
  const rowFront = front !== null && regionIdOf(front) === region ? front : null
  return [elements.filter((element) => !isOther(element)), block, rowFront ?? own.reduce<SimElement | null>((top, element) => (top === null || element.y < top.y ? element : top), null)]
}

function wayHome(elements: readonly SimElement[], block: SimElement, front: SimElement | null): Way {
  const zone = zoneOf(block)
  const inZones = elements.filter((element) => zoneOf(element) === zone)
  // 클러스터 틀이 Lambda 를 품지 않게 Deployment 는 Deployment 아래로
  const deployments = isDeployment(block) ? inZones.filter(isDeployment) : []
  const siblings = deployments.length > 0 ? deployments : inZones
  if (siblings.length > 0) {
    const last = siblings.reduce((lowest, element) => (element.y > lowest.y ? element : lowest))
    return { start: { x: last.x, y: last.y + TIDY_ROW }, step: DOWN }
  }

  const byZone = (wanted: string) => elements.filter((element) => zoneOf(element) === wanted)
  // 사용자와 리전 사이는 대개 블록 하나가 들 틈이 없다. 옆으로 찾으면 리전을 지나쳐 가므로 사용자들 아래에 둔다(사이의 열에 놓는 것은 "정리"다, SPEC-019)
  if (zone === 'dns' && byZone('source').length > 0) {
    const last = byZone('source').reduce((lowest, element) => (element.y > lowest.y ? element : lowest))
    return { start: { x: last.x, y: last.y + TIDY_ROW }, step: DOWN }
  }
  if (zone === 'regional') {
    const vpc = [...byZone('private'), ...byZone('public'), ...byZone('data')]
    if (vpc.length > 0) {
      const beside = front ?? vpc[0]
      return { start: { x: beside.x - TIDY_ASIDE, y: Math.max(...vpc.map(({ y }) => y)) + TIDY_ROW }, step: DOWN, reach: FAR }
    }
  }
  // SQS 는 프라이빗 서브넷의 자리에 있는 것으로 치고 양옆을 찾는다
  const column = COLUMNS.findIndex((each) => each === (zone === 'regional' ? 'private' : zone))
  const before = COLUMNS.slice(0, column).reverse().map(byZone).find((found) => found.length > 0)
  if (before) return { start: { x: Math.max(...before.map(({ x }) => x)) + TIDY_COLUMN, y: front?.y ?? topOf(before) }, step: RIGHT, reach: FAR }
  const after = COLUMNS.slice(column + 1).map(byZone).find((found) => found.length > 0)
  if (after) return { start: { x: Math.min(...after.map(({ x }) => x)) - TIDY_COLUMN, y: topOf(after) }, step: LEFT, reach: FAR }
  // SQS 만 있다. 틀 밖의 것은 양옆에, VPC 안의 것은 그 위에
  const [queue] = elements
  if (zone === 'source' || zone === 'dns') return { start: { x: queue.x - TIDY_COLUMN, y: queue.y }, step: LEFT }
  if (zone === 'external') return { start: { x: queue.x + TIDY_COLUMN, y: queue.y }, step: RIGHT }
  return { start: { x: queue.x + TIDY_ASIDE, y: queue.y - TIDY_ROW }, step: UP }
}

function topOf(elements: readonly SimElement[]): number {
  return Math.min(...elements.map(({ y }) => y))
}
