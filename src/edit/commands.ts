// 고치는 명령 (SPEC-003): (아키텍처, 명령, 세는 값) → 새 아키텍처 또는 받지 않은 이유
// 받은 값은 고치지 않고 새 값으로 돌려준다. 받을 수 없는 명령은 던지지 않고 이유 코드로 돌려준다
// 이을 수 있는지·값의 범위는 src/sim/validate.ts 가 기준이다: 바꾼 아키텍처를 검사해 바꾼 요소·연결의 첫 문제를 이유로 쓴다
import {
  createConnection,
  KINDS,
  type Architecture,
  type ComputeSettings,
  type Connection,
  type Kind,
  type KindSettings,
  type NodeScaleMethod,
  type PodScaleMethod,
  type SimElement,
} from '../sim/architecture'
import { NODE_METHOD_DEFAULTS, POD_METHOD_DEFAULTS } from '../sim/methods'
import { createElement, isProductId, PRODUCTS, type ProductId } from '../sim/products'
import { validateArchitecture, type Problem, type ProblemCode } from '../sim/validate'
import { overlaps } from './footprint'
import { connectionId, elementId, firstUnusedNumber } from './ids'

export type ConnectionValues = Pick<Connection, 'share' | 'timeout' | 'retries'>

// 파드 쪽인가 노드 쪽인가와 그쪽의 방식
export type ScaleMethodChange =
  | { readonly target: 'pods'; readonly method: PodScaleMethod }
  | { readonly target: 'nodes'; readonly method: NodeScaleMethod }

export type EditCommand =
  // 놓기 줄에서 놓기: 그 종류의 첫 제품, 이름에 번호, 20px 격자, 이미 있는 블록과 겹치면 (20, 20)씩 비킴
  | { readonly type: 'addElement'; readonly kind: Kind; readonly x: number; readonly y: number }
  // 옮기기: 20px 격자
  | { readonly type: 'moveElement'; readonly id: string; readonly x: number; readonly y: number }
  // 잇기: 방식은 끝의 종류로, 값은 연결 기본값
  | { readonly type: 'connect'; readonly from: string; readonly to: string }
  // ＋: 앞 요소의 오른쪽 한 칸(겹치면 아래로 한 줄씩)에 놓고 앞 요소에서 잇는다
  | { readonly type: 'addConnected'; readonly from: string; readonly kind: Kind }
  // 지우기: 요소면 닿은 연결도
  | { readonly type: 'removeElement'; readonly id: string }
  | { readonly type: 'removeConnection'; readonly id: string }
  | { readonly type: 'rename'; readonly id: string; readonly name: string }
  // 제품 바꾸기: 설정값은 새 제품의 기본값, 제품 이름이던 이름만 따라 바뀜
  | { readonly type: 'changeProduct'; readonly id: string; readonly product: ProductId }
  // 설정값 바꾸기(발생원의 초당 양도 이 명령). 종류와 설정값을 통째로 준다
  | { readonly type: 'setSettings'; readonly id: string; readonly change: KindSettings }
  // 확장 방식 바꾸기(SPEC-008): 그 방식의 표에 있는 값만 기본값으로 채운다. 이미 그 방식이면 그대로. 자동 확장·노드가 없으면 kindMismatch
  | ({ readonly type: 'setScaleMethod'; readonly id: string } & ScaleMethodChange)
  // 시험 길이 바꾸기(SPEC-005). 고를 수 있는 길이(DURATIONS)가 아니면 unknownDuration. 모양은 setSettings(발생원)로 바꾼다
  | { readonly type: 'setDuration'; readonly duration: number }
  | { readonly type: 'setConnectionValues'; readonly id: string; readonly values: ConnectionValues }

// 받지 않은 이유. 검사의 문제 코드(짝·이미 이어짐·순환·자기 자신·범위·최소>최대·없는 요소·모양·시험 길이)에 명령의 것을 더한다
export type RejectReason = ProblemCode | 'unknownConnection' | 'kindMismatch' | 'emptyName'

// 명령으로 새로 생긴 요소·연결의 id (화면이 새 요소를 고를 때 쓴다)
export type Created = { readonly elementId: string | null; readonly connectionId: string | null }

export type CommandResult =
  | { readonly ok: true; readonly architecture: Architecture; readonly created: Created; readonly nextId: number }
  // field: 범위 문제면 값 이름(hitRate, autoscale.min, timeout …), 그 밖은 null 이거나 검사의 값 이름
  | { readonly ok: false; readonly reason: RejectReason; readonly field: string | null }

export const GRID = 20 // 놓고 옮기는 격자
const NUDGE = { x: GRID, y: GRID } // 겹치면 비키는 한 칸
const PLUS_COLUMN = 200 // ＋ 로 놓는 오른쪽 한 칸
const PLUS_ROW = 180 // ＋ 자리가 겹치면 내려가는 한 줄

const NOTHING_CREATED: Created = { elementId: null, connectionId: null }

type Spot = { readonly x: number; readonly y: number }

export function applyCommand(architecture: Architecture, command: EditCommand, nextId: number): CommandResult {
  switch (command.type) {
    case 'addElement': {
      const spot = freeSpot(architecture, { x: snap(command.x), y: snap(command.y) }, NUDGE)
      const placed = placeElement(architecture, command.kind, spot, nextId)
      return changed(placed.architecture, { elementId: placed.id, connectionId: null }, nextId + 1)
    }
    case 'moveElement':
      return updateElement(architecture, command.id, (element) => ({ ...element, x: snap(command.x), y: snap(command.y) }), nextId)
    case 'connect':
      return connect(architecture, command.from, command.to, nextId)
    case 'addConnected':
      return addConnected(architecture, command.from, command.kind, nextId)
    case 'removeElement':
      return removeElement(architecture, command.id, nextId)
    case 'removeConnection':
      if (!architecture.connections.some((connection) => connection.id === command.id)) return rejected('unknownConnection')
      return changed(
        { ...architecture, connections: architecture.connections.filter((connection) => connection.id !== command.id) },
        NOTHING_CREATED,
        nextId,
      )
    case 'rename':
      if (command.name.trim() === '') return rejected('emptyName')
      return updateElement(architecture, command.id, (element) => ({ ...element, name: command.name }), nextId)
    case 'changeProduct':
      return changeProduct(architecture, command.id, command.product, nextId)
    case 'setSettings':
      return setSettings(architecture, command.id, command.change, nextId)
    case 'setScaleMethod':
      return setScaleMethod(architecture, command.id, command, nextId)
    case 'setDuration':
      return checked({ ...architecture, duration: command.duration }, 'architecture', null, NOTHING_CREATED, nextId)
    case 'setConnectionValues':
      return setConnectionValues(architecture, command.id, command.values, nextId)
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

function changed(architecture: Architecture, created: Created, nextId: number): CommandResult {
  return { ok: true, architecture, created, nextId }
}

function rejected(reason: RejectReason, field: string | null = null): CommandResult {
  return { ok: false, reason, field }
}

// 바꾼 아키텍처를 검사해, 바꾼 요소·연결(시험 길이면 아키텍처, id 는 null)에 문제가 있으면 그 첫 문제를 이유로 돌려준다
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

// 0 쪽으로 반올림한 음수(-6 → -0)는 0 으로 둔다. -0 은 값 비교(Object.is)에서 0 과 달라 제자리 끌기가 단계로 쌓인다
function snap(value: number): number {
  return Math.round(value / GRID) * GRID || 0
}

// start 에서 시작해 어떤 요소와도 겹치지 않는 자리가 나올 때까지 step 씩 간다(겹침의 뜻은 footprint.ts)
function freeSpot(architecture: Architecture, start: Spot, step: Spot): Spot {
  let spot = start
  while (architecture.elements.some((element) => overlaps(element, spot))) {
    spot = { x: spot.x + step.x, y: spot.y + step.y }
  }
  return spot
}

function firstProductOf(kind: Kind): ProductId {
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
function isProductName(name: string, productName: string): boolean {
  if (name === productName) return true
  return name.startsWith(`${productName} `) && /^\d+$/.test(name.slice(productName.length + 1))
}

// 그 종류를 놓으면 붙을 이름(첫 제품 이름, 같은 이름이 있으면 번호). 놓기 줄에서 끄는 동안의 요소도 이 이름을 보인다
export function newElementName(architecture: Architecture, kind: Kind): string {
  return uniqueName(
    architecture.elements.map((element) => element.name),
    PRODUCTS[firstProductOf(kind)].name,
  )
}

function placeElement(architecture: Architecture, kind: Kind, spot: Spot, nextId: number) {
  const product = firstProductOf(kind)
  const id = elementId(nextId)
  const element = createElement(product, { id, name: newElementName(architecture, kind), ...spot })
  return { id, architecture: { ...architecture, elements: [...architecture.elements, element] } }
}

function connect(architecture: Architecture, from: string, to: string, nextId: number): CommandResult {
  const id = connectionId(nextId)
  const next = { ...architecture, connections: [...architecture.connections, createConnection(id, from, to)] }
  return checked(next, 'connection', id, { elementId: null, connectionId: id }, nextId + 1)
}

// 요소와 연결이 한 번에 생긴다(되돌리기 한 단계)
function addConnected(architecture: Architecture, fromId: string, kind: Kind, nextId: number): CommandResult {
  const from = architecture.elements.find((element) => element.id === fromId)
  if (from === undefined) return rejected('unknownElement')
  const spot = freeSpot(architecture, { x: from.x + PLUS_COLUMN, y: from.y }, { x: 0, y: PLUS_ROW })
  const placed = placeElement(architecture, kind, spot, nextId)
  const result = connect(placed.architecture, fromId, placed.id, nextId + 1)
  return result.ok ? { ...result, created: { ...result.created, elementId: placed.id } } : result
}

function removeElement(architecture: Architecture, id: string, nextId: number): CommandResult {
  if (!architecture.elements.some((element) => element.id === id)) return rejected('unknownElement')
  return changed(
    {
      ...architecture,
      elements: architecture.elements.filter((element) => element.id !== id),
      connections: architecture.connections.filter((connection) => connection.from !== id && connection.to !== id),
    },
    NOTHING_CREATED,
    nextId,
  )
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

function changeProduct(architecture: Architecture, id: string, productId: ProductId, nextId: number): CommandResult {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  if (element === undefined) return rejected('unknownElement')
  const product = PRODUCTS[productId]
  if (product.kind !== element.kind) return rejected('kindMismatch')
  if (element.product === productId) return changed(architecture, NOTHING_CREATED, nextId)
  const otherNames = architecture.elements.filter((other) => other.id !== id).map((other) => other.name)
  const name = isProductName(element.name, PRODUCTS[element.product].name) ? uniqueName(otherNames, product.name) : element.name
  const next = createElement(productId, { id, name, x: element.x, y: element.y })
  return changed(replaceElement(architecture, next), NOTHING_CREATED, nextId)
}

function setSettings(architecture: Architecture, id: string, change: KindSettings, nextId: number): CommandResult {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  if (element === undefined) return rejected('unknownElement')
  if (element.kind !== change.kind) return rejected('kindMismatch')
  const { product, name, x, y } = element
  return checked(replaceElement(architecture, { id, product, name, x, y, ...change }), 'element', id, NOTHING_CREATED, nextId)
}

function setScaleMethod(architecture: Architecture, id: string, change: ScaleMethodChange, nextId: number): CommandResult {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  if (element === undefined) return rejected('unknownElement')
  const settings = element.kind === 'compute' ? withScaleMethod(element.settings, change) : null
  if (settings === null) return rejected('kindMismatch')
  return setSettings(architecture, id, { kind: 'compute', settings }, nextId)
}

// 방식을 바꾼 설정값. 바꿀 자동 확장·노드가 없으면(Lambda) null
function withScaleMethod(settings: ComputeSettings, change: ScaleMethodChange): ComputeSettings | null {
  if (change.target === 'pods') {
    const { autoscale } = settings
    if (autoscale === null) return null
    if (autoscale.method === change.method) return settings
    const { values } = POD_METHOD_DEFAULTS[change.method]
    // 파드 최대는 그대로 두므로, 기본 최소가 그보다 크면 최대에 맞춘다
    return { ...settings, autoscale: { ...autoscale, ...values, method: change.method, min: Math.min(values.min, autoscale.max) } }
  }
  const { nodes } = settings
  if (nodes === null) return null
  if (nodes.method === change.method) return settings
  return { ...settings, nodes: { ...nodes, ...NODE_METHOD_DEFAULTS[change.method].values, method: change.method } }
}

function setConnectionValues(architecture: Architecture, id: string, values: ConnectionValues, nextId: number): CommandResult {
  if (!architecture.connections.some((connection) => connection.id === id)) return rejected('unknownConnection')
  const next = {
    ...architecture,
    connections: architecture.connections.map((connection) => (connection.id === id ? { ...connection, ...values } : connection)),
  }
  return checked(next, 'connection', id, NOTHING_CREATED, nextId)
}
