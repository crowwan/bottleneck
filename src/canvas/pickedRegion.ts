import { regionIdOf, type Architecture } from '../sim/architecture'
import { selectedElementIds, type Selection } from './selection'

// 고른 것의 리전(id, SPEC-018 "놓기와 옮기기"): 새 요소를 눌러 놓을 리전이다. 리전이나 클러스터를 골랐으면 그 리전, 여럿이면 처음 고른 틀 안의 요소의 리전.
// 고른 것이 없거나 틀 밖의 것 · 연결이면 null
export function pickedRegionOf(architecture: Architecture, selection: Selection | null): string | null {
  if (selection?.type === 'region') return selection.id
  if (selection?.type === 'cluster') return selection.region
  for (const id of selectedElementIds(selection)) {
    const element = architecture.elements.find((candidate) => candidate.id === id)
    const region = element ? regionIdOf(element) : null
    if (region !== null) return region
  }
  return null
}
