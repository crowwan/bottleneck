import { useSyncExternalStore } from 'react'
import type { EventsStore } from '../events/eventsStore'
import type { EventSubject } from '../events/lines'
import type { EntryId } from '../learn/entries'
import { EventsGroup } from './EventsGroup'
import type { GroupFolds } from './useGroupFolds'

type LiveEventsGroupProps = {
  events: EventsStore
  region: string // 어느 리전(id)의 클러스터인가
  subject?: EventSubject // 카드의 Deployment · 노드. 없으면 클러스터의 모든 줄이다
  folds: GroupFolds
  onLearn(id: EntryId): void
}

// 쌓이는 Events 에 이은 묶음. 이 카드의 줄이 바뀐 걸음에만 다시 그린다: 그대로면 저장소가 같은 배열을 준다
export function LiveEventsGroup({ events, region, subject, folds, onLearn }: LiveEventsGroupProps) {
  const lines = useSyncExternalStore(events.subscribe, () => events.read(region, subject))
  return <EventsGroup lines={lines} folds={folds} onLearn={onLearn} />
}
