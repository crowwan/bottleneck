// 계산 결과 → 위 줄의 요약 글자 (SPEC-002 "위 줄"). React 를 모르는 순수 함수
// 발생원이 여럿이면 응답 시간과 오류율은 보내는 양(설정의 초당 양)으로 무게를 둔 평균이다
// 이어지지 않은(나가는 연결이 없는) 발생원은 뺀다. 보낼 곳이 없어 응답 시간 0 이 평균을 끌어내린다(SPEC-003 #73)
import { formatDuration, formatErrorRate } from '../display/format'
import type { Architecture } from '../sim/architecture'
import type { SimResult } from '../sim/step'

export type Summary = {
  readonly responseTime: string
  readonly errorRate: string
  readonly firstDown: string | null // 먼저 무너진 곳의 요소 이름. 없으면 null(화면은 "없음")
}

// 보낼 요청이 없어(이어진 발생원이 없거나 보내는 양이 모두 0) 평균을 낼 수 없을 때
const NO_VALUE = '—'

export function summaryOf(architecture: Architecture, result: Pick<SimResult, 'sources' | 'firstDown'>): Summary {
  let weight = 0
  let responseTime = 0
  let errorRate = 0
  const connected = new Set(architecture.connections.map((connection) => connection.from))
  for (const element of architecture.elements) {
    const sent = result.sources.get(element.id)
    if (element.kind !== 'source' || !sent || !connected.has(element.id)) continue
    const amount = element.settings.requestsPerSecond
    weight += amount
    responseTime += amount * sent.responseTime
    errorRate += amount * sent.errorRate
  }
  const firstDown = result.firstDown === null ? null : nameOf(architecture, result.firstDown)
  if (weight === 0) return { responseTime: NO_VALUE, errorRate: NO_VALUE, firstDown }
  return { responseTime: formatDuration(responseTime / weight), errorRate: formatErrorRate(errorRate / weight), firstDown }
}

function nameOf(architecture: Architecture, elementId: string): string {
  return architecture.elements.find((element) => element.id === elementId)?.name ?? elementId
}
