// 클러스터(리전)마다 쌓인 Events (SPEC-023 "묶기"). 고리의 걸음을 하나씩 받아 줄로 바꿔 쌓는 작은 저장소. React 를 모른다
// 저장하지 않는다: 고리와 함께 만들고 함께 버리며(구독을 풀지 않는다), 처음부터 다시 돌면 비운다
import type { SimLoop } from '../loop/simLoop'
import { linesOf, type EventSubject, type StepLine } from './lines'

export const MAX_LINES = 200 // 클러스터마다 남는 줄. 넘으면 오래된 것부터 버린다

export type EventLine = StepLine & {
  readonly id: number // 줄마다 다르고, 되풀이해도 그대로다
  // 시각은 화면의 지난 시간(초)이다
  readonly first: number // 처음 남은 시각
  readonly last: number // 마지막으로 남은 시각
  readonly count: number // 남은 횟수. 2 부터 "(x2 over …)"
  readonly times: readonly number[] // 남은 시각들(같은 초의 것은 하나, 시험 길이보다 오래된 것은 뺀다). 그래프의 표식이 선다
}

export type EventsStore = {
  // 줄이 바뀐 프레임에만 알린다
  subscribe(listener: () => void): () => void
  // 그 리전의 클러스터의 줄. 마지막으로 남은 차례(오래된 것부터). subject 를 주면 그 Deployment · 노드의 것만이다
  // 고른 줄이 그대로면 앞에 준 객체 그대로다
  read(regionId: string, subject?: EventSubject): readonly EventLine[]
}

// 읽은 것을 기억하는 수. 고르는 것마다(노드는 번호가 늘 새것이다) 남기면 오래 켜 둔 동안 앞의 줄들을 붙들고 는다. 오래 읽지 않은 것부터 잊는다
// 한꺼번에 읽는 곳(지금은 카드 하나)보다 넉넉해야 한다: 읽는 중인 것을 잊으면 줄이 그대로여도 새 배열이 된다
const MAX_PICKS = 16

const NO_LINES: readonly EventLine[] = []

export function createEventsStore(loop: SimLoop): EventsStore {
  let lines = new Map<string, readonly EventLine[]>() // 리전마다
  const picks = new Map<string, Pick>() // 리전과 고른 것마다 마지막으로 읽은 것. 오래전에 구한 것부터
  let nextId = 1
  let changed = false
  let last = loop.getResult().time // 앞 알림의 시각
  const listeners = new Set<() => void>()

  loop.subscribeSteps(({ time, architecture, happenings }) => {
    for (const [region, happened] of happenings) {
      for (const line of linesOf(architecture, region, happened)) {
        const id = nextId
        nextId += 1
        lines.set(region, withLine(lines.get(region) ?? NO_LINES, line, id, time, architecture.duration))
        changed = true
      }
    }
  })

  loop.subscribe(() => {
    const { time } = loop.getResult()
    if (time < last && lines.size > 0) {
      lines = new Map()
      picks.clear()
      changed = true
    }
    last = time
    if (!changed) return
    changed = false
    for (const listener of listeners) listener()
  })

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    read(regionId, subject) {
      const all = lines.get(regionId) ?? NO_LINES
      if (subject === undefined || all.length === 0) return all
      const key = `${regionId}/${keyOf(subject)}`
      const before = picks.get(key)
      if (before?.from === all) return before.picked
      const wanted = keyOf(subject)
      const found = all.filter((line) => keyOf(line.subject) === wanted)
      const picked = before !== undefined && sameLines(before.picked, found) ? before.picked : found
      picks.delete(key)
      picks.set(key, { from: all, picked })
      for (const oldest of [...picks.keys()].slice(0, -MAX_PICKS)) picks.delete(oldest)
      return picked
    },
  }
}

type Pick = { readonly from: readonly EventLine[]; readonly picked: readonly EventLine[] }

function keyOf(subject: EventSubject): string {
  return subject.type === 'node' ? `node/${subject.number}` : `deployment/${subject.id}`
}

function sameLines(a: readonly EventLine[], b: readonly EventLine[]): boolean {
  return a.length === b.length && a.every((line, index) => line === b[index])
}

// 줄 하나를 끝에 더한다. 같은 오브젝트에 같은 메시지가 이미 있으면 새로 쌓지 않고 그 줄을 끝으로 옮기며 횟수를 센다
function withLine(lines: readonly EventLine[], line: StepLine, id: number, time: number, duration: number): readonly EventLine[] {
  const before = lines.find((other) => isRepeat(other, line))
  if (before === undefined) return [...lines, { ...line, id, first: time, last: time, count: 1, times: [time] }].slice(-MAX_LINES)
  const isSameSecond = Math.floor(before.last) === Math.floor(time)
  const times = isSameSecond ? before.times : [...before.times.filter((at) => at > time - duration), time]
  return [...lines.filter((other) => other !== before), { ...before, last: time, count: before.count + 1, times }]
}

function isRepeat(a: StepLine, b: StepLine): boolean {
  return a.reason === b.reason && a.object === b.object && a.message === b.message && sameRuns(a.pods?.runs ?? [], b.pods?.runs ?? [])
}

function sameRuns(a: NonNullable<StepLine['pods']>['runs'], b: NonNullable<StepLine['pods']>['runs']): boolean {
  return a.length === b.length && a.every(({ first, count }, index) => first === b[index].first && count === b[index].count)
}
