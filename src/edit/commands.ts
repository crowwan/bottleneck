// 고치는 명령 (SPEC-003): (아키텍처, 명령, 세는 값) → 새 아키텍처 또는 받지 않은 이유
// 받은 값은 고치지 않고 새 값으로 돌려준다. 받을 수 없는 명령은 던지지 않고 이유 코드로 돌려준다
// 이을 수 있는지·값의 범위는 src/sim/validate.ts 가 기준이다: 바꾼 아키텍처를 검사해 바꾼 요소·연결의 첫 문제를 이유로 쓴다
import {
  createConnection,
  firstRegionOf,
  isInRegion,
  KINDS,
  regionIdOf,
  regionOf,
  withoutEmptyRegions,
  type Architecture,
  type ComputeSettings,
  type Connection,
  type InstanceType,
  type Kind,
  type KindSettings,
  type NodeScaleMethod,
  type NodeSettings,
  type PodScaleMethod,
  type Region,
  type RegionCode,
  type SimElement,
} from '../sim/architecture'
import type { Outage } from '../sim/failover'
import { NODE_METHOD_DEFAULTS, POD_METHOD_DEFAULTS } from '../sim/methods'
import { DEFAULT_NAME_LANGUAGE, NAME_LANGUAGES, type NameLanguage } from '../sim/names'
import { createElement, isProductId, productNameOf, PRODUCTS, type ProductId } from '../sim/products'
import { validateArchitecture, type Problem, type ProblemCode } from '../sim/validate'
import { GRID, isAllKnown, misfitsOf, nearestFit, shiftElements, shifted, snap, type Misfits } from './fit'
import { freeSpot, overlapsAny, type Spot } from './footprint'
import { homeSpot } from './home'
import { connectionId, elementId, firstUnusedNumber } from './ids'
import { withRegionCopy } from './regionCopy'
import { regionAt, withRegions } from './regions'
import { tidied, TIDY_COLUMN, TIDY_ROW } from './tidy'

export type ConnectionValues = Pick<Connection, 'share' | 'timeout' | 'retries'>

// 파드 쪽(Deployment 하나의 것)인가 노드 쪽(그 리전의 클러스터의 것, SPEC-010 · 018)인가와 그쪽의 방식
export type ScaleMethodChange =
  | { readonly target: 'pods'; readonly id: string; readonly method: PodScaleMethod }
  | { readonly target: 'nodes'; readonly region: string; readonly method: NodeScaleMethod }

// 끼워 넣을 것(SPEC-015): 놓을 종류, 또는 캔버스에 있던 이어진 것이 없는 블록의 id
export type Insertable = { readonly kind: Kind } | { readonly id: string }

export type EditCommand =
  // 끌어다 놓기: 그 종류의 첫 제품, 이름에 번호, 20px 격자, 이미 있는 블록과 겹치면 (20, 20)씩 비킴.
  // 구성도 틀이 어긋나면 가장 가까운 맞는 자리로 가고, 가까이 없으면 제 틀의 블록들 곁으로(SPEC-016).
  // 놓은 곳의 리전에 든다(SPEC-018)
  | { readonly type: 'addElement'; readonly kind: Kind; readonly x: number; readonly y: number }
  // 자리를 정하지 않고 놓기(놓기 줄 누르기 · 숫자 키, SPEC-016): 제 틀의 블록들 곁에. 요소가 하나도 없으면 x, y 에.
  // region: 들 리전(id, SPEC-018). 없으면 첫 리전
  | { readonly type: 'addAtHome'; readonly kind: Kind; readonly x: number; readonly y: number; readonly region?: string }
  // 정리(SPEC-016): 모든 블록을 구성도 모양으로. 이미 그 모양이면 그대로다
  | { readonly type: 'tidy' }
  // 같이 옮기기: 첫 id 의 요소가 20px 격자에 맞게, 나머지도 똑같은 차이만큼(서로의 자리 차이는 그대로).
  // regions: 옮기며 리전도 바꿀 것(요소의 id → 리전의 id, SPEC-018). 연결은 그대로이고, 비게 된 리전은 사라진다
  | { readonly type: 'moveElements'; readonly ids: readonly string[]; readonly dx: number; readonly dy: number; readonly regions?: ReadonlyMap<string, string> }
  // 잇기: 방식은 끝의 종류로, 값은 연결 기본값
  | { readonly type: 'connect'; readonly from: string; readonly to: string }
  // ＋: 앞 요소의 오른쪽 한 칸(겹치면 아래로 한 줄씩)에 놓고 앞 요소에서 잇는다. 그 자리에서 틀이 어긋나면 제 틀의 블록들 곁에(SPEC-016)
  | { readonly type: 'addConnected'; readonly from: string; readonly kind: Kind }
  // 끼워 넣기(SPEC-015): 연결 A → B 를 지우고 A → 요소 → B 로 잇는다. 앞쪽 연결이 있던 연결의 값을 물려받고 뒤쪽은 기본값이다.
  // 자리는 앞뒤 블록의 한가운데다. 겹치면 연결과 수직인 쪽(아래나 오른쪽)으로 20px 씩 비키고, 틀이 어긋나면 가장 가까운 맞는 자리로(SPEC-016)
  | { readonly type: 'insertElement'; readonly connection: string; readonly element: Insertable }
  // 같이 지우기: 닿은 연결도, 요소가 하나도 남지 않은 리전도(마지막 하나는 남는다, SPEC-018)
  | { readonly type: 'removeElements'; readonly ids: readonly string[] }
  | { readonly type: 'removeConnection'; readonly id: string }
  // 복제: 요소와 그 사이의 연결을 설정째. 전체를 (40, 40) 옮기고 이미 있는 블록과 겹치면 (40, 40)씩 더. 틀이 어긋나면 묶음째 가장 가까운 맞는 자리로(SPEC-016)
  | { readonly type: 'duplicate'; readonly ids: readonly string[] }
  | { readonly type: 'rename'; readonly id: string; readonly name: string }
  // 제품 바꾸기: 설정값은 새 제품의 기본값, 제품 이름이던 이름만 따라 바뀜
  | { readonly type: 'changeProduct'; readonly id: string; readonly product: ProductId }
  // 설정값 바꾸기(발생원의 초당 양도 이 명령). 종류와 설정값을 통째로 준다
  | { readonly type: 'setSettings'; readonly id: string; readonly change: KindSettings }
  // 확장 방식 바꾸기(SPEC-008): 그 방식의 표에 있는 값만 기본값으로 채운다. 이미 그 방식이면 그대로. 자동 확장이 없으면 kindMismatch
  | ({ readonly type: 'setScaleMethod' } & ScaleMethodChange)
  // 인스턴스 종류 바꾸기(SPEC-012): 그 리전의 클러스터의 다른 노드 설정은 그대로
  | { readonly type: 'setInstanceType'; readonly region: string; readonly instanceType: InstanceType }
  // 그 리전의 클러스터의 노드 설정 바꾸기(SPEC-010). 통째로 준다
  | { readonly type: 'setNodes'; readonly region: string; readonly nodes: NodeSettings }
  // 시험 길이 바꾸기(SPEC-005). 고를 수 있는 길이(DURATIONS)가 아니면 unknownDuration. 그 길이 뒤에 시작하던 장애와 배포는 시작을 그 길이로 맞춘다(SPEC-020 · 024). 모양은 setSettings(발생원)로 바꾼다
  | { readonly type: 'setDuration'; readonly duration: number }
  | { readonly type: 'setConnectionValues'; readonly id: string; readonly values: ConnectionValues }
  // 정책에 딸린 값(SPEC-019). 둘 다 Route 53 에서 나가는 연결에만, 아니면 kindMismatch. 정책 자체는 setSettings 로 바꾼다
  | { readonly type: 'setWeight'; readonly id: string; readonly weight: number }
  | { readonly type: 'setPrimary'; readonly id: string } // 이 연결의 리전을 주로. 같은 Route 53 의 나머지는 예비가 된다
  // 리전 복제(SPEC-018): 요소와 그 사이의 연결, 외부 API 로 가는 연결, Route 53 에서 들어오는 연결(예비로, SPEC-019), 클러스터의 설정이 이 코드의 새 리전에 생긴다.
  // 마지막 리전의 틀 아래에 같은 모양으로 놓인다(regionCopy.ts). 쓰고 있는 코드면 duplicateRegion, 이미 셋이면 regionCount
  | { readonly type: 'copyRegion'; readonly region: string; readonly code: RegionCode }
  // 리전 지우기: 그 리전의 요소와 닿은 연결 모두. 하나뿐이면 regionCount
  | { readonly type: 'removeRegion'; readonly region: string }
  // 리전의 코드 바꾸기: 요소와 자리는 그대로. 쓰고 있는 코드면 duplicateRegion
  | { readonly type: 'setRegionCode'; readonly region: string; readonly code: RegionCode }
  // 리전(id)의 장애(SPEC-020). 통째로 주고, 끄면 null. 상태 확인의 값은 setSettings(Route 53)로 바꾼다
  | { readonly type: 'setOutage'; readonly region: string; readonly outage: Outage | null }

// 받지 않은 이유. 검사의 문제 코드(짝·이미 이어짐·순환·자기 자신·범위·최소>최대·없는 요소·모양·시험 길이)에 명령의 것을 더한다
export type RejectReason = ProblemCode | 'unknownConnection' | 'kindMismatch' | 'emptyName' | 'alreadyConnected'

// 명령으로 새로 생긴 요소·연결의 id (화면이 새 요소를 고를 때 쓴다)
export type Created = {
  readonly elementId: string | null
  readonly connectionId: string | null
  readonly duplicatedIds: readonly string[] // 복제로 생긴 요소들. 아키텍처에 있는 차례
  readonly regionId: string | null // 리전 복제로 생긴 리전
}

export type CommandResult =
  | { readonly ok: true; readonly architecture: Architecture; readonly created: Created; readonly nextId: number }
  // field: 범위 문제면 값 이름(hitRate, autoscale.min, timeout …), 그 밖은 null 이거나 검사의 값 이름
  | { readonly ok: false; readonly reason: RejectReason; readonly field: string | null }

const NUDGE = { x: GRID, y: GRID } // 겹치면 비키는 한 칸
const DUPLICATE_STEP = { x: 40, y: 40 } // 복제한 것을 옮기는 한 칸
const PLUS_COLUMN = TIDY_COLUMN // ＋ 로 놓는 오른쪽 한 칸
const PLUS_ROW = TIDY_ROW // ＋ 자리가 겹치면 내려가는 한 줄

const NOTHING_CREATED: Created = { elementId: null, connectionId: null, duplicatedIds: [], regionId: null }

// language: 새로 생기는 이름(새 요소 · 제품을 바꾼 요소)의 언어(SPEC-021)
export function applyCommand(architecture: Architecture, command: EditCommand, nextId: number, language: NameLanguage = DEFAULT_NAME_LANGUAGE): CommandResult {
  switch (command.type) {
    case 'addElement': {
      const placed = placeNear(architecture, command.kind, { x: snap(command.x), y: snap(command.y) }, nextId, language)
      return changed(placed.architecture, { ...NOTHING_CREATED, elementId: placed.id }, nextId + 1)
    }
    case 'addAtHome': {
      const region = command.region ?? firstRegionOf(architecture).id
      if (!hasRegion(architecture, region)) return rejected('unknownRegion')
      const placed = placeAtHome(architecture, command.kind, region, { x: snap(command.x), y: snap(command.y) }, nextId, language)
      return changed(placed.architecture, { ...NOTHING_CREATED, elementId: placed.id }, nextId + 1)
    }
    case 'tidy':
      return changed(tidied(architecture), NOTHING_CREATED, nextId)
    case 'moveElements':
      return moveElements(architecture, command.ids, { x: command.dx, y: command.dy }, command.regions ?? NO_REGIONS, nextId)
    case 'connect':
      return connect(architecture, command.from, command.to, nextId)
    case 'addConnected':
      return addConnected(architecture, command.from, command.kind, nextId, language)
    case 'insertElement':
      return insertElement(architecture, command.connection, command.element, nextId, language)
    case 'removeElements':
      return removeElements(architecture, command.ids, nextId)
    case 'removeConnection':
      if (!architecture.connections.some((connection) => connection.id === command.id)) return rejected('unknownConnection')
      return changed(
        { ...architecture, connections: architecture.connections.filter((connection) => connection.id !== command.id) },
        NOTHING_CREATED,
        nextId,
      )
    case 'duplicate':
      return duplicate(architecture, command.ids, nextId)
    case 'rename':
      if (command.name.trim() === '') return rejected('emptyName')
      return updateElement(architecture, command.id, (element) => ({ ...element, name: command.name }), nextId)
    case 'changeProduct':
      return changeProduct(architecture, command.id, command.product, nextId, language)
    case 'setSettings':
      return setSettings(architecture, command.id, command.change, nextId)
    case 'setScaleMethod':
      return command.target === 'pods'
        ? setPodMethod(architecture, command.id, command.method, nextId)
        : setNodes(architecture, command.region, (nodes) => withNodeMethod(nodes, command.method), nextId)
    case 'setInstanceType':
      return setNodes(architecture, command.region, (nodes) => ({ ...nodes, instanceType: command.instanceType }), nextId)
    case 'setNodes':
      return setNodes(architecture, command.region, () => command.nodes, nextId)
    case 'setDuration':
      return checked(withDuration(architecture, command.duration), 'architecture', null, NOTHING_CREATED, nextId)
    case 'setConnectionValues':
      return setConnectionValues(architecture, command.id, command.values, nextId)
    case 'setWeight':
      return updateRoutes(architecture, command.id, (connection) => (connection.id === command.id ? { ...connection, weight: command.weight } : connection), nextId)
    case 'setPrimary':
      return updateRoutes(architecture, command.id, (connection) => ({ ...connection, primary: connection.id === command.id }), nextId)
    case 'copyRegion':
      return copyRegion(architecture, command.region, command.code, nextId)
    case 'removeRegion':
      return removeRegion(architecture, command.region, nextId)
    case 'setRegionCode':
      return setRegionCode(architecture, command.region, command.code, nextId)
    case 'setOutage':
      return setOutage(architecture, command.region, command.outage, nextId)
  }
}

// 요소 하나에서 뒤에 이을 수 있는 종류(＋ 판). ＋ 명령이 받아들여지는 종류만 고르므로 규칙은 검사 한 곳에 있다
export function connectableKinds(architecture: Architecture, fromId: string): Kind[] {
  const nextId = firstUnusedNumber(architecture)
  return KINDS.filter((kind) => applyCommand(architecture, { type: 'addConnected', from: fromId, kind }, nextId).ok)
}

// 끌어 잇기(SPEC-003 "잇기"): from 에서 끄는 동안 이을 수 없는 요소와 그 이유. 자기 자신도 들어 있다(selfConnection).
// 잇기 명령이 받아들여지지 않는 요소를 모으므로 규칙은 검사 한 곳에 있다
export function connectBlockers(architecture: Architecture, fromId: string): ReadonlyMap<string, RejectReason> {
  const nextId = firstUnusedNumber(architecture)
  const blockers = new Map<string, RejectReason>()
  for (const element of architecture.elements) {
    const result = applyCommand(architecture, { type: 'connect', from: fromId, to: element.id }, nextId)
    if (!result.ok) blockers.set(element.id, result.reason)
  }
  return blockers
}

// 이 연결에 끼울 수 있는가(SPEC-015). A → 요소와 요소 → B 를 다 이을 수 있어야 한다. 끼워 넣기 명령이 받아들이는지로 물으므로 규칙은 검사 한 곳에 있다
export function canInsert(architecture: Architecture, connection: string, what: Insertable): boolean {
  return applyCommand(architecture, { type: 'insertElement', connection, element: what }, firstUnusedNumber(architecture)).ok
}

export type ConnectionEnds = { readonly from: SimElement; readonly to: SimElement }

// 연결의 앞뒤 요소. 없는 연결이면 null
export function endsOf(architecture: Architecture, connection: string): ConnectionEnds | null {
  const found = architecture.connections.find(({ id }) => id === connection)
  const from = architecture.elements.find(({ id }) => id === found?.from)
  const to = architecture.elements.find(({ id }) => id === found?.to)
  return from && to ? { from, to } : null
}

function changed(architecture: Architecture, created: Created, nextId: number): CommandResult {
  return { ok: true, architecture, created, nextId }
}

function rejected(reason: RejectReason, field: string | null = null): CommandResult {
  return { ok: false, reason, field }
}

// 바꾼 아키텍처를 검사해, 바꾼 요소·연결(시험 길이·클러스터면 아키텍처, id 는 null)에 문제가 있으면 그 첫 문제를 이유로 돌려준다
function checked(
  architecture: Architecture,
  target: Problem['target'],
  id: string | null,
  created: Created,
  nextId: number,
): CommandResult {
  const problem = validateArchitecture(architecture).find((candidate) => candidate.target === target && candidate.id === id)
  return problem === undefined ? changed(architecture, created, nextId) : rejected(problem.code, problem.field)
}

// ids 를 가장 가까운 맞는 자리로 옮긴 아키텍처(SPEC-016). 이미 맞으면 그대로, 가까이 없으면 null
function fittedNear(architecture: Architecture, ids: readonly string[], known: Misfits): Architecture | null {
  const shift = nearestFit(architecture, ids, { known })
  if (shift === null) return null
  return shift.x === 0 && shift.y === 0 ? architecture : { ...architecture, elements: shiftElements(architecture.elements, new Set(ids), shift) }
}

// 놓은 자리에. 틀이 맞으면 겹친 블록만 비키고, 어긋나면 놓은 자리에서 가장 가까운 맞는 자리로. 가까이 없으면 새 요소는 돌아갈 자리가 없으므로 제 틀의 곁에
function placeNear(architecture: Architecture, kind: Kind, spot: Spot, nextId: number, language: NameLanguage) {
  const known = misfitsOf(architecture)
  const region = regionAt(architecture, spot)
  const dropped = placeElement(architecture, kind, region, spot, nextId, language)
  const placed = isAllKnown(misfitsOf(dropped.architecture), known) ? placeElement(architecture, kind, region, freeSpot(architecture.elements, spot, NUDGE), nextId, language) : dropped
  const fitted = fittedNear(placed.architecture, [placed.id], known)
  return fitted ? { ...placed, architecture: fitted } : placeAtHome(architecture, kind, region, spot, nextId, language)
}

// 제 틀의 블록들 곁에 놓는다. empty(앞 요소를 통째로 받기도 해 x · y 만 쓴다. id 까지 옮겨 가면 자리를 찾을 때 그 요소도 같이 움직인다): 요소가 하나도 없을 때의 자리. front: 이어 놓을 앞 요소
function placeAtHome(architecture: Architecture, kind: Kind, region: string, empty: Spot, nextId: number, language: NameLanguage, front: SimElement | null = null) {
  const block = createElement(firstProductOf(kind), { id: '', name: '', x: empty.x, y: empty.y }, region)
  return placeElement(architecture, kind, region, homeSpot(architecture, block, front), nextId, language)
}

// 이어 놓거나 끼운 요소의 리전(SPEC-018): 앞 요소의 리전, 앞이 틀 밖의 것이면 뒤 요소의 리전. 둘 다 아니면 null
function regionBetween({ from, to }: { readonly from: SimElement; readonly to?: SimElement }): string | null {
  return regionIdOf(from) ?? (to ? regionIdOf(to) : null)
}

function hasRegion({ regions }: Architecture, regionId: string): boolean {
  return regions.some(({ id }) => id === regionId)
}

// 그 종류를 놓으면 되는 제품
export function firstProductOf(kind: Kind): ProductId {
  const product = Object.keys(PRODUCTS)
    .filter(isProductId)
    .find((id) => PRODUCTS[id].kind === kind)
  if (product === undefined) throw new Error(`제품 표에 ${kind} 제품이 없다`)
  return product
}

// 같은 이름이 있으면 뒤에 번호를 붙인다(EKS, EKS 2, EKS 3). 비어 있는 가장 작은 번호
function uniqueName(takenNames: readonly string[], base: string): string {
  if (!takenNames.includes(base)) return base
  let number = 2
  while (takenNames.includes(`${base} ${number}`)) number += 1
  return `${base} ${number}`
}

// 제품 이름 그대로이거나 거기에 번호만 붙은 이름인가
function isNumberedName(name: string, productName: string): boolean {
  if (name === productName) return true
  return name.startsWith(`${productName} `) && /^\d+$/.test(name.slice(productName.length + 1))
}

// 요소의 이름이 제품 이름(번호 포함)이면 그 제품 이름, 아니면 null. 다른 언어의 화면에서 놓은 것일 수 있어 모든 언어의 이름과 견준다(SPEC-021)
function productNameIn({ name, product }: SimElement): string | null {
  return NAME_LANGUAGES.map((language) => productNameOf(product, language)).find((productName) => isNumberedName(name, productName)) ?? null
}

// 그 종류를 놓으면 붙을 이름(첫 제품 이름, 같은 이름이 있으면 번호). 놓기 줄에서 끄는 동안의 요소도 이 이름을 보인다
export function newElementName(architecture: Architecture, kind: Kind, language: NameLanguage = DEFAULT_NAME_LANGUAGE): string {
  return uniqueName(
    architecture.elements.map((element) => element.name),
    productNameOf(firstProductOf(kind), language),
  )
}

// region: 들 리전(id). 틀 밖의 종류면 쓰지 않는다
function placeElement(architecture: Architecture, kind: Kind, region: string, spot: Spot, nextId: number, language: NameLanguage) {
  const product = firstProductOf(kind)
  const id = elementId(nextId)
  const element = createElement(product, { id, name: newElementName(architecture, kind, language), ...spot }, region)
  return { id, architecture: { ...architecture, elements: [...architecture.elements, element] } }
}

function connect(architecture: Architecture, from: string, to: string, nextId: number): CommandResult {
  const id = connectionId(nextId)
  const next = { ...architecture, connections: [...architecture.connections, createConnection(id, from, to)] }
  return checked(next, 'connection', id, { ...NOTHING_CREATED, connectionId: id }, nextId + 1)
}

// 요소와 연결이 한 번에 생긴다(되돌리기 한 단계)
function addConnected(architecture: Architecture, fromId: string, kind: Kind, nextId: number, language: NameLanguage): CommandResult {
  const from = architecture.elements.find((element) => element.id === fromId)
  if (from === undefined) return rejected('unknownElement')
  const connection = connectionId(nextId + 1)
  const linked = withConnections(architecture, createConnection(connection, fromId, elementId(nextId)))
  const spot = freeSpot(linked.elements, { x: from.x + PLUS_COLUMN, y: from.y }, { x: 0, y: PLUS_ROW })
  const region = regionBetween({ from }) ?? firstRegionOf(architecture).id
  const beside = placeElement(linked, kind, region, spot, nextId, language)
  const fits = isAllKnown(misfitsOf(beside.architecture), misfitsOf(linked))
  const placed = fits ? beside : placeAtHome(linked, kind, region, spot, nextId, language, from)
  return checked(placed.architecture, 'connection', connection, { ...NOTHING_CREATED, elementId: placed.id, connectionId: connection }, nextId + 2)
}

// 곧 놓을 요소의 연결을 먼저 넣는다. 클러스터 틀은 들어오는 연결의 Service 이름표만큼 넓어지므로, 잇기 전의 틀로 자리를 고르면 이은 뒤에 어긋난다(#331).
// 끝의 요소가 아직 없는 연결은 틀을 구할 때 없는 것과 같다
function withConnections(architecture: Architecture, ...added: readonly Connection[]): Architecture {
  return { ...architecture, connections: [...architecture.connections, ...added] }
}

// 연결을 지우고, 요소를 그 사이에 두고, 둘을 잇는 것이 한 번에 된다(되돌리기 한 단계)
function insertElement(architecture: Architecture, connection: string, what: Insertable, nextId: number, language: NameLanguage): CommandResult {
  const replaced = architecture.connections.find(({ id }) => id === connection)
  const ends = endsOf(architecture, connection)
  if (replaced === undefined || ends === null) return rejected('unknownConnection')
  const id = 'kind' in what ? elementId(nextId) : what.id
  const [front, back] = [connectionId(nextId + 1), connectionId(nextId + 2)]
  const opened = withConnections(
    { ...architecture, connections: architecture.connections.filter((each) => each !== replaced) },
    { ...replaced, id: front, to: id },
    createConnection(back, id, replaced.to),
  )

  const between = regionBetween(ends)
  const region = between ?? firstRegionOf(architecture).id
  const placed = 'kind' in what ? placeElement(opened, what.kind, region, spotBetween(opened, ends), nextId, language) : moveBetween(opened, ends, what.id, between)
  if (placed === null) return rejected('unknownElement')
  // 이어진 것이 하나도 없는 블록만 끼운다. 새 요소에는 이어진 것이 없다
  if (architecture.connections.some(({ from, to }) => from === id || to === id)) return rejected('alreadyConnected')

  // 끼우는 것은 되지 않는 일이 없어야 하므로, 가까이에 맞는 자리가 없으면 새 요소는 제 틀의 곁에, 있던 블록은 앞뒤 사이에 그대로 둔다
  // 끌어온 블록은 놓은 자리에서 이미 어긋나 있을 수 있으므로, 그 블록이 없을 때의 어긋남과 견준다
  const others = { ...opened, elements: opened.elements.filter((element) => element.id !== id) }
  const fitted =
    fittedNear(placed.architecture, [id], misfitsOf(others)) ??
    ('kind' in what ? placeAtHome(opened, what.kind, region, ends.from, nextId, language, ends.from).architecture : placed.architecture)

  const checkedFront = checked(fitted, 'connection', front, NOTHING_CREATED, nextId)
  if (!checkedFront.ok) return checkedFront
  return checked(fitted, 'connection', back, { ...NOTHING_CREATED, elementId: 'kind' in what ? id : null }, nextId + 3)
}

// 끼운 요소의 자리: 앞뒤 블록의 한가운데. 겹치면 연결과 수직인 쪽(가로로 이어졌으면 바로 아래, 세로면 바로 오른쪽)으로 비킨다.
// 오른쪽 아래로 비키면(NUDGE) 뒤 블록을 지나쳐 흐름이 되돌아가는 것처럼 보인다
function spotBetween(architecture: Architecture, { from, to }: ConnectionEnds): Spot {
  const isSideways = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)
  const middle = { x: snap((from.x + to.x) / 2), y: snap((from.y + to.y) / 2) }
  return freeSpot(architecture.elements, middle, isSideways ? { x: 0, y: GRID } : { x: GRID, y: 0 })
}

// 캔버스에 있던 블록을 앞뒤 사이로, 그 리전(region)으로 옮긴다. 앞뒤가 모두 틀 밖이면(null) 제 리전에 남는다. 자기 자신은 비키지 않는다. 없는 블록이면 null
function moveBetween(architecture: Architecture, ends: ConnectionEnds, id: string, region: string | null) {
  const block = architecture.elements.find((element) => element.id === id)
  if (block === undefined) return null
  const others = { ...architecture, elements: architecture.elements.filter((element) => element !== block) }
  const moved = replaceElement(architecture, { ...block, ...spotBetween(others, ends) })
  return { id, architecture: region === null ? moved : withoutEmptyRegions(withRegions(moved, new Map([[id, region]]))) }
}

// 여럿짜리 명령이 받는 목록인가: 하나 이상이고 모두 있는 요소다. 아니면 명령은 아무것도 고치지 않는다
function allExist(architecture: Architecture, ids: readonly string[]): boolean {
  return ids.length > 0 && ids.every((id) => architecture.elements.some((element) => element.id === id))
}

// 저마다 격자에 맞추면 격자를 벗어난 자리(파일에서 온 값)에서 서로의 차이가 달라지므로, 첫 요소만 맞추고 나머지는 그 차이를 따른다
function moveElements(architecture: Architecture, ids: readonly string[], by: Spot, regions: ReadonlyMap<string, string>, nextId: number): CommandResult {
  const anchor = architecture.elements.find((element) => element.id === ids[0])
  if (anchor === undefined || !allExist(architecture, ids)) return rejected('unknownElement')
  if (![...regions.values()].every((region) => hasRegion(architecture, region))) return rejected('unknownRegion')
  const target = { x: snap(anchor.x + by.x), y: snap(anchor.y + by.y) }
  const elements = architecture.elements.map((element) =>
    ids.includes(element.id)
      ? { ...element, x: element.x - anchor.x + target.x, y: element.y - anchor.y + target.y }
      : element,
  )
  const moved = { ...architecture, elements }
  return changed(regions.size === 0 ? moved : withoutEmptyRegions(withRegions(moved, regions)), NOTHING_CREATED, nextId)
}

const NO_REGIONS: ReadonlyMap<string, string> = new Map()

function removeElements(architecture: Architecture, ids: readonly string[], nextId: number): CommandResult {
  if (!allExist(architecture, ids)) return rejected('unknownElement')
  const left = {
    ...architecture,
    elements: architecture.elements.filter((element) => !ids.includes(element.id)),
    connections: architecture.connections.filter(({ from, to }) => !ids.includes(from) && !ids.includes(to)),
  }
  return changed(withoutEmptyRegions(left), NOTHING_CREATED, nextId)
}

// 요소·연결이 한 번에 생긴다(되돌리기 한 단계). id 는 요소부터 차례로 받는다
function duplicate(architecture: Architecture, ids: readonly string[], nextId: number): CommandResult {
  if (!allExist(architecture, ids)) return rejected('unknownElement')
  const originals = architecture.elements.filter((element) => ids.includes(element.id))

  let shift: Spot = DUPLICATE_STEP
  while (originals.some((original) => overlapsAny(architecture.elements, shifted(original, shift)))) shift = shifted(shift, DUPLICATE_STEP)

  const names = architecture.elements.map((element) => element.name)
  const copyIdOf = new Map<string, string>() // 원래 id → 복제한 것의 id
  const copies = originals.map((original, index): SimElement => {
    const id = elementId(nextId + index)
    const name = uniqueName(names, numberingBase(names, original))
    names.push(name)
    copyIdOf.set(original.id, id)
    return { ...original, id, name, ...shifted(original, shift) }
  })

  // 양 끝이 모두 복제된 연결만
  const connections: Connection[] = []
  let next = nextId + copies.length
  for (const connection of architecture.connections) {
    const from = copyIdOf.get(connection.from)
    const to = copyIdOf.get(connection.to)
    if (from === undefined || to === undefined) continue
    connections.push({ ...connection, id: connectionId(next), from, to })
    next += 1
  }

  const copied = {
    ...architecture,
    elements: [...architecture.elements, ...copies],
    connections: [...architecture.connections, ...connections],
  }
  const copyIds = copies.map((copy) => copy.id)
  return changed(
    fittedNear(copied, copyIds, misfitsOf(architecture)) ?? copied,
    { ...NOTHING_CREATED, duplicatedIds: copyIds },
    next,
  )
}

// 복제한 이름에 번호를 붙일 바탕. 제품 이름(번호 포함)이면 놓을 때처럼 제품 이름, 번호를 뗀 이름이 이미 있으면 그 이름(API 서버 2 → API 서버 3),
// 그 밖은 적힌 이름 그대로(포트 8080 → 포트 8080 2)
function numberingBase(takenNames: readonly string[], element: SimElement): string {
  const productName = productNameIn(element)
  if (productName !== null) return productName
  const unnumbered = element.name.replace(/ \d+$/, '')
  return takenNames.includes(unnumbered) ? unnumbered : element.name
}

// 요소 하나를 바꾼 새 아키텍처. 다른 요소·연결은 같은 객체 그대로 둔다
function replaceElement(architecture: Architecture, next: SimElement): Architecture {
  return { ...architecture, elements: architecture.elements.map((element) => (element.id === next.id ? next : element)) }
}

function updateElement(
  architecture: Architecture,
  id: string,
  update: (element: SimElement) => SimElement,
  nextId: number,
): CommandResult {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  if (element === undefined) return rejected('unknownElement')
  return changed(replaceElement(architecture, update(element)), NOTHING_CREATED, nextId)
}

function changeProduct(architecture: Architecture, id: string, productId: ProductId, nextId: number, language: NameLanguage): CommandResult {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  if (element === undefined) return rejected('unknownElement')
  const product = PRODUCTS[productId]
  if (product.kind !== element.kind) return rejected('kindMismatch')
  if (element.product === productId) return changed(architecture, NOTHING_CREATED, nextId)
  const otherNames = architecture.elements.filter((other) => other.id !== id).map((other) => other.name)
  const name = productNameIn(element) === null ? element.name : uniqueName(otherNames, productNameOf(productId, language))
  const next = createElement(productId, { id, name, x: element.x, y: element.y }, regionOf(architecture, element)?.id)
  return changed(replaceElement(architecture, next), NOTHING_CREATED, nextId)
}

function setSettings(architecture: Architecture, id: string, change: KindSettings, nextId: number): CommandResult {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  if (element === undefined) return rejected('unknownElement')
  const next = withSettings(element, change)
  if (next === null) return rejected('kindMismatch')
  return checked(replaceElement(architecture, next), 'element', id, NOTHING_CREATED, nextId)
}

// 설정값만 바꾼 요소. 리전도 그대로다. 종류가 다르면 null
function withSettings(element: SimElement, change: KindSettings): SimElement | null {
  if (element.kind !== change.kind) return null
  if (isInRegion(element)) return isInRegion(change) ? { ...element, ...change } : null
  return isInRegion(change) ? null : { ...element, ...change }
}

function setPodMethod(architecture: Architecture, id: string, method: PodScaleMethod, nextId: number): CommandResult {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  if (element === undefined) return rejected('unknownElement')
  const settings = element.kind === 'compute' ? withPodMethod(element.settings, method) : null
  if (settings === null) return rejected('kindMismatch')
  return setSettings(architecture, id, { kind: 'compute', settings }, nextId)
}

// 방식을 바꾼 설정값. 바꿀 자동 확장이 없으면(Lambda) null
function withPodMethod(settings: ComputeSettings, method: PodScaleMethod): ComputeSettings | null {
  const { autoscale } = settings
  if (autoscale === null) return null
  if (autoscale.method === method) return settings
  const { values } = POD_METHOD_DEFAULTS[method]
  // 파드 최대는 그대로 두므로, 기본 최소가 그보다 크면 최대에 맞춘다
  return { ...settings, autoscale: { ...autoscale, ...values, method, min: Math.min(values.min, autoscale.max) } }
}

function withNodeMethod(nodes: NodeSettings, method: NodeScaleMethod): NodeSettings {
  return nodes.method === method ? nodes : { ...nodes, ...NODE_METHOD_DEFAULTS[method].values, method }
}

// 그 리전(id)의 클러스터의 노드 설정만 바꾼다(SPEC-018)
function setNodes(architecture: Architecture, regionId: string, change: (nodes: NodeSettings) => NodeSettings, nextId: number): CommandResult {
  if (!hasRegion(architecture, regionId)) return rejected('unknownRegion')
  const regions = architecture.regions.map((region) => (region.id === regionId ? { ...region, cluster: { ...region.cluster, nodes: change(region.cluster.nodes) } } : region))
  return checked({ ...architecture, regions }, 'architecture', null, NOTHING_CREATED, nextId)
}

function copyRegion(architecture: Architecture, id: string, code: RegionCode, nextId: number): CommandResult {
  const source = architecture.regions.find((region) => region.id === id)
  if (source === undefined) return rejected('unknownRegion')
  if (!architecture.elements.some((element) => regionIdOf(element) === id)) return rejected('unknownElement')
  const copy = withRegionCopy(architecture, source, code, nextId)
  return checked(copy.architecture, 'architecture', null, { ...NOTHING_CREATED, regionId: copy.region }, copy.nextId)
}

function removeRegion(architecture: Architecture, id: string, nextId: number): CommandResult {
  if (!hasRegion(architecture, id)) return rejected('unknownRegion')
  const regions = architecture.regions.filter((region) => region.id !== id)
  if (regions.length === 0) return rejected('regionCount')
  const removed = new Set(architecture.elements.filter((element) => regionIdOf(element) === id).map((element) => element.id))
  const left = {
    ...architecture,
    regions,
    elements: architecture.elements.filter((element) => !removed.has(element.id)),
    connections: architecture.connections.filter(({ from, to }) => !removed.has(from) && !removed.has(to)),
  }
  return changed(left, NOTHING_CREATED, nextId)
}

function setRegionCode(architecture: Architecture, id: string, code: RegionCode, nextId: number): CommandResult {
  if (!hasRegion(architecture, id)) return rejected('unknownRegion')
  // 펼쳐서 코드만 바꾼다: 같은 리전이라 클러스터의 설정과 걸린 장애(SPEC-020)가 그대로 남는다
  const regions = architecture.regions.map((region) => (region.id === id ? { ...region, code } : region))
  return checked({ ...architecture, regions }, 'architecture', null, NOTHING_CREATED, nextId)
}

function setOutage(architecture: Architecture, regionId: string, outage: Outage | null, nextId: number): CommandResult {
  if (!hasRegion(architecture, regionId)) return rejected('unknownRegion')
  const regions = architecture.regions.map((region) => (region.id === regionId ? withOutage(region, outage) : region))
  return checked({ ...architecture, regions }, 'architecture', null, NOTHING_CREATED, nextId)
}

function withOutage({ id, code, cluster }: Region, outage: Outage | null): Region {
  return outage === null ? { id, code, cluster } : { id, code, cluster, outage }
}

// 짧아진 길이 뒤에 시작하는 장애와 배포는 시작을 그 길이로 맞춘다. 막으면 까닭이 다른 카드에 있어 왜 안 바뀌는지 알 수 없다
// 맞출 것이 없으면 리전과 요소는 앞의 객체 그대로다
function withDuration(architecture: Architecture, duration: number): Architecture {
  const isLate = (timed: { readonly start: number } | null | undefined) => timed != null && timed.start > duration
  const regions = architecture.regions.some(({ outage }) => isLate(outage))
    ? architecture.regions.map((region) => (region.outage !== undefined && isLate(region.outage) ? { ...region, outage: { ...region.outage, start: duration } } : region))
    : architecture.regions
  const elements = architecture.elements.some((element) => element.kind === 'compute' && isLate(element.settings.rollout))
    ? architecture.elements.map((element): SimElement => {
        if (element.kind !== 'compute' || element.settings.rollout === null || !isLate(element.settings.rollout)) return element
        return { ...element, settings: { ...element.settings, rollout: { ...element.settings.rollout, start: duration } } }
      })
    : architecture.elements
  return { ...architecture, duration, regions, elements }
}

function setConnectionValues(architecture: Architecture, id: string, values: ConnectionValues, nextId: number): CommandResult {
  if (!architecture.connections.some((connection) => connection.id === id)) return rejected('unknownConnection')
  const next = {
    ...architecture,
    connections: architecture.connections.map((connection) => (connection.id === id ? { ...connection, ...values } : connection)),
  }
  return checked(next, 'connection', id, NOTHING_CREATED, nextId)
}

// id 의 연결이 나가는 Route 53 의 연결들을 바꾼다
function updateRoutes(architecture: Architecture, id: string, update: (connection: Connection) => Connection, nextId: number): CommandResult {
  const ends = endsOf(architecture, id)
  if (ends === null) return rejected('unknownConnection')
  if (ends.from.kind !== 'dns') return rejected('kindMismatch')
  const connections = architecture.connections.map((connection) => (connection.from === ends.from.id ? update(connection) : connection))
  return checked({ ...architecture, connections }, 'connection', id, NOTHING_CREATED, nextId)
}
