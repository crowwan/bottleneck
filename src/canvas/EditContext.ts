// 캔버스에서 고치는 손동작을 받는 쪽(SPEC-003 "옮기기와 고르기", "잇기"). 앱(App)이 편집 상태와 고른 것을 갖고, 캔버스는
// React Flow 의 자리 바뀜(onNodesChange)·누르기·네모와 블록의 키를 이 처리기로 바꿔 넘긴다. 좁은 화면(보기만)에는 없다(null)
import { createContext } from 'react'
import type { Kind } from '../sim/architecture'
import type { Selection } from './selection'

export type EditActions = {
  select(selection: Selection | null): void // 이것만 고른다(앞의 것은 풀린다). null 이면 모두 푼다
  toggleElement(id: string): void // Shift + 누르기·Shift + Enter: 고른 것에 더하고, 이미 골랐으면 뺀다
  addElements(ids: readonly string[]): void // 네모에 걸친 요소를 고른 것에 더한다
  moveTo(ids: readonly string[], x: number, y: number): void // 끄는 동안: 첫 id(끄는 블록)가 포인터가 간 자리로, 나머지도 같은 만큼(20px 격자, 묶음)
  insertMoved(id: string, connection: string): void // 끌던 블록을 연결 위에 놓음: 그 사이로 옮겨 끼운다(SPEC-015, 옮긴 것과 한 묶음. 화면 밖이면 따라간다)
  land(ids: readonly string[]): void // 끌던 것을 놓음: 틀이 어긋나면 맞는 자리로 옮기거나 끌기 전으로 돌린다(SPEC-016, 옮긴 것과 한 묶음)
  moveBy(ids: readonly string[], dx: number, dy: number): void // 화살표 키: 지금 자리에서(묶음). 첫 id 가 격자의 기준이다. 틀이 어긋나는 자리는 건너뛴다
  settle(): void // 끌기를 끝냄·블록을 떠남: 묶음을 닫아 한 단계로. 고른 것을 바꾸는 처리기(select 등)도 먼저 닫는다
  connect(from: string, to: string): void // 붙는 자리에서 끌어 놓음: from → to 연결(받으면 새 연결을 고른다)
  connectableKinds(from: string): readonly Kind[] // ＋ 판: from 뒤에 이을 수 있는 종류(src/edit). 비어 있으면 ＋ 가 없다
  addConnected(from: string, kind: Kind): string | null // ＋ 판에서 고름: 오른쪽 한 칸에 놓고 이어 새 요소를 고른다(화면 밖이면 따라간다). 새 요소 id
}

// 요소 모양(ElementNode)이 블록의 키(Enter·화살표)와 포커스 떠남에 쓴다. 처리기는 늘 같은 객체라 요소가 다시 그려지지 않는다
export const EditContext = createContext<EditActions | null>(null)

// 고른 요소들. 블록에서 누른 화살표 키가 고른 것 모두를 옮긴다(SPEC-009). 고른 것이 바뀔 때만 새 값이라, 옮기는 동안에는 이것으로 요소가 다시 그려지지 않는다
export const SelectedIdsContext = createContext<readonly string[]>([])
