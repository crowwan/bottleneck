// 고른 것(SPEC-003 "옮기기와 고르기", SPEC-009 "여럿 고르기", SPEC-010 "캔버스의 틀"): 요소 여럿, 연결 하나, 클러스터, 또는 리전(SPEC-018). 앱(App)의 상태다.
// 하나를 고른 것은 ids 가 하나다. ids 는 비지 않는다(고른 것이 없으면 null)
import { regionIdOf, type Architecture } from '../sim/architecture'
import { deploymentsIn } from '../sim/products'

export type Selection =
  | { readonly type: 'elements'; readonly ids: readonly string[] }
  | { readonly type: 'connection'; readonly id: string }
  | { readonly type: 'cluster'; readonly region: string } // 리전(id)마다 하나다(SPEC-018)
  | { readonly type: 'region'; readonly id: string }

export function elementsSelection(ids: readonly string[]): Selection | null {
  return ids.length === 0 ? null : { type: 'elements', ids }
}

const NO_IDS: readonly string[] = []

export function selectedElementIds(selection: Selection | null): readonly string[] {
  return selection?.type === 'elements' ? selection.ids : NO_IDS
}

// 손에 잡은 블록(끄는·포커스가 있는)을 맨 앞에. 여럿을 옮길 때 첫 요소가 격자의 기준이다(src/edit/moves)
export function withLead(ids: readonly string[], lead: string): readonly string[] {
  return [lead, ...ids.filter((id) => id !== lead)]
}

// 요소를 하나만 골랐으면 그 id, 아니면 null. 하나일 때만 쓰는 곳(패널의 요소 줄 · ＋ · 붙는 자리 · 그래프 · 클러스터 칸)은 모두 이것으로 묻는다
export function onlyElementId(selection: Selection | null): string | null {
  const ids = selectedElementIds(selection)
  return ids.length === 1 ? ids[0] : null
}

export function hasManyElements(selection: Selection | null): boolean {
  return selectedElementIds(selection).length > 1
}

// Shift + 누르기 · Shift + Enter: 더하고, 이미 골랐으면 뺀다. 연결 · 클러스터 · 리전을 고른 채면 그것을 풀고 그 요소 하나
export function toggleElement(selection: Selection | null, id: string): Selection | null {
  const ids = selectedElementIds(selection)
  return elementsSelection(ids.includes(id) ? ids.filter((each) => each !== id) : [...ids, id])
}

// 네모에 걸친 요소를 더한다. 더할 것이 없으면 그대로(고른 연결 · 클러스터 · 리전도 그대로)
export function addElements(selection: Selection | null, added: readonly string[]): Selection | null {
  const ids = selectedElementIds(selection)
  const fresh = added.filter((id) => !ids.includes(id))
  return fresh.length === 0 ? selection : elementsSelection([...ids, ...fresh])
}

export function isSameSelection(a: Selection | null, b: Selection | null): boolean {
  if (a === null || b === null) return a === b
  switch (a.type) {
    case 'cluster':
      return b.type === 'cluster' && a.region === b.region
    case 'region':
      return b.type === 'region' && a.id === b.id
    case 'connection':
      return b.type === 'connection' && a.id === b.id
    case 'elements':
      return b.type === 'elements' && a.ids.length === b.ids.length && a.ids.every((id, index) => id === b.ids[index])
  }
}

// 아키텍처에 남아 있는 것만. 모두 있으면 같은 객체를 돌려준다
export function existingSelection(architecture: Architecture, selection: Selection | null): Selection | null {
  const { elements, connections } = architecture
  if (selection === null) return null
  switch (selection.type) {
    case 'cluster':
      // 틀은 그 리전에 Deployment 가 있을 때만 있다
      return deploymentsIn(architecture, selection.region).length > 0 ? selection : null
    case 'region':
      // 요소가 없는 리전(빈 문서의 마지막 하나)은 틀도 없다
      return elements.some((element) => regionIdOf(element) === selection.id) ? selection : null
    case 'connection':
      return connections.some(({ id }) => id === selection.id) ? selection : null
    case 'elements': {
      const ids = selection.ids.filter((id) => elements.some((element) => element.id === id))
      return ids.length === selection.ids.length ? selection : elementsSelection(ids)
    }
  }
}
