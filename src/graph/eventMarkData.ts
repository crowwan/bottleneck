// 그래프 판의 시각 축에 서는 Events 의 표식(SPEC-023 "그래프의 표식"). 순수 함수: 리전마다의 줄 → 표식의 자리와 글자
import { formatElapsed } from '../display/format'
import type { EventLine, EventsStore } from '../events/eventsStore'
import { graphWords } from '../language/words/graph'
import { axisRatio } from './geometry'
import type { GraphAxis } from './graphData'

// 이 안에 드는 것은 표식 하나로 모은다(축의 비율). 폭을 재지 않으니 가장 좁은 그래프 판(화면 폭 760 의 626px)에서 4px 로 본다
const MERGE_W = 4 / 626
const MAX_REASONS = 4 // 한 줄에 적는 reason. 넘으면 뒤는 "외 3"

// 표식을 세울 클러스터의 리전. 이름은 리전이 둘 이상일 때만 있다
export type EventRegion = { readonly id: string; readonly name: string | null }

export type EventMark = {
  readonly key: string
  readonly region: EventRegion
  readonly row: number // 리전마다 한 줄. 받은 차례
  readonly at: number // 모은 것 가운데 처음 시각
  readonly room: number // 같은 줄의 이웃까지(축의 비율). 받는 폭이 이웃을 덮지 않게 한다
  readonly lines: readonly EventLine[] // 그때 남은 줄, 남은 차례
}

// 표식들, 시각 순서(같으면 리전의 차례). 리전이 다르면 모으지 않는다: 누르면 고를 클러스터가 하나여야 한다. linesOf 의 순서는 regions 와 같다
export function eventMarksOf(regions: readonly EventRegion[], linesOf: ReadonlyArray<readonly EventLine[]>, axis: GraphAxis): EventMark[] {
  return regions.flatMap((region, row) => regionMarksOf(region, row, linesOf[row], axis)).sort((a, b) => a.at - b.at || a.row - b.row)
}

function regionMarksOf(region: EventRegion, row: number, lines: readonly EventLine[], axis: GraphAxis): EventMark[] {
  const width = (axis.end - axis.start) * MERGE_W
  // 되풀이한 줄은 목록의 끝으로 옮겨 가므로 같은 시각의 차례는 처음 남은 차례(id)로 본다
  const moments = lines.flatMap((line) => line.times.map((at) => ({ at, line }))).sort((a, b) => a.at - b.at || a.line.id - b.line.id)
  // 축 밖의 것도 모은 뒤에 거른다: 먼저 거르면 축이 밀릴 때마다 모으는 자리가 바뀌어 표식들이 흔들린다
  const groups: { readonly at: number; readonly lines: Set<EventLine> }[] = []
  for (const { at, line } of moments) {
    const last = groups.at(-1)
    if (last !== undefined && at - last.at <= width) last.lines.add(line)
    else groups.push({ at, lines: new Set([line]) })
  }
  const ratios = groups.map(({ at }) => axisRatio(axis, at))
  return groups.flatMap(({ at, lines: grouped }, index) => {
    if (ratios[index] < 0 || ratios[index] > 1) return []
    const room = Math.min(1, ...[index - 1, index + 1].filter((other) => other in ratios).map((other) => Math.abs(ratios[other] - ratios[index])))
    return [{ key: `${region.id}/${at}`, region, row, at, room, lines: [...grouped] }]
  })
}

export function hasWarning({ lines }: EventMark): boolean {
  return lines.some(({ type }) => type === 'Warning')
}

// 표식에 뜨는 한 줄: "1:15 — SuccessfulRescale · ScalingReplicaSet · Scheduled ×2 · FailedScheduling ×2". 수는 카드의 줄처럼 묶인 파드까지 센 것이다
export function eventMarkText({ region, at, lines }: EventMark): string {
  const counts = new Map<string, number>()
  for (const { reason, pods } of lines) counts.set(reason, (counts.get(reason) ?? 0) + (pods?.count ?? 1))
  // 넷을 넘으면 Warning 부터 자리를 준다. 표식의 색이 다른 까닭이 "외 3"에 숨지 않게
  const warnings = new Set<string>(lines.filter(({ type }) => type === 'Warning').map(({ reason }) => reason))
  const reasons = [...counts.keys()]
  const shown = new Set([...reasons.filter((reason) => warnings.has(reason)), ...reasons.filter((reason) => !warnings.has(reason))].slice(0, MAX_REASONS))
  const words = [...counts].filter(([reason]) => shown.has(reason)).map(([reason, count]) => (count === 1 ? reason : `${reason} ×${count}`))
  if (reasons.length > shown.size) words.push(graphWords().moreReasons(reasons.length - shown.size))
  const time = formatElapsed(at)
  return `${region.name === null ? time : `${region.name} ${time}`} — ${words.join(' · ')}`
}

// 리전마다의 줄을 한 번에 읽는다. 어느 것도 바뀌지 않았으면 앞에 준 배열 그대로다
export function createEventLinesReader(events: EventsStore): (regions: readonly EventRegion[]) => ReadonlyArray<readonly EventLine[]> {
  let last: ReadonlyArray<readonly EventLine[]> = []
  return (regions) => {
    const lines = regions.map(({ id }) => events.read(id))
    if (lines.length !== last.length || lines.some((read, index) => read !== last[index])) last = lines
    return last
  }
}
