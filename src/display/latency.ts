// 리전을 건너는 연결의 한 줄 (SPEC-018 "리전을 건너는 지연"). 올리면 뜨는 정보와 연결의 카드가 같은 글자를 쓴다. 순수 함수
import type { Architecture, Connection } from '../sim/architecture'
import { tipWords } from '../language/words/tips'
import { topologyOf } from '../sim/topology'
import { formatDuration } from './format'

// "리전 사이 177ms". 더해지는 지연이 없으면(같은 리전, 큐에 넣기 · 꺼내기, 외부 API) null
export function latencyLineOf(architecture: Architecture, connection: Connection): string | null {
  const latency = topologyOf(architecture).latencyOf(connection)
  return latency > 0 ? tipWords().betweenRegions(formatDuration(latency)) : null
}

// 카드에서 그 줄 아래: 값이 어디서 왔는가. 사용자의 연결이면 무엇으로 대신한 값인지도
export function latencySourceText(fromUser: boolean): string {
  const { measured, measuredFromUser } = tipWords()
  return fromUser ? measuredFromUser : measured
}
