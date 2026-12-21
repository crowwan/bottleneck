// 떠 있는 요소의 내용 (SPEC-002 "올리면 뜨는 정보"). 고리가 알릴 때마다 그 요소의 내용을 만들고,
// 값이 그대로면 앞 객체를 돌려줘 떠 있는 층이 다시 그려지지 않는다. 떠 있는 요소 하나만 묻는다(blockStore 처럼 전부를 만들지 않는다)
import type { BlockStore } from '../canvas/blockStore'
import { tipOf, withBlockState, type Tip, type TipRow } from '../display/tips'
import type { SimLoop } from '../loop/simLoop'

export type TipStore = {
  subscribe(listener: () => void): () => void
  // 아키텍처에 없는 요소(지워졌거나 잘못된 id)는 null
  get(elementId: string): Tip | null
}

export function createTipStore(loop: SimLoop, blocks: BlockStore): TipStore {
  let last: Tip | null = null

  return {
    subscribe: loop.subscribe,
    get(elementId) {
      const text = tipOf(loop.getArchitecture(), loop.getResult(), elementId)
      const block = blocks.get(elementId)
      if (!text || !block) return null
      const next = withBlockState(text, block)
      if (last && sameTip(last, next)) return last
      last = next
      return next
    },
  }
}

function sameTip(a: Tip, b: Tip): boolean {
  return (
    a.name === b.name &&
    a.description === b.description &&
    a.state === b.state &&
    a.badge === b.badge &&
    sameRows(a.rows, b.rows)
  )
}

function sameRows(a: readonly TipRow[], b: readonly TipRow[]): boolean {
  return a.length === b.length && a.every(([term, value], index) => b[index][0] === term && b[index][1] === value)
}
