// 떠 있는 요소의 내용 (SPEC-002 "올리면 뜨는 정보"). 고리가 알릴 때마다 그 요소의 내용을 만들고,
// 값이 그대로면 앞 객체를 돌려줘 떠 있는 층이 다시 그려지지 않는다. 떠 있는 요소 하나만 묻는다(blockStore 처럼 전부를 만들지 않는다)
import type { BlockStore } from '../canvas/blockStore'
import { sameService, type ServiceText } from '../display/service'
import { tipOf, withBlockState, type Tip, type TipRow } from '../display/tips'
import type { SimLoop } from '../loop/simLoop'

// 뜬 것의 내용: 요소의 값 목록, 또는 Service 가 있는 연결(SPEC-010)의 한 줄
export type TipContent = ({ readonly type: 'element' } & Tip) | ({ readonly type: 'connection' } & ServiceText)

// 연결의 대상 id. 요소와 연결의 id 는 따로 매겨져 같을 수 있어 앞에 붙여 가른다
const CONNECTION_PREFIX = 'connection:'
export function connectionTipId(connectionId: string): string {
  return `${CONNECTION_PREFIX}${connectionId}`
}

export type TipStore = {
  subscribe(listener: () => void): () => void
  // 아키텍처에 없는 요소(지워졌거나 잘못된 id)와 Service 가 없는 연결은 null
  get(targetId: string): TipContent | null
}

export function createTipStore(loop: SimLoop, blocks: BlockStore): TipStore {
  let last: TipContent | null = null

  function contentOf(targetId: string): TipContent | null {
    if (targetId.startsWith(CONNECTION_PREFIX)) {
      const service = blocks.getService(targetId.slice(CONNECTION_PREFIX.length))
      return service && { type: 'connection', ...service }
    }
    const text = tipOf(loop.getArchitecture(), loop.getResult(), targetId)
    const block = blocks.get(targetId)
    return text && block && { type: 'element', ...withBlockState(text, block) }
  }

  return {
    subscribe: loop.subscribe,
    get(targetId) {
      const next = contentOf(targetId)
      if (last && next && sameContent(last, next)) return last
      if (next) last = next
      return next
    },
  }
}

function sameContent(a: TipContent, b: TipContent): boolean {
  if (a.type === 'connection') return b.type === 'connection' && sameService(a, b)
  return b.type === 'element' && sameTip(a, b)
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
