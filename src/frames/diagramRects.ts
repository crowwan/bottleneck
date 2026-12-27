// 구성도 틀의 네모 (SPEC-016 "틀과 그 안에 드는 것"): 리전 ⊃ VPC ⊃ 서브넷 셋. 드는 자리는 제품 표(src/sim/products.ts)의 값이 정한다.
// 클러스터 틀처럼 캔버스 좌표이고, 저장하지 않고 그릴 때마다 구한다. 자리가 어긋나 틀끼리 겹쳐도 그대로 돌려준다
import type { Rect } from '../edit/footprint'
import { regionIdOf, type Architecture, type RegionCode, type SimElement } from '../sim/architecture'
import { PRODUCTS, type NetworkPlace } from '../sim/products'
import { blockBoxOf, clusterFrameOf, FRAME_PAD, unionOf } from './frameRect'

const SUBNETS = ['public', 'private', 'data'] as const satisfies readonly NetworkPlace[]

export type DiagramFrameKind = 'region' | 'vpc' | (typeof SUBNETS)[number]

export type DiagramFrame = { readonly kind: DiagramFrameKind; readonly rect: Rect }

const FRAME_NAMES: Record<Exclude<DiagramFrameKind, 'region'>, string> = {
  vpc: 'VPC',
  public: '퍼블릭 서브넷',
  private: '프라이빗 서브넷',
  data: '데이터 서브넷',
}

// 틀의 이름표. 리전의 틀은 제 코드를 적고, 이름(regionName)이 있으면 붙인다(SPEC-018: 리전이 둘 이상일 때, regions.ts 의 regionLabelOf)
export function diagramFrameNameOf(kind: DiagramFrameKind, regionCode: RegionCode, regionName: string | null): string {
  if (kind !== 'region') return FRAME_NAMES[kind]
  return regionName === null ? `리전 ${regionCode}` : `리전 ${regionCode} · ${regionName}`
}

// 리전 하나의 틀들
export type RegionFrames = {
  readonly region: string // 리전의 id
  readonly cluster: Rect | null
  readonly frames: readonly DiagramFrame[] // 바깥 틀부터. 하나는 있다
}

// 리전마다의 틀(SPEC-018), 만든 차례. 요소가 없는 리전은 틀이 없다
export function regionFramesOf(architecture: Pick<Architecture, 'regions' | 'elements' | 'connections'>): RegionFrames[] {
  return architecture.regions.flatMap(({ id }) => {
    const cluster = clusterFrameOf(architecture, id)
    const frames = diagramFramesOf(architecture.elements.filter((element) => regionIdOf(element) === id), cluster)
    return frames.length === 0 ? [] : [{ region: id, cluster, frames }]
  })
}

// 블록 하나의 상자(배지 · 이름표까지)와 드는 자리
export type PlacedBox = { readonly network: NetworkPlace; readonly rect: Rect }

// 바깥 틀부터. 드는 것이 없는 틀은 없다. clusterFrame 은 클러스터 틀의 네모(frameRect.ts)이고 프라이빗 서브넷이 통째로 감싼다
export function diagramFramesOf(elements: readonly SimElement[], clusterFrame: Rect | null): DiagramFrame[] {
  return framesAround(elements.map((element) => ({ network: PRODUCTS[element.product].network, rect: blockBoxOf(element) })), clusterFrame)
}

// 상자를 이미 구해 둔 쪽(맞는 자리 찾기, src/edit/fit.ts)은 이것을 바로 부른다
export function framesAround(boxes: readonly PlacedBox[], clusterFrame: Rect | null): DiagramFrame[] {
  const boxesIn = (place: NetworkPlace) => boxes.filter(({ network }) => network === place).map(({ rect }) => rect)

  const subnets = SUBNETS.flatMap((kind) => frameAround(kind, kind === 'private' && clusterFrame ? [...boxesIn(kind), clusterFrame] : boxesIn(kind)))
  const vpc = frameAround('vpc', subnets.map(({ rect }) => rect))
  const region = frameAround('region', [...vpc.map(({ rect }) => rect), ...boxesIn('regional')])
  return [...region, ...vpc, ...subnets]
}

// 그 자리에 드는 것을 감싸는 틀들(안쪽부터). 틀 밖(인터넷)이면 빈 목록
export const FRAMES_OF_PLACE: Record<NetworkPlace, readonly DiagramFrameKind[]> = {
  internet: [],
  regional: ['region'],
  public: ['public', 'vpc', 'region'],
  private: ['private', 'vpc', 'region'],
  data: ['data', 'vpc', 'region'],
}

// 이름표는 위 여백 안에 놓인다(DiagramFrames.css)
function frameAround(kind: DiagramFrameKind, inside: readonly Rect[]): DiagramFrame[] {
  if (inside.length === 0) return []
  const { x, y, width, height } = unionOf(inside)
  return [{ kind, rect: { x: x - FRAME_PAD, y: y - FRAME_PAD, width: width + 2 * FRAME_PAD, height: height + 2 * FRAME_PAD } }]
}
