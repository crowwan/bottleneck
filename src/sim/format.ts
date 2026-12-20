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

export type ParseResult =
  | { readonly ok: true; readonly architecture: Architecture }
  | { readonly ok: false; readonly errors: readonly string[] }

export function serializeArchitecture(architecture: Architecture): string {
  const saved = { version: FORMAT_VERSION, elements: architecture.elements, connections: architecture.connections }
  return JSON.stringify(saved, null, 2)
}

export function parseArchitecture(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, errors: ['JSON 이 아니다'] }
  }
  if (!isRecord(data)) return { ok: false, errors: ['맨 위가 객체가 아니다'] }
  // 판이 다르면 필드 모양도 다를 수 있으니 더 읽지 않는다
  if (data.version !== FORMAT_VERSION) {
    return { ok: false, errors: [`판 번호가 ${FORMAT_VERSION} 이 아니다: ${String(data.version)}`] }
  }

  const errors: string[] = []
  const elements = listOf(data.elements, 'elements', errors).flatMap(
    (item, index) => readElement(fieldsOf(item, `elements[${index}]`, errors), errors) ?? [],
  )
  const connections = listOf(data.connections, 'connections', errors).map((item, index) =>
    readConnection(fieldsOf(item, `connections[${index}]`, errors)),
  )
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, architecture: { elements, connections } }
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
