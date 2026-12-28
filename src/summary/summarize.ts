// 계산 결과 → 위 줄의 요약 글자 (SPEC-002 "위 줄"). React 를 모르는 순수 함수
// 발생원이 여럿이면 응답 시간과 오류율은 보내는 양(그 시각의 양, 설정의 꼭대기가 아니다 — SPEC-005)으로 무게를 둔 평균이다
// 이어지지 않은(나가는 연결이 없는) 발생원은 뺀다. 보낼 곳이 없어 응답 시간 0 이 평균을 끌어내린다(SPEC-003 #73)
import { formatDuration, formatErrorRate } from '../display/format'
import { summaryWords } from '../language/words/summary'
import { connectedSourcesOf, type Architecture } from '../sim/architecture'
import type { ElementResult, SimResult } from '../sim/step'

export type Summary = {
  readonly responseTime: string
  readonly errorRate: string
  readonly firstDown: string | null // 먼저 무너진 곳의 요소 이름. 없으면 null(화면은 "없음")
  readonly outage: string | null // 무너진 요소가 없을 때 장애 중인 리전의 이름("서울", 둘이면 "서울 · 버지니아", SPEC-020). 오류율이 오르는데 "모두 버팀"이라 하지 않게
}

// 요약이 읽는 결과. 요소에서는 발생원의 나가는 양만 본다
export type SummarySource = Pick<SimResult, 'sources' | 'firstDown' | 'outages'> & {
  readonly elements: ReadonlyMap<string, Pick<ElementResult, 'outgoing'>>
}

// 보낼 요청이 없어(이어진 발생원이 없거나 보내는 양이 모두 0) 평균을 낼 수 없을 때
export const NO_VALUE = '—'

// 이어진 발생원들이 겪는 값(숫자). 위 줄의 글자와 그래프의 기록(src/graph/history.ts)이 같이 쓴다
export type ConnectedLoad = {
  readonly traffic: number // 보내는 양의 합(초당)
  readonly responseTime: number | null // 초. 보내는 요청이 없으면 null
  readonly errorRate: number | null // 0~1. 보내는 요청이 없으면 null
}

export function connectedLoadOf(architecture: Architecture, result: SummarySource): ConnectedLoad {
  let traffic = 0
  let responseTime = 0
  let errorRate = 0
  for (const { id } of connectedSourcesOf(architecture)) {
    const sent = result.sources.get(id)
    if (!sent) continue
    const amount = result.elements.get(id)?.outgoing ?? 0
    traffic += amount
    responseTime += amount * sent.responseTime
    errorRate += amount * sent.errorRate
  }
  if (traffic === 0) return { traffic, responseTime: null, errorRate: null }
  return { traffic, responseTime: responseTime / traffic, errorRate: errorRate / traffic }
}

export function summaryOf(architecture: Architecture, result: SummarySource): Summary {
  const { responseTime, errorRate } = connectedLoadOf(architecture, result)
  return {
    responseTime: responseTime === null ? NO_VALUE : formatDuration(responseTime),
    errorRate: errorRate === null ? NO_VALUE : formatErrorRate(errorRate),
    firstDown: result.firstDown === null ? null : nameOf(architecture, result.firstDown),
    outage: result.firstDown === null ? outageNamesOf(architecture, result.outages) : null,
  }
}

function outageNamesOf({ regions }: Architecture, outages: ReadonlySet<string>): string | null {
  const names = regions.filter(({ id }) => outages.has(id)).map(({ code }) => summaryWords().regions[code])
  return names.length === 0 ? null : names.join(' · ')
}

function nameOf(architecture: Architecture, elementId: string): string {
  return architecture.elements.find((element) => element.id === elementId)?.name ?? elementId
}
