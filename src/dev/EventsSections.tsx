import type { ReactNode } from 'react'
import type { EventLine } from '../events/eventsStore'
import { linesOf } from '../events/lines'
import { EventMarks } from '../graph/EventMarks'
import { OverviewGraph } from '../graph/OverviewGraph'
import { EventsGroup } from '../panel/EventsGroup'
import { SettingsPanel } from '../panel/SettingsPanel'
import type { GroupFolds } from '../panel/useGroupFolds'
import { FIRST_REGION_ID } from '../sim/architecture'
import { FIRST_VERSION } from '../sim/cluster'
import { exampleById } from '../sim/examples'
import type { Happening } from '../sim/happenings'
import { CardFrame } from './CardSections'
import { AXIS, BROKEN, BROKEN_NOW, OVERVIEW_LABEL } from './graphSamples'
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

const noop = () => undefined
const OPEN: GroupFolds = { isOpen: (key) => key === 'events', toggle: () => undefined }
const FOLDED: GroupFolds = { ...OPEN, isOpen: () => false }

// 그래프의 표식(SPEC-023): 1:15 은 Warning 이 든 것, 1:16 은 거기 모이고, 1:20 과 1:30 은 Normal, 2:00 은 넷을 넘는 것
const MARKED = [...NORMAL, ...WARNING, ...linesAt(76, [{ type: 'started', ...pods(5, 1) }]), ...linesAt(80, [{ type: 'started', ...pods(6, 1) }]), ...linesAt(90, [{ type: 'nodeReady', node: 2 }])]
const CROWDED = linesAt(120, [
  { type: 'nodeReady', node: 3 },
  { type: 'rescaled', deployment: 'api', method: 'utilization', from: 8, to: 9 },
  { type: 'replicasChanged', deployment: 'api', version: FIRST_VERSION, from: 8, to: 9 },
  { type: 'placed', ...pods(9, 1), node: 3 },
  { type: 'notPlaced', ...pods(10, 1), upNodes: 3, shortage: { cpu: 3, memory: 0, pods: 0 }, tooLarge: false },
])

export function EventMarksSection() {
  return (
    <Section title="그래프의 표식">
      <p className="catalog-caption">
        Events 가 남은 시각의 세모(그래프 판에만). 빨강은 Warning 이 든 것. 올리거나 Tab 으로 들어가 ← → 로 옮기면 시각과 reason 들이 한 줄로 뜬다. 클러스터가 하나인 것, 리전이 둘이라 두 줄인 것
      </p>
      <div className="catalog-graph-sheet">
        <OverviewGraph label={OVERVIEW_LABEL} data={BROKEN} now={BROKEN_NOW} eventRows={1} eventMarks={<EventMarks axis={AXIS} regions={[{ id: 'seoul', name: null }]} lines={[[...MARKED, ...CROWDED]]} onPick={noop} />} />
      </div>
      <div className="catalog-graph-sheet">
        <OverviewGraph
          label={OVERVIEW_LABEL}
          data={BROKEN}
          now={BROKEN_NOW}
          eventRows={2}
          eventMarks={<EventMarks axis={AXIS} regions={[{ id: 'seoul', name: '서울' }, { id: 'virginia', name: '버지니아' }]} lines={[MARKED, [...NORMAL, ...CROWDED]]} onPick={noop} />}
        />
      </div>
    </Section>
  )
}

export function EventsSections() {
  return (
    <Section title="Events">
      <p className="catalog-caption">
        카드의 묶음 "Events". 줄은 두 층이고 새것이 위다. 올리거나 Tab 으로 들어가 ↑ ↓ 로 옮기면 메시지 전체와 풀이가 뜬다. 접힌 한 줄(Warning 이 있는 것 · 없는 것 · 줄이 없는 것), Normal, 묶인 줄(×N), Warning, 되풀이한 줄, 서른을 넘는 목록, 줄이 없는 것
      </p>
      <div className="catalog-floor catalog-edit">
        <Sample title="접힌 한 줄">
          <EventsGroup lines={[...NORMAL, ...WARNING]} folds={FOLDED} onLearn={noop} />
          <EventsGroup lines={NORMAL} folds={FOLDED} onLearn={noop} />
          <EventsGroup lines={[]} folds={FOLDED} onLearn={noop} />
        </Sample>
        <Sample title="Normal">
          <EventsGroup lines={NORMAL} folds={OPEN} onLearn={noop} />
        </Sample>
        <Sample title="묶인 줄">
          <EventsGroup lines={GROUPED} folds={OPEN} onLearn={noop} />
        </Sample>
        <Sample title="Warning">
          <EventsGroup lines={WARNING} folds={OPEN} onLearn={noop} />
        </Sample>
        <Sample title="되풀이한 줄">
          <EventsGroup lines={REPEATED} folds={OPEN} onLearn={noop} />
        </Sample>
        <Sample title="서른을 넘는 목록">
          <EventsGroup lines={MANY} folds={OPEN} onLearn={noop} />
        </Sample>
        <Sample title="없음">
          <EventsGroup lines={[]} folds={OPEN} onLearn={noop} />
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
