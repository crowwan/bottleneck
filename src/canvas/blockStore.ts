// 요소마다 자기 블록 값만 받는 저장소(갱신 방법 (나), 잰 숫자는 #25 의 PR).
// 고리가 알릴 때 요소 전부의 값을 한 번 만들고, 값이 그대로인 요소는 앞 객체를 그대로 둔다.
// 요소 모양(ElementNode)은 useSyncExternalStore 로 자기 id 의 값만 읽으므로, 바뀐 블록만 다시 그린다.
// React Flow 에 넘기는 nodes 는 아키텍처가 바뀔 때만 새로 만든다.
// 아키텍처에 없는 요소는 값 없음(null)이다. 요소가 사라지는 길(지우기·되돌리기)에서 고리는 이미 새 아키텍처인데
// React Flow 가 요소 목록을 따라잡기 전에 그 요소 모양이 한 번 더 그려질 수 있다(포커스가 떠나는 처리 등). 그때 모양은 아무것도 그리지 않는다
import type { ElementBlockProps } from '../element/ElementBlock'
import { blocksOf } from '../display/blocks'
import type { SimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import type { SimResult } from '../sim/step'

export type BlockStore = {
  subscribe(listener: () => void): () => void
  get(elementId: string): ElementBlockProps | null // 아키텍처에 없는 요소는 null
}

export function createBlockStore(loop: SimLoop): BlockStore {
  let seen: { readonly architecture: Architecture; readonly result: SimResult } | null = null
  let blocks = new Map<string, ElementBlockProps>()

  // 결과나 아키텍처가 바뀌었을 때만 다시 만든다. 값이 같은 블록은 앞 객체를 쓴다
  function refresh(): void {
    const architecture = loop.getArchitecture()
    const result = loop.getResult()
    if (seen?.architecture === architecture && seen.result === result) return
    seen = { architecture, result }
    const next = blocksOf(architecture, result)
    for (const [id, block] of next) {
      const previous = blocks.get(id)
      if (previous && sameBlock(previous, block)) next.set(id, previous)
    }
    blocks = next
  }

  return {
    subscribe: loop.subscribe,
    get(elementId) {
      refresh()
      return blocks.get(elementId) ?? null
    },
  }
}

// 블록에 그려지는 값이 모두 같은가
function sameBlock(a: ElementBlockProps, b: ElementBlockProps): boolean {
  if (a.kind === 'source' || b.kind === 'source') {
    return a.kind === b.kind && a.name === b.name && a.primary === b.primary
  }
  return (
    a.kind === b.kind &&
    a.name === b.name &&
    a.state === b.state &&
    a.badge === b.badge &&
    a.usage === b.usage &&
    a.cells === b.cells &&
    a.primary === b.primary &&
    a.secondary === b.secondary
  )
}
