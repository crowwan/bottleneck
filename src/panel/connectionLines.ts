// 연결 하나 → 카드의 "설정" 줄 (SPEC-003 "설정 패널: 연결" 표, SPEC-014 "카드"의 늘 보이는 칸과 접는 묶음). React 를 모르는 순수 함수.
// 방식(호출·넣기·꺼내기)은 끝의 종류로 정해지고, 방식마다 보이는 줄이 다르다. 꺼내기는 고칠 것이 없다(어떻게 도는지는 알아보기가 말한다).
// 값을 바꾸면 명령 setConnectionValues 에 넘길 "연결 값 통째로"를 돌려준다(나머지 값은 그대로)
import type { ConnectionValues } from '../edit/commands'
import { connectionMode, type Architecture, type Connection, type SimElement } from '../sim/architecture'
import { modeLabel } from '../element/kinds'
import { panelWords } from '../language/words/panel'
import { outgoingRatios } from '../sim/rules'
import { numberLine, type GroupLine, type NumberLine } from './elementLines'
import { summaryNumber } from './units'

// 지금 몫: 로드 밸런서에서 나가는 호출 수와 그 가운데 이 연결의 몫(0~1)
export type ShareLine = { readonly type: 'share'; readonly count: number; readonly share: number }

export type ConnectionLine = NumberLine<ConnectionValues> | GroupLine<ConnectionValues> | ShareLine

// Route 53 에서 나가는 연결은 비율 · 타임아웃 · 재시도를 쓰지 않아 줄이 없다(SPEC-019. 정책에 딸린 값은 Route 53 의 카드에서 고친다)
// 연결의 앞·뒤가 아키텍처에 없으면 줄이 없다(부르는 쪽이 고른 것을 찾지 못한 것)
export function connectionLinesOf(architecture: Architecture, connection: Connection): ConnectionLine[] {
  const from = elementOf(architecture, connection.from)
  const to = elementOf(architecture, connection.to)
  if (!from || !to || from.kind === 'dns') return []
  const { share, timeout, retries } = connection
  const values = (change: Partial<ConnectionValues>): ConnectionValues => ({ share, timeout, retries, ...change })
  const words = panelWords()
  const shareLine = numberLine({ field: 'share', label: words.ratio, unit: '%', slider: 'percent', value: share, change: (value) => values({ share: value }) })

  switch (connectionMode(from.kind, to.kind)) {
    case 'dequeue':
      return []
    case 'enqueue':
      return [shareLine]
    case 'call':
      return [
        shareLine,
        ...shareNoteOf(architecture, from, connection),
        {
          type: 'group',
          key: 'call',
          title: modeLabel('call'),
          summary: words.callSummary(summaryNumber(timeout, '초'), summaryNumber(retries, null)),
          lines: [
            numberLine({ field: 'timeout', label: words.timeout, unit: '초', value: timeout, change: (value) => values({ timeout: value }) }),
            numberLine({ field: 'retries', label: words.retries, unit: '번', value: retries, change: (value) => values({ retries: value }) }),
          ],
        },
      ]
  }
}

// 로드 밸런서는 나가는 호출에 비율대로 나눠 준다(SPEC-001). 몫은 계산과 같은 규칙(rules.ts 의 outgoingRatios)에서 구한다.
// 로드 밸런서는 로드 밸런서·컴퓨트로만 이으므로 나가는 연결은 모두 호출이다
function shareNoteOf(architecture: Architecture, from: SimElement, connection: Connection): ShareLine[] {
  if (from.kind !== 'loadBalancer') return []
  const outgoing = architecture.connections.filter((candidate) => candidate.from === from.id)
  const mine = outgoingRatios(from, outgoing).find((ratio) => ratio.connection.id === connection.id)
  return mine ? [{ type: 'share', count: outgoing.length, share: mine.ratio }] : []
}

function elementOf(architecture: Architecture, id: string): SimElement | undefined {
  return architecture.elements.find((element) => element.id === id)
}
