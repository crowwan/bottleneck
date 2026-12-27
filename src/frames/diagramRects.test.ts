// 구성도 틀의 네모(SPEC-016 "틀과 그 안에 드는 것"). 실제로 블록·이름표·배지가 들어오는지는 e2e/diagram-frames.spec.ts 가 잰다
import { describe, expect, it } from 'vitest'
import { BLOCK_SIZE, LABEL_SPACE, type Rect } from '../edit/footprint'
import { createConnection, FIRST_REGION_ID, type Architecture, type SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, PRODUCTS, type ProductId } from '../sim/products'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import { diagramFrameNameOf, diagramFramesOf, regionFramesOf, type DiagramFrameKind } from './diagramRects'
import { BADGE_SPACE, blockBoxOf, clusterFrameOf, FRAME_PAD } from './frameRect'

function at(product: ProductId, x: number, y: number, name = '가'): SimElement {
  return createElement(product, { id: `${product}-${x}-${y}`, name, x, y })
}

function framesOf(elements: readonly SimElement[]): Partial<Record<DiagramFrameKind, Rect>> {
  const frames = diagramFramesOf(elements, clusterFrameOf({ elements, connections: [] }))
  return Object.fromEntries(frames.map(({ kind, rect }) => [kind, rect]))
}

function rectOf(elements: readonly SimElement[], kind: DiagramFrameKind): Rect {
  const rect = framesOf(elements)[kind]
  if (rect === undefined) throw new Error(`${kind} 틀이 없다`)
  return rect
}

function contains(outer: Rect, inner: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

describe('SPEC-016 구성도 틀 — 네모', () => {
  it('AC-3 틀은 드는 블록을 배지의 자리와 이름표까지 여백 20px 로 감싼다', () => {
    expect(rectOf([at('alb', 100, 200)], 'public')).toEqual({
      x: 100 - FRAME_PAD,
      y: 200 - BADGE_SPACE - FRAME_PAD,
      width: BLOCK_SIZE.width + 2 * FRAME_PAD,
      height: BADGE_SPACE + BLOCK_SIZE.height + LABEL_SPACE + 2 * FRAME_PAD,
    })
  })

  it('AC-3 이름이 블록보다 길면 이름표까지 넓어진다', () => {
    const long = rectOf([at('alb', 0, 0, '아주 길게 붙인 로드 밸런서의 이름')], 'public')
    const short = rectOf([at('alb', 0, 0)], 'public')
    expect(long.x).toBeLessThan(short.x)
    expect(long.x + long.width).toBeGreaterThan(short.x + short.width)
  })

  it('AC-3 블록을 옮기면 그 틀과 바깥 틀이 따라 늘고, 이웃 틀은 그대로다', () => {
    const alb = at('alb', 0, 0)
    const before = framesOf([alb, at('rdsSmall', 400, 0), at('elasticache', 400, 200)])
    const after = framesOf([alb, at('rdsSmall', 400, 0), at('elasticache', 460, 200)])
    for (const kind of ['data', 'vpc', 'region'] as const) expect(after[kind]).toEqual({ ...before[kind], width: (before[kind]?.width ?? 0) + 60 })
    expect(after.public).toEqual(before.public)
  })

  it('틀은 바깥부터 리전 · VPC · 서브넷의 차례이고, 안쪽 틀을 여백 20px 로 감싼다', () => {
    const { elements } = BASELINE_ARCHITECTURE
    expect(diagramFramesOf(elements, clusterFrameOf(BASELINE_ARCHITECTURE)).map(({ kind }) => kind)).toEqual(['region', 'vpc', 'public', 'private', 'data'])
    const [vpc, data, region] = (['vpc', 'data', 'region'] as const).map((kind) => rectOf(elements, kind))
    expect(vpc.x + vpc.width).toBe(data.x + data.width + FRAME_PAD)
    expect(region.y).toBe(vpc.y - FRAME_PAD)
  })

  it('AC-4 드는 것이 없는 틀은 없다: DB 와 캐시가 없으면 데이터 서브넷이, VPC 안의 것이 없으면 VPC 가, 리전 안의 것이 없으면 리전도 없다', () => {
    const kindsOf = (...elements: SimElement[]) => Object.keys(framesOf(elements))
    expect(kindsOf(at('alb', 0, 0), at('eks', 400, 0))).toEqual(['region', 'vpc', 'public', 'private'])
    expect(kindsOf(at('user', 0, 0), at('sqs', 400, 0))).toEqual(['region'])
    expect(kindsOf(at('user', 0, 0), at('externalAi', 400, 0))).toEqual([])
    expect(kindsOf()).toEqual([])
  })

  it('AC-5 클러스터 틀은 프라이빗 서브넷 안에 있고, Lambda 는 프라이빗 서브넷 안 · 클러스터 틀 밖에 있다', () => {
    const elements = [at('eks', 0, 0), at('lambda', 300, 0)]
    const cluster = clusterFrameOf({ elements, connections: [] })
    if (cluster === null) throw new Error('클러스터 틀이 없다')
    const inside = rectOf(elements, 'private')
    expect(contains(inside, cluster)).toBe(true)
    expect(contains(inside, blockBoxOf(elements[1]))).toBe(true)
    expect(overlaps(cluster, blockBoxOf(elements[1]))).toBe(false)
  })

  it('AC-2 예시 "큐로 나눈 비동기 작업"은 블록마다 제 틀 안에 있고 남의 틀에 걸치지 않는다', () => {
    const { elements } = BASELINE_ARCHITECTURE
    const cluster = clusterFrameOf(BASELINE_ARCHITECTURE)
    // 제품의 자리마다 그 블록이 들어 있어야 하는 틀. 나머지 틀과는 닿지 않는다
    const HOMES = { internet: [], regional: ['region'], public: ['region', 'vpc', 'public'], private: ['region', 'vpc', 'private'], data: ['region', 'vpc', 'data'] }
    const frames = diagramFramesOf(elements, cluster)
    for (const element of elements) {
      const homes: readonly string[] = HOMES[PRODUCTS[element.product].network]
      for (const { kind, rect } of frames) {
        if (homes.includes(kind)) expect(contains(rect, blockBoxOf(element)), `${element.name} 이 ${kind} 안`).toBe(true)
        else expect(overlaps(rect, blockBoxOf(element)), `${element.name} 이 ${kind} 밖`).toBe(false)
      }
    }
    const subnets = frames.filter(({ kind }) => ['public', 'private', 'data'].includes(kind))
    for (const a of subnets) for (const b of subnets) if (a !== b) expect(overlaps(a.rect, b.rect), `${a.kind} 와 ${b.kind}`).toBe(false)
  })
})

describe('SPEC-018 리전마다 그리기 — 틀의 네모', () => {
  const two = twoRegions()

  it('AC-16 리전마다 리전 · VPC · 서브넷의 틀과 클러스터 틀이 따로 있고, 제 리전의 것만 감싸며 서로 겹치지 않는다', () => {
    const [seoul, virginia] = regionFramesOf(two)
    expect([seoul.region, virginia.region]).toEqual([FIRST_REGION_ID, SECOND_REGION_ID])
    for (const { frames } of [seoul, virginia]) expect(frames.map(({ kind }) => kind)).toEqual(['region', 'vpc', 'public', 'private', 'data'])
    // 같은 구성이라 네모도 같은 모양이고, 둘째는 놓인 만큼 아래다
    const down = ({ x, y, width, height }: Rect): Rect => ({ x, y: y + 360, width, height })
    expect(virginia.frames.map(({ rect }) => rect)).toEqual(seoul.frames.map(({ rect }) => down(rect)))
    expect(virginia.cluster).toEqual(seoul.cluster && down(seoul.cluster))
    expect(seoul.frames[0].rect.y + seoul.frames[0].rect.height).toBeLessThan(virginia.frames[0].rect.y)
  })

  it('AC-16 클러스터 틀은 틀 밖의 것(사용자)이 바로 부르는 Service 이름표도 감싼다', () => {
    const direct = { ...two, connections: ['korea', 'us'].map((id) => createConnection(`c-${id}`, id, 'virginia-api')) }
    const widthOf = (architecture: Architecture) => regionFramesOf(architecture)[1].cluster?.width ?? 0
    expect(widthOf(direct)).toBeGreaterThan(widthOf({ ...two, connections: [] }))
  })

  it('리전이 하나면 앞과 같은 네모이고, 요소가 없는 리전은 틀이 없다', () => {
    const cluster = clusterFrameOf(BASELINE_ARCHITECTURE)
    expect(regionFramesOf(BASELINE_ARCHITECTURE)).toEqual([{ region: FIRST_REGION_ID, cluster, frames: diagramFramesOf(BASELINE_ARCHITECTURE.elements, cluster) }])
    expect(regionFramesOf({ ...BASELINE_ARCHITECTURE, elements: [], connections: [] })).toEqual([])
  })

  it('AC-16 이름표는 리전이 하나면 코드만이고, 둘 이상이면 이름이 붙는다', () => {
    expect(diagramFrameNameOf('region', 'us-east-1', null)).toBe('리전 us-east-1')
    expect(diagramFrameNameOf('region', 'us-east-1', '버지니아')).toBe('리전 us-east-1 · 버지니아')
    expect(diagramFrameNameOf('vpc', 'us-east-1', '버지니아')).toBe('VPC')
  })
})
