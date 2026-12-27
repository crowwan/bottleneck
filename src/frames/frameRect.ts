// 클러스터 틀의 네모 (SPEC-010 "캔버스의 틀"): 모든 Deployment 블록을 이름표와 Service 이름표까지 감싼다. 캔버스 좌표이고, 저장하지 않고 그릴 때마다 구한다
import { BLOCK_SIZE, LABEL_SPACE, type Rect } from '../edit/footprint'
import { regionIdOf, type Architecture, type SimElement } from '../sim/architecture'
import { isDeployment } from '../sim/products'
import { serviceBoxOf, servicePlacesOf } from './servicePlace'

// 자리를 JS 가 구하므로 값으로 갖는다. 토큰(--frame-pad·--frame-head-h·--badge-h·--text-canvas-sub)과 맞는지는 src/styles/tokens.test.ts 가 본다
export const FRAME_PAD = 20 // 블록(아래는 이름표)과 틀의 선 사이. 아래는 영역 띠의 한 줄이 든다
export const FRAME_HEAD_H = 28 // 머리 한 줄
export const BADGE_SPACE = 24 // 블록 위 배지의 자리(배지 19px + 띄움 4px). 맨 윗줄 블록의 배지가 머리를 가리지 않게
export const FRAME_MIN_W = 240 // Deployment 가 하나여도 머리의 글자("EKS 클러스터 노드 10 +2 노드 최대")와 양옆의 Service 이름표가 들어가는 폭
export const SERVICE_BREATHING = 2 // Service 이름표의 상자(폭이 넉넉하다)와 틀의 선 사이

// region: 그 리전(id)의 클러스터만(SPEC-018). 없으면 문서의 Deployment 모두를 감싼다. Deployment 가 없으면 null
export function clusterFrameOf(architecture: Pick<Architecture, 'elements' | 'connections'>, region?: string): Rect | null {
  const isMine = (element: SimElement) => region === undefined || regionIdOf(element) === region
  const deployments = architecture.elements.filter(isDeployment).filter(isMine)
  if (deployments.length === 0) return null

  const blocks = unionOf(deployments.map(blockBoxOf))
  const left = blocks.x - FRAME_PAD
  const right = blocks.x + blocks.width + FRAME_PAD
  const widening = Math.max(0, FRAME_MIN_W - (right - left)) / 2
  const top = blocks.y
  const bottom = blocks.y + blocks.height + FRAME_PAD

  // Service 이름표가 틀의 선에 걸치지 않게, 이름표가 그보다 나가는 쪽만 넓힌다
  const services = serviceBoxesOf(architecture, isMine)
  const frameLeft = Math.min(left - widening, ...services.map(({ x }) => x - SERVICE_BREATHING))
  const frameRight = Math.max(right + widening, ...services.map(({ x, width }) => x + width + SERVICE_BREATHING))
  const frameTop = Math.min(top, ...services.map(({ y }) => y)) - FRAME_HEAD_H // 머리의 글자도 비킨다
  const frameBottom = Math.max(bottom, ...services.map(({ y, height }) => y + height + FRAME_PAD)) // 아래 여백에는 영역 띠가 있다(SPEC-016)
  return { x: frameLeft, y: frameTop, width: frameRight - frameLeft, height: frameBottom - frameTop }
}

// 블록 하나가 틀 안에서 차지하는 상자: 위의 배지 자리와 아래 이름표까지. 이름표는 블록 아래 가운데라 길면 양옆으로 나온다
export function blockBoxOf({ x, y, name }: Pick<SimElement, 'x' | 'y' | 'name'>): Rect {
  const overhang = Math.max(0, labelWidthOf(name) - BLOCK_SIZE.width) / 2
  return { x: x - overhang, y: y - BADGE_SPACE, width: BLOCK_SIZE.width + 2 * overhang, height: BADGE_SPACE + BLOCK_SIZE.height + LABEL_SPACE }
}

// 네모들을 모두 감싸는 가장 작은 네모. 하나는 있어야 한다
export function unionOf(rects: readonly Rect[]): Rect {
  let [x, y, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const rect of rects) {
    x = Math.min(x, rect.x)
    y = Math.min(y, rect.y)
    right = Math.max(right, rect.x + rect.width)
    bottom = Math.max(bottom, rect.y + rect.height)
  }
  return { x, y, width: right - x, height: bottom - y }
}

// 앞 요소는 어느 리전의 것이든, 받는 Deployment 가 제 것인 이름표만
function serviceBoxesOf(architecture: Pick<Architecture, 'elements' | 'connections'>, isMine: (element: SimElement) => boolean): Rect[] {
  const places = servicePlacesOf(architecture)
  const byId = new Map(architecture.elements.map((element) => [element.id, element]))
  return architecture.connections.flatMap(({ id, to }) => {
    const place = places.get(id)
    const block = byId.get(to)
    return place && block && isMine(block) ? [serviceBoxOf(block, place)] : []
  })
}

// 이름표의 폭을 어림한다. 화면을 재지 않아 그리기 전에도 같은 값이고, 잘리지 않게 글자마다 넉넉한 쪽으로 잡는다
export const LABEL_TEXT = 11.5 // --text-canvas-sub
function labelWidthOf(name: string): number {
  const ems = [...name].reduce((sum, letter) => sum + (/[a-z0-9 .,:;'"!|()[\]/_-]/.test(letter) && !/[mw]/.test(letter) ? 0.65 : 1), 0)
  return ems * LABEL_TEXT
}
