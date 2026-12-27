// 끄는 동안 보여 줄 것(SPEC-016 "맞는 자리에 놓이기"): 들 틀과, 놓으면 옮겨질 자리. 순수 함수. 놓을 때와 같은 규칙으로 구한다
import { applyCommand } from '../edit/commands'
import { shifted } from '../edit/fit'
import type { Spot } from '../edit/footprint'
import { firstUnusedNumber } from '../edit/ids'
import { dropOf } from '../edit/moves'
import { regionIdOf, type Architecture, type Kind, type SimElement } from '../sim/architecture'
import { PRODUCTS } from '../sim/products'
import { FRAMES_OF_PLACE, type DiagramFrameKind } from '../frames/diagramRects'

// 들 틀. 틀은 리전마다 있다(SPEC-018)
export type FrameHome = { readonly region: string; readonly kind: DiagramFrameKind }

export type DragPreview = {
  readonly homes: readonly FrameHome[]
  readonly spots: readonly Spot[] // 지금 자리에 그대로 놓이면 비어 있다
  readonly layout: Architecture // 틀을 그릴 아키텍처. 끌고 있는 것이 놓으면 들 리전의 것으로 되어 있다(SPEC-018)
}

// 끌고 있는 것: 캔버스의 블록들(before 는 끌기 전의 아키텍처), 또는 놓기 줄에서 끌어온 종류(spot 은 블록 왼쪽 위의 격자 자리)
export type Dragged = { readonly ids: readonly string[]; readonly before: Architecture } | { readonly kind: Kind; readonly spot: Spot }

export function dragPreviewOf(architecture: Architecture, dragged: Dragged | null): DragPreview {
  if (dragged === null) return { homes: [], spots: [], layout: architecture }
  return 'ids' in dragged ? previewOfBlocks(architecture, dragged.ids, dragged.before) : previewOfKind(architecture, dragged.kind, dragged.spot)
}

function previewOfBlocks(architecture: Architecture, ids: readonly string[], before: Architecture): DragPreview {
  const { crossed: layout, shift } = dropOf(architecture, before, ids)
  const held = layout.elements.filter(({ id }) => ids.includes(id))
  const homes = homesOf(held)
  if (shift === null) return { homes, layout, spots: before.elements.filter(({ id }) => ids.includes(id)) } // 끌기 전 자리로 돌아간다
  return { homes, layout, spots: shift.x === 0 && shift.y === 0 ? [] : held.map((element) => shifted(element, shift)) }
}

function previewOfKind(architecture: Architecture, kind: Kind, spot: Spot): DragPreview {
  const result = applyCommand(architecture, { type: 'addElement', kind, ...spot }, firstUnusedNumber(architecture))
  const placed = result.ok ? result.architecture.elements.find(({ id }) => id === result.created.elementId) : undefined
  return { homes: placed ? homesOf([placed]) : [], spots: placed && (placed.x !== spot.x || placed.y !== spot.y) ? [placed] : [], layout: architecture }
}

// 요소마다 제 리전의 가장 안쪽 틀. 같은 틀은 한 번만
function homesOf(elements: readonly SimElement[]): readonly FrameHome[] {
  const homes = elements.flatMap((element): FrameHome[] => {
    const region = regionIdOf(element)
    return region === null ? [] : FRAMES_OF_PLACE[PRODUCTS[element.product].network].slice(0, 1).map((kind) => ({ region, kind }))
  })
  return homes.filter(({ region, kind }, index) => homes.findIndex((home) => home.region === region && home.kind === kind) === index)
}
