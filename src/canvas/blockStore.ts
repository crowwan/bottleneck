// 요소마다 자기 블록 값만 받는 저장소(갱신 방법 (나), 잰 숫자는 #25 의 PR).
// 고리가 알릴 때 요소 전부의 값을 한 번 만들고, 값이 그대로인 요소는 앞 객체를 그대로 둔다.
// 요소 모양(ElementNode)은 useSyncExternalStore 로 자기 id 의 값만 읽으므로, 바뀐 블록만 다시 그린다.
// 연결 선(ConnectionEdge)이 읽는 Service 의 글자(SPEC-010)도 같은 방법으로 준다: 글자가 바뀐 연결만 다시 그린다.
// 배지와 단위가 든 값이라 언어가 바뀌면 다시 구해 알린다(SPEC-021). 글자가 든 다른 저장소도 이 방법을 따른다.
// React Flow 에 넘기는 nodes 는 아키텍처가 바뀔 때만 새로 만든다.
// 아키텍처에 없는 요소는 값 없음(null)이다. 요소가 사라지는 길(지우기·되돌리기)에서 고리는 이미 새 아키텍처인데
// React Flow 가 요소 목록을 따라잡기 전에 그 요소 모양이 한 번 더 그려질 수 있다(포커스가 떠나는 처리 등). 그때 모양은 아무것도 그리지 않는다
import type { ElementBlockProps } from '../element/ElementBlock'
import { blocksOf } from '../display/blocks'
import { sameService, servicesOf, type ServiceText } from '../display/service'
import { getLanguage, withLanguage, type Language } from '../language/language'
import type { SimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import type { SimResult } from '../sim/step'

export type BlockStore = {
  subscribe(listener: () => void): () => void
  get(elementId: string): ElementBlockProps | null // 아키텍처에 없는 요소는 null
  getService(connectionId: string): ServiceText | null // Service 가 없는 연결은 null
}

export function createBlockStore(loop: SimLoop): BlockStore {
  let seen: { readonly architecture: Architecture; readonly result: SimResult; readonly language: Language } | null = null
  let blocks = new Map<string, ElementBlockProps>()
  let services = new Map<string, ServiceText>()

  // 결과나 아키텍처, 언어가 바뀌었을 때만 다시 만든다. 값이 같은 블록은 앞 객체를 쓴다
  function refresh(): void {
    const architecture = loop.getArchitecture()
    const result = loop.getResult()
    const language = getLanguage()
    if (seen?.architecture === architecture && seen.result === result && seen.language === language) return
    seen = { architecture, result, language }
    blocks = keepSame(blocks, blocksOf(architecture, result), sameBlock)
    services = keepSame(services, servicesOf(architecture, result), sameService)
  }

  return {
    subscribe: withLanguage(loop.subscribe),
    get(elementId) {
      refresh()
      return blocks.get(elementId) ?? null
    },
    getService(connectionId) {
      refresh()
      return services.get(connectionId) ?? null
    },
  }
}

// 새로 만든 값 가운데 앞과 같은 것은 앞 객체로 바꾼다
function keepSame<Value>(previous: ReadonlyMap<string, Value>, next: Map<string, Value>, same: (a: Value, b: Value) => boolean): Map<string, Value> {
  for (const [id, value] of next) {
    const before = previous.get(id)
    if (before !== undefined && same(before, value)) next.set(id, before)
  }
  return next
}

// 블록에 그려지는 값이 모두 같은가
function sameBlock(a: ElementBlockProps, b: ElementBlockProps): boolean {
  if (a.kind === 'source' || b.kind === 'source') {
    return a.kind === b.kind && a.name === b.name && a.primary === b.primary
  }
  if (a.kind === 'dns' || b.kind === 'dns') {
    return a.kind === b.kind && a.name === b.name && a.state === b.state && a.badge === b.badge && a.primary === b.primary
  }
  return (
    a.kind === b.kind &&
    a.name === b.name &&
    a.state === b.state &&
    a.badge === b.badge &&
    a.usage === b.usage &&
    a.cells === b.cells &&
    a.primary === b.primary &&
    a.outage === b.outage
  )
}
