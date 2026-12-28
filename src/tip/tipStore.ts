// 떠 있는 요소의 내용 (SPEC-002 "올리면 뜨는 정보"). 고리가 알릴 때마다 그 요소의 내용을 만들고,
// 언어가 바뀔 때도 알린다(SPEC-021). 값이 그대로면 앞 객체를 돌려줘 떠 있는 층이 다시 그려지지 않는다. 떠 있는 요소 하나만 묻는다(blockStore 처럼 전부를 만들지 않는다)
import type { BlockStore } from '../canvas/blockStore'
import { latencyLineOf } from '../display/latency'
import { flowLineOf, outageLineOf } from '../display/road'
import { destinationRegionOf, userLinesOf } from '../display/routes'
import { tipOf, withBlockState, type Tip, type TipRow } from '../display/tips'
import { modeLabel } from '../element/kinds'
import { withLanguage } from '../language/language'
import type { SimLoop } from '../loop/simLoop'
import { connectionMode } from '../sim/architecture'

// 연결의 내용: 앞·뒤 요소의 이름, 방식의 화면 이름(Route 53 에서 나가면 가는 리전까지, "호출 · 서울"), 흐르는 양의 한 줄(SPEC-015), 멈춘 리전으로 가는 길이면 그 한 줄(SPEC-020), Route 53 에서 나가면 그 길로 가는 사용자마다 한 줄(SPEC-019), 리전을 건너면 지연의 한 줄(SPEC-018), Service 가 있으면 그 한 줄(SPEC-010)
type ConnectionText = { readonly from: string; readonly to: string; readonly mode: string; readonly lines: readonly string[] }

// 뜬 것의 내용: 요소의 값 목록, 또는 연결의 줄들
export type TipContent = ({ readonly type: 'element' } & Tip) | ({ readonly type: 'connection' } & ConnectionText)

// 연결의 대상 id. 요소와 연결의 id 는 따로 매겨져 같을 수 있어 앞에 붙여 가른다
const CONNECTION_PREFIX = 'connection:'
export function connectionTipId(connectionId: string): string {
  return `${CONNECTION_PREFIX}${connectionId}`
}

export type TipStore = {
  subscribe(listener: () => void): () => void
  // 아키텍처에 없는 요소와 연결(지워졌거나 잘못된 id)은 null
  get(targetId: string): TipContent | null
}

export function createTipStore(loop: SimLoop, blocks: BlockStore): TipStore {
  let last: TipContent | null = null

  function connectionTextOf(connectionId: string): ConnectionText | null {
    const architecture = loop.getArchitecture()
    const { elements, connections } = architecture
    const connection = connections.find(({ id }) => id === connectionId)
    const from = elements.find(({ id }) => id === connection?.from)
    const to = elements.find(({ id }) => id === connection?.to)
    if (connection === undefined || from === undefined || to === undefined) return null
    const latency = latencyLineOf(architecture, connection)
    const service = blocks.getService(connectionId)
    const result = loop.getResult()
    const region = destinationRegionOf(architecture, connectionId)
    const outage = outageLineOf(architecture, result, connectionId)
    const mode = modeLabel(connectionMode(from.kind, to.kind))
    return {
      from: from.name,
      to: to.name,
      mode: region === null ? mode : `${mode} · ${region}`,
      lines: [flowLineOf(architecture, result, connectionId), ...(outage ? [outage] : []), ...userLinesOf(architecture, result, connectionId), ...(latency ? [latency] : []), ...(service ? [service.line] : [])],
    }
  }

  function contentOf(targetId: string): TipContent | null {
    if (targetId.startsWith(CONNECTION_PREFIX)) {
      const text = connectionTextOf(targetId.slice(CONNECTION_PREFIX.length))
      return text && { type: 'connection', ...text }
    }
    const text = tipOf(loop.getArchitecture(), loop.getResult(), targetId)
    const block = blocks.get(targetId)
    return text && block && { type: 'element', ...withBlockState(text, block) }
  }

  return {
    subscribe: withLanguage(loop.subscribe),
    get(targetId) {
      const next = contentOf(targetId)
      if (last && next && sameContent(last, next)) return last
      if (next) last = next
      return next
    },
  }
}

function sameContent(a: TipContent, b: TipContent): boolean {
  if (a.type === 'connection') return b.type === 'connection' && sameConnection(a, b)
  return b.type === 'element' && sameTip(a, b)
}

function sameConnection(a: ConnectionText, b: ConnectionText): boolean {
  return a.from === b.from && a.to === b.to && a.mode === b.mode && a.lines.join('\n') === b.lines.join('\n')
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
