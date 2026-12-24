// 구성도 틀의 네모 (SPEC-016 "틀과 그 안에 드는 것"): 리전 ⊃ VPC ⊃ 서브넷 셋. 드는 자리는 제품 표(src/sim/products.ts)의 값이 정한다.
// 클러스터 틀처럼 캔버스 좌표이고, 저장하지 않고 그릴 때마다 구한다. 자리가 어긋나 틀끼리 겹쳐도 그대로 돌려준다
import type { Rect } from '@xyflow/react'
import type { SimElement } from '../sim/architecture'
import { PRODUCTS, type NetworkPlace } from '../sim/products'
import { blockBoxOf, FRAME_PAD, unionOf } from './frameRect'

const SUBNETS = ['public', 'private', 'data'] as const satisfies readonly NetworkPlace[]

export type DiagramFrameKind = 'region' | 'vpc' | (typeof SUBNETS)[number]

export type DiagramFrame = { readonly kind: DiagramFrameKind; readonly rect: Rect }

export const DIAGRAM_FRAME_NAMES: Record<DiagramFrameKind, string> = {
  region: '리전 ap-northeast-2',
  vpc: 'VPC',
  public: '퍼블릭 서브넷',
  private: '프라이빗 서브넷',
  data: '데이터 서브넷',
}

// 바깥 틀부터. 드는 것이 없는 틀은 없다. clusterFrame 은 클러스터 틀의 네모(frameRect.ts)이고 프라이빗 서브넷이 통째로 감싼다
export function diagramFramesOf(elements: readonly SimElement[], clusterFrame: Rect | null): DiagramFrame[] {
  const boxesIn = (place: NetworkPlace) => elements.filter(({ product }) => PRODUCTS[product].network === place).map(blockBoxOf)

  const subnets = SUBNETS.flatMap((kind) => frameAround(kind, kind === 'private' && clusterFrame ? [...boxesIn(kind), clusterFrame] : boxesIn(kind)))
  const vpc = frameAround('vpc', subnets.map(({ rect }) => rect))
  const region = frameAround('region', [...vpc.map(({ rect }) => rect), ...boxesIn('regional')])
  return [...region, ...vpc, ...subnets]
}

// 이름표는 위 여백 안에 놓인다(DiagramFrames.css)
function frameAround(kind: DiagramFrameKind, inside: readonly Rect[]): DiagramFrame[] {
  if (inside.length === 0) return []
  const { x, y, width, height } = unionOf(inside)
  return [{ kind, rect: { x: x - FRAME_PAD, y: y - FRAME_PAD, width: width + 2 * FRAME_PAD, height: height + 2 * FRAME_PAD } }]
}
