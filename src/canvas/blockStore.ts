// 요소마다 자기 블록 값만 받는 저장소(갱신 방법 (나), 잰 숫자는 #25 의 PR).
// 고리가 알릴 때 요소 전부의 값을 한 번 만들고, 값이 그대로인 요소는 앞 객체를 그대로 둔다.
// 요소 모양(ElementNode)은 useSyncExternalStore 로 자기 id 의 값만 읽으므로, 바뀐 블록만 다시 그린다.
// React Flow 에 넘기는 nodes 는 아키텍처가 바뀔 때만 새로 만든다
import type { ElementBlockProps } from '../element/ElementBlock'
import { blocksOf } from '../display/blocks'
import type { SimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import type { SimResult } from '../sim/step'

export type BlockStore = {
  subscribe(listener: () => void): () => void
  get(elementId: string): ElementBlockProps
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
      const block = blocks.get(elementId)
      if (!block) throw new Error(`아키텍처에 없는 요소의 블록 값을 물었다: ${elementId}`)
      return block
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
