// 저장 형식: 판 번호가 붙은 JSON 하나 (SPEC-001 "값", ADR 001)
// 읽을 때는 타입 단언 없이 모양을 하나씩 확인하고, 실패는 던지지 않고 값으로 돌려준다
import {
  KINDS,
  type Architecture,
  type AutoscaleSettings,
  type Connection,
  type Kind,
  type KindSettings,
  type SettingsByKind,
  type SimElement,
} from './architecture'
import { isProductId, PRODUCTS } from './products'

export const FORMAT_VERSION = 1

// 읽지 못한 이유의 종류. 사람이 읽는 문장은 화면이 붙인다(검사의 문제 코드와 같은 방식, SPEC-004 "파일 불러오기")
export type ParseFailureCode =
  | 'notJson' // JSON 이 아니다
  | 'wrongShape' // JSON 이지만 저장 형식의 모양이 아니다(판 번호가 없거나 수가 아님, 필드가 빠졌거나 모르는 종류·제품)
  | 'newerVersion' // 판 번호가 이 앱의 것보다 크다(더 새 판에서 만든 파일)
  | 'otherVersion' // 판 번호가 수이지만 더 크지도 같지도 않다

// name: 저장 형식의 아키텍처 이름(SPEC-004). 없거나 빈칸뿐이면 null — 부르는 쪽이 파일 이름 같은 것을 쓴다
// 계산은 이름을 모르므로 Architecture 밖에 둔다
// errors: 개발자가 읽는 자세한 문장(경로 포함). 화면에 그대로 내지 않는다
export type ParseResult =
  | { readonly ok: true; readonly name: string | null; readonly architecture: Architecture }
  | { readonly ok: false; readonly code: ParseFailureCode; readonly errors: readonly string[] }

// 같은 아키텍처는 늘 같은 글자가 된다: 맨 위는 판 번호·이름·요소·연결 순서, 요소·연결 안의 필드는 이름 순서(SPEC-004 #92).
// 값을 만든 길(예시·명령·읽기)마다 필드 순서가 달라도 글자가 같아, 글자로 같은 문서인지 견줄 수 있다(isOpenUntouched).
// 읽기는 순서를 보지 않으므로 예전 순서로 쓴 저장 값·파일도 그대로 읽힌다
export function serializeArchitecture(architecture: Architecture, name: string): string {
  const saved = {
    version: FORMAT_VERSION,
    name,
    elements: architecture.elements.map(sortedFields),
    connections: architecture.connections.map(sortedFields),
  }
  return JSON.stringify(saved, null, 2)
}

// 객체의 필드를 이름 순서로 다시 놓는다(안쪽 객체까지). 목록·수·글자는 그대로
function sortedFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedFields)
  if (!isRecord(value)) return value
  const keys = Object.keys(value).sort()
  return Object.fromEntries(keys.map((key) => [key, sortedFields(value[key])]))
}

export function parseArchitecture(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return failure('notJson', ['JSON 이 아니다'])
  }
  if (!isRecord(data)) return failure('wrongShape', ['맨 위가 객체가 아니다'])
  // 판이 다르면 필드 모양도 다를 수 있으니 더 읽지 않는다
  const version = data.version
  if (version !== FORMAT_VERSION) {
    const message = `판 번호가 ${FORMAT_VERSION} 이 아니다: ${String(version)}`
    if (!isFiniteNumber(version)) return failure('wrongShape', [message])
    return failure(version > FORMAT_VERSION ? 'newerVersion' : 'otherVersion', [message])
  }

  const errors: string[] = []
  const name = readName(data.name, errors)
  const elements = listOf(data.elements, 'elements', errors).flatMap(
    (item, index) => readElement(fieldsOf(item, `elements[${index}]`, errors), errors) ?? [],
  )
  const connections = listOf(data.connections, 'connections', errors).map((item, index) =>
    readConnection(fieldsOf(item, `connections[${index}]`, errors)),
  )
  if (errors.length > 0) return failure('wrongShape', errors)
  return { ok: true, name, architecture: { elements, connections } }
}

function failure(code: ParseFailureCode, errors: readonly string[]): ParseResult {
  return { ok: false, code, errors }
}

// 판 1 에 이름이 없던 파일도 읽는다(없으면 null). 있는데 글자가 아니면 모양이 다른 파일이다
function readName(value: unknown, errors: string[]): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') {
    errors.push('name: 글자가 아니다')
    return null
  }
  return value.trim() === '' ? null : value
}

function readElement(fields: Fields, errors: string[]): SimElement | null {
  const kind = fields.raw('kind')
  if (typeof kind !== 'string' || !isKind(kind)) {
    errors.push(`${fields.path}.kind: 모르는 종류다: ${String(kind)}`)
    return null
  }
  const product = fields.raw('product')
  if (typeof product !== 'string' || !isProductId(product)) {
    errors.push(`${fields.path}.product: 모르는 제품이다: ${String(product)}`)
    return null
  }
  if (PRODUCTS[product].kind !== kind) {
    errors.push(`${fields.path}.product: ${product} 는 ${kind} 의 제품이 아니다`)
    return null
  }
  return {
    id: fields.string('id'),
    product,
    name: fields.string('name'),
    x: fields.number('x'),
    y: fields.number('y'),
    ...readKindSettings(kind, fields.object('settings')),
  }
}

function readConnection(fields: Fields): Connection {
  return {
    id: fields.string('id'),
    from: fields.string('from'),
    to: fields.string('to'),
    share: fields.number('share'),
    timeout: fields.number('timeout'),
    retries: fields.number('retries'),
  }
}

// 종류마다 설정값을 읽는 법 (SPEC-001 "종류 일곱 개" 표)
const SETTINGS_READERS: { readonly [K in Kind]: (fields: Fields) => SettingsByKind[K] } = {
  source: (f) => ({ requestsPerSecond: f.number('requestsPerSecond') }),
  loadBalancer: (f) => ({ limit: f.number('limit') }),
  compute: (f) => ({
    count: f.number('count'),
    concurrency: f.number('concurrency'),
    workTime: f.number('workTime'),
    autoscale: f.raw('autoscale') === null ? null : readAutoscale(f.object('autoscale')),
  }),
  queue: (f) => ({ maxWait: f.number('maxWait') }),
  cache: (f) => ({ limit: f.number('limit'), workTime: f.number('workTime'), hitRate: f.number('hitRate') }),
  db: (f) => ({ concurrency: f.number('concurrency'), workTime: f.number('workTime') }),
  externalApi: (f) => ({ limitPerMinute: f.number('limitPerMinute'), workTime: f.number('workTime') }),
}

function readAutoscale(f: Fields): AutoscaleSettings {
  return {
    enabled: f.boolean('enabled'),
    min: f.number('min'),
    max: f.number('max'),
    targetUtilization: f.number('targetUtilization'),
    interval: f.number('interval'),
    startupTime: f.number('startupTime'),
  }
}

// 같은 kind 로 읽는 법을 고르므로 종류와 설정값이 어긋나지 않는다
function readKindSettings<K extends Kind>(kind: K, settings: Fields): KindSettings<K> {
  return { kind, settings: SETTINGS_READERS[kind](settings) }
}

// 객체 하나의 필드를 읽는다. 모양이 다르면 errors 에 경로와 함께 적고 자리값을 돌려준다
// 자리값은 밖으로 나가지 않는다: errors 가 하나라도 있으면 parseArchitecture 가 실패를 돌려준다
type Fields = {
  readonly path: string
  raw(key: string): unknown
  number(key: string): number
  string(key: string): string
  boolean(key: string): boolean
  object(key: string): Fields
}

function fieldsOf(value: unknown, path: string, errors: string[]): Fields {
  const record: Record<string, unknown> = isRecord(value) ? value : {}
  if (!isRecord(value)) errors.push(`${path}: 객체가 아니다`)

  function read<T>(key: string, check: (field: unknown) => field is T, expected: string, placeholder: T): T {
    const field = record[key]
    if (check(field)) return field
    errors.push(`${path}.${key}: ${expected}`)
    return placeholder
  }

  return {
    path,
    raw: (key) => record[key],
    number: (key) => read(key, isFiniteNumber, '수가 아니다', 0),
    string: (key) => read(key, (field) => typeof field === 'string', '글자가 아니다', ''),
    boolean: (key) => read(key, (field) => typeof field === 'boolean', '참·거짓이 아니다', false),
    object: (key) => fieldsOf(record[key], `${path}.${key}`, errors),
  }
}

function listOf(value: unknown, path: string, errors: string[]): readonly unknown[] {
  if (Array.isArray(value)) return value
  errors.push(`${path}: 목록이 아니다`)
  return []
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isKind(value: string): value is Kind {
  return KINDS.some((kind) => kind === value)
}
