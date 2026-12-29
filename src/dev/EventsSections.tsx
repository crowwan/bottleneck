import type { ReactNode } from 'react'
import type { EventLine } from '../events/eventsStore'
import { linesOf } from '../events/lines'
import { EventsGroup } from '../panel/EventsGroup'
import { SettingsPanel } from '../panel/SettingsPanel'
import type { GroupFolds } from '../panel/useGroupFolds'
import { FIRST_REGION_ID } from '../sim/architecture'
import { FIRST_VERSION } from '../sim/cluster'
import { exampleById } from '../sim/examples'
import type { Happening } from '../sim/happenings'
import { CardFrame } from './CardSections'
import { Section } from './Section'

// 카드의 묶음 "Events"(SPEC-023)의 줄 견본. 일은 여기서 적은 것이고 글자는 앱과 같은 길로 만든다
const API = exampleById('autoscaleApi').architecture
const pods = (first: number, count: number) => ({ deployment: 'api', version: FIRST_VERSION, pods: [{ first, count }] })

let nextId = 1
function linesAt(time: number, happenings: readonly Happening[], repeat: Partial<EventLine> = {}): EventLine[] {
  return linesOf(API, FIRST_REGION_ID, happenings).map((line) => ({ ...line, id: nextId++, first: time, last: time, count: 1, times: [time], ...repeat }))
}

const NORMAL = linesAt(75, [
  { type: 'rescaled', deployment: 'api', method: 'utilization', from: 4, to: 8 },
  { type: 'replicasChanged', deployment: 'api', version: FIRST_VERSION, from: 4, to: 8 },
  { type: 'placed', ...pods(5, 1), node: 1 },
])
const GROUPED = linesAt(75, [{ type: 'placed', ...pods(5, 2), node: 1 }, { type: 'started', ...pods(1, 4) }])
const WARNING = linesAt(75, [
  { type: 'notPlaced', ...pods(7, 2), upNodes: 1, shortage: { cpu: 1, memory: 0, pods: 0 }, tooLarge: false },
  { type: 'notPlaced', ...pods(9, 1), upNodes: 3, shortage: { cpu: 3, memory: 2, pods: 0 }, tooLarge: true },
])
const REPEATED = linesAt(90, [{ type: 'nodeCapped', ...pods(7, 1), method: 'clusterAutoscaler' }], { last: 215, count: 13 })
const MANY = Array.from({ length: 40 }, (_, index) => linesAt(80 + index, [{ type: 'nodeReady', node: index + 1 }])).flat()

const OPEN: GroupFolds = { isOpen: (key) => key === 'events', toggle: () => undefined }
const FOLDED: GroupFolds = { ...OPEN, isOpen: () => false }

export function EventsSections() {
  return (
    <Section title="Events">
      <p className="catalog-caption">
        카드의 묶음 "Events". 줄은 두 층이고 새것이 위다. 올리거나 Tab 으로 들어가 ↑ ↓ 로 옮기면 메시지 전체와 풀이가 뜬다. 접힌 한 줄(Warning 이 있는 것 · 없는 것 · 줄이 없는 것), Normal, 묶인 줄(×N), Warning, 되풀이한 줄, 서른을 넘는 목록, 줄이 없는 것
      </p>
      <div className="catalog-floor catalog-edit">
        <Sample title="접힌 한 줄">
          <EventsGroup lines={[...NORMAL, ...WARNING]} folds={FOLDED} />
          <EventsGroup lines={NORMAL} folds={FOLDED} />
          <EventsGroup lines={[]} folds={FOLDED} />
        </Sample>
        <Sample title="Normal">
          <EventsGroup lines={NORMAL} folds={OPEN} />
        </Sample>
        <Sample title="묶인 줄">
          <EventsGroup lines={GROUPED} folds={OPEN} />
        </Sample>
        <Sample title="Warning">
          <EventsGroup lines={WARNING} folds={OPEN} />
        </Sample>
        <Sample title="되풀이한 줄">
          <EventsGroup lines={REPEATED} folds={OPEN} />
        </Sample>
        <Sample title="서른을 넘는 목록">
          <EventsGroup lines={MANY} folds={OPEN} />
        </Sample>
        <Sample title="없음">
          <EventsGroup lines={[]} folds={OPEN} />
        </Sample>
      </div>
    </Section>
  )
}

function Sample({ title, children }: { title: string; children: ReactNode }) {
  return (
    <CardFrame>
      <SettingsPanel head={<h3 className="panel-title">{title}</h3>} events={children} />
    </CardFrame>
  )
}
