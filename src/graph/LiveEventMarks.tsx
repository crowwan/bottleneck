import { useState, useSyncExternalStore } from 'react'
import type { EventsStore } from '../events/eventsStore'
import { createEventLinesReader, type EventRegion } from './eventMarkData'
import { EventMarks } from './EventMarks'
import type { GraphAxis } from './graphData'
import type { OnPointer } from './pointer'

export type EventMarksSource = {
  events: EventsStore
  regions: readonly EventRegion[] // 표식을 세울 클러스터의 리전들. 하나 이상
  onPick(region: string): void
}

// 쌓이는 Events 에 이은 표식. 줄이나 축이 바뀔 때만 다시 그린다
export function LiveEventMarks({ events, regions, ...marks }: EventMarksSource & { axis: GraphAxis; onPointer: OnPointer }) {
  const [readLines] = useState(() => createEventLinesReader(events))
  const lines = useSyncExternalStore(events.subscribe, () => readLines(regions))
  return <EventMarks regions={regions} lines={lines} {...marks} />
}
