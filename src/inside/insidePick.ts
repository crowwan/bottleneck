// 클러스터 안에서 고른 것(SPEC-017 "안에서의 조각과 카드"). 순수 함수.
// 들어간 클러스터의 리전(region, SPEC-018)은 층(App)이 갖는다. 바깥의 고른 것(canvas/selection.ts)과 따로 갖는다. 안에서는 늘 무엇인가 골라져 있고(빈 곳은 클러스터), 노드는 안에서만 고른다
import { elementsSelection, onlyElementId, type Selection } from '../canvas/selection'
import type { Architecture } from '../sim/architecture'
import { deploymentsIn } from '../sim/products'

export type InsidePick = { readonly type: 'cluster' } | { readonly type: 'deployment'; readonly id: string } | { readonly type: 'node'; readonly number: number }

export const CLUSTER_PICK: InsidePick = { type: 'cluster' }

// 바깥에서 고른 채 들어온 것. 들어온 리전의 Deployment 하나가 아니면 클러스터다
export function pickOf(architecture: Architecture, selection: Selection | null, region: string): InsidePick {
  const id = onlyElementId(selection)
  return id === null ? CLUSTER_PICK : remainingPick(architecture, { type: 'deployment', id }, region)
}

// 지금도 있는 것. Deployment 가 그 리전에서 없어졌거나 제품이 바뀌었으면 클러스터다. 노드가 있는지는 계산의 결과가 안다(App)
export function remainingPick(architecture: Architecture, pick: InsidePick, region: string): InsidePick {
  return pick.type !== 'deployment' || deploymentsIn(architecture, region).some(({ id }) => id === pick.id) ? pick : CLUSTER_PICK
}

// 요소와 클러스터의 카드(SelectedPanel)가 받는 모양. 노드의 카드는 따로라 null
export function selectionOfPick(pick: InsidePick, region: string): Selection | null {
  switch (pick.type) {
    case 'cluster':
      return { type: 'cluster', region }
    case 'deployment':
      return elementsSelection([pick.id])
    case 'node':
      return null
  }
}
