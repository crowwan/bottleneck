// 리전 복제가 만드는 것 (SPEC-018 "리전을 복제하기", SPEC-019 "리전 복제와 만날 때"): 새 리전 · 요소 · 연결과 놓이는 자리. 순수 함수.
// 받을 수 있는지(코드 · 리전의 수)는 명령(commands.ts)이 검사에 묻는다
import { regionFramesOf } from '../frames/diagramRects'
import { blockBoxOf } from '../frames/frameRect'
import { isInRegion, regionIdOf, type Architecture, type Connection, type Region, type RegionCode, type SimElement } from '../sim/architecture'
import { GRID } from './fit'
import type { Rect } from './footprint'
import { connectionId, elementId, regionId } from './ids'
import { TIDY_REGION_GAP } from './tidy'

export type RegionCopy = { readonly architecture: Architecture; readonly region: string; readonly nextId: number }

// id 는 리전 → 요소 → 연결 차례로 받는다
export function withRegionCopy(architecture: Architecture, source: Region, code: RegionCode, nextId: number): RegionCopy {
  const region = regionId(nextId)
  const originals = architecture.elements.filter(isInRegion).filter((element) => element.region === source.id)
  const firstId = nextId + 1
  const copyIdOf = new Map(originals.map(({ id }, index) => [id, elementId(firstId + index)])) // 원래 id → 복제한 것의 id
  const copies = originals.map((original, index) => ({ ...original, id: elementId(firstId + index), region }))
  const firstConnection = firstId + copies.length
  const connections = architecture.connections.flatMap((connection) => copiedConnection(architecture, connection, copyIdOf)).map((connection, index) => ({ ...connection, id: connectionId(firstConnection + index) }))

  // 하나씩 적는다: 리전에 걸린 장애(SPEC-020)는 복제에 따라가지 않는다
  const added = { regions: [{ id: region, code, cluster: source.cluster }], elements: copies, connections }
  const down = dropOf(architecture, added)
  return {
    architecture: {
      ...architecture,
      regions: [...architecture.regions, ...added.regions],
      elements: [...architecture.elements, ...copies.map((copy) => ({ ...copy, y: copy.y + down }))],
      connections: [...architecture.connections, ...connections],
    },
    region,
    nextId: firstConnection + connections.length,
  }
}

// 복제할 연결이면 끝을 복제한 것으로 바꾼 것 하나(id 는 뒤에 새로 준다): 복제한 요소끼리, 외부 API 로 가는 것, Route 53 에서 들어오는 것(새 리전은 예비다).
// 사용자에게서 오는 것과 다른 리전과 오가는 것은 복제하지 않는다
function copiedConnection({ elements }: Architecture, connection: Connection, copyIdOf: ReadonlyMap<string, string>): Connection[] {
  const [from, to] = [copyIdOf.get(connection.from), copyIdOf.get(connection.to)]
  const kindOf = (id: string) => elements.find((element) => element.id === id)?.kind
  if (from !== undefined && to !== undefined) return [{ ...connection, from, to }]
  if (from !== undefined && kindOf(connection.to) === 'externalApi') return [{ ...connection, from }]
  if (to !== undefined && kindOf(connection.from) === 'dns') return [{ ...connection, to, primary: false }]
  return []
}

// 제자리에 겹쳐 놓은 복제를 얼마나 내릴까: 가장 아래에 있는 리전의 틀 아래로 띄우고(리전을 옮겨 두었으면 마지막에 만든 것이 가장 아래가 아닐 수 있다),
// 거기서 틀 밖의 블록(사용자 · Route 53 · 외부 API)을 품게 되면 그 아래로 더 비킨다
function dropOf(architecture: Architecture, added: Pick<Architecture, 'regions' | 'elements' | 'connections'>): number {
  const outer = regionFramesOf(added)[0]?.frames[0].rect
  if (outer === undefined) return 0
  const below = (bottom: number) => Math.ceil((bottom + TIDY_REGION_GAP - outer.y) / GRID) * GRID
  let down = below(Math.max(...regionFramesOf(architecture).map(({ frames }) => bottomOf(frames[0].rect))))
  const others = architecture.elements.filter((element: SimElement) => regionIdOf(element) === null).map(blockBoxOf)
  for (const box of others.sort((a, b) => a.y - b.y)) {
    if (intersects({ ...outer, y: outer.y + down }, box)) down = below(bottomOf(box))
  }
  return down
}

function bottomOf({ y, height }: Rect): number {
  return y + height
}

function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < bottomOf(b) && b.y < bottomOf(a)
}
