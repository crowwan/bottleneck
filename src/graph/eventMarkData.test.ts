// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createEventsStore, type EventLine } from '../events/eventsStore'
import type { EventReason } from '../events/lines'
import { setLanguage } from '../language/language'
import { createSimLoop } from '../loop/simLoop'
import { FIRST_REGION_ID } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { manualFrames, manualVisibility } from '../test/frames'
import { createEventLinesReader, eventMarksOf, eventMarkText, hasWarning, type EventRegion } from './eventMarkData'
import type { GraphAxis } from './graphData'

const AXIS: GraphAxis = { start: 0, end: 300, ticks: [] }
const SEOUL: EventRegion = { id: 'seoul', name: '서울' }
const VIRGINIA: EventRegion = { id: 'virginia', name: '버지니아' }
const ALONE: EventRegion = { id: 'seoul', name: null }

function line(id: number, times: readonly number[], reason: EventReason = 'Started', podCount = 1): EventLine {
  return {
    id, first: times[0], last: times[times.length - 1], count: times.length, times, reason,
    type: reason === 'FailedScheduling' ? 'Warning' : 'Normal',
    subject: { type: 'deployment', id: 'api' }, object: 'pod/a', message: `${id}`,
    pods: { count: podCount, runs: [{ first: 1, count: podCount }], replicaSet: 'a', deployment: 'api' },
    happening: { type: 'nodeReady', node: 1 },
  }
}
const marksOf = (lines: readonly EventLine[], axis = AXIS) => eventMarksOf([ALONE], [lines], axis)
const textOf = (...lines: readonly EventLine[]) => eventMarkText(marksOf(lines)[0])

describe('SPEC-023 그래프의 표식 — 서는 자리', () => {
  it('AC-18 줄이 남은 시각마다 하나이고, 되풀이한 줄은 남은 시각마다 선다. Warning 이 든 것을 안다', () => {
    const marks = marksOf([line(1, [75]), line(3, [75], 'FailedScheduling'), line(2, [90, 100, 110], 'NotTriggerScaleUp')])
    expect(marks.map(({ at }) => at)).toEqual([75, 90, 100, 110])
    expect(marks.map(hasWarning)).toEqual([true, false, false, false])
    expect(marks[0].lines).toHaveLength(2)
  })

  it('AC-18 화면에서 4px 안에 드는 것은 처음 것에 모은다. 잇달아 있어도 끝없이 이어 붙지 않는다', () => {
    // 5분의 그래프에서 4px 은 2초가 조금 안 된다
    const marks = marksOf([line(1, [10, 11, 12, 13, 14])])
    expect(marks.map(({ at }) => at)).toEqual([10, 12, 14])
    expect(marks[0].lines).toHaveLength(1) // 같은 줄이 두 번 남아도 하나다
    expect(marksOf([line(1, [10, 14])], { ...AXIS, end: 1800 })).toHaveLength(1)
  })

  it('AC-18 축이 밀리면 축 밖의 것은 없고, 남은 것이 모이는 자리는 그대로다', () => {
    const lines = [line(1, [10, 11, 12, 13, 14, 15, 16])]
    const shifted = marksOf(lines, { start: 11, end: 311, ticks: [] })
    expect(shifted.map(({ at }) => at)).toEqual([12, 14, 16])
    expect(marksOf([line(1, [301])])).toEqual([])
  })

  it('AC-18 이웃까지의 틈을 안다. 혼자면 1 이다', () => {
    expect(marksOf([line(1, [30, 60, 150])]).map(({ room }) => Math.round(room * 100))).toEqual([10, 10, 30])
    expect(marksOf([line(1, [30])])[0].room).toBe(1)
  })

  it('AC-19 리전이 다르면 같은 시각이어도 모으지 않고 줄이 갈린다. 차례는 시각, 같으면 리전의 차례다', () => {
    const marks = eventMarksOf([SEOUL, VIRGINIA], [[line(1, [30, 60])], [line(2, [20, 30])]], AXIS)
    expect(marks.map(({ region, row, at }) => [region.id, row, at])).toEqual([['virginia', 1, 20], ['seoul', 0, 30], ['virginia', 1, 30], ['seoul', 0, 60]])
    expect(eventMarkText(marks[1])).toBe('서울 0:30 — Started')
  })
})

describe('SPEC-023 그래프의 표식 — 뜨는 한 줄', () => {
  it('AC-19 시각과 reason 들이 남은 차례로 있고, 같은 reason 은 묶인 파드까지 세어 ×N 이다', () => {
    expect(textOf(line(4, [75], 'FailedScheduling', 2), line(1, [75], 'SuccessfulRescale'), line(2, [75], 'Scheduled'), line(3, [75], 'Scheduled', 3))).toBe('1:15 — SuccessfulRescale · Scheduled ×4 · FailedScheduling ×2')
  })

  it('AC-19 넷을 넘으면 뒤는 "외 N"이고, Warning 은 거기 숨지 않는다. 영어도 같다', () => {
    const five = [line(1, [75], 'NodeReady'), line(2, [75], 'SuccessfulRescale'), line(3, [75], 'ScalingReplicaSet'), line(4, [75], 'Scheduled'), line(5, [75], 'Started')]
    expect(textOf(...five)).toBe('1:15 — NodeReady · SuccessfulRescale · ScalingReplicaSet · Scheduled · 외 1')
    const six = [...five, line(6, [75], 'FailedScheduling')]
    expect(textOf(...six)).toBe('1:15 — NodeReady · SuccessfulRescale · ScalingReplicaSet · FailedScheduling · 외 2')
    setLanguage('en')
    expect(textOf(...six)).toBe('1:15 — NodeReady · SuccessfulRescale · ScalingReplicaSet · FailedScheduling · +2 more')
  })
})

describe('SPEC-023 그래프의 표식 — 읽기', () => {
  it('줄이 그대로면 앞에 준 배열 그대로이고, 줄이 늘면 새것이다', () => {
    const frames = manualFrames()
    const loop = createSimLoop(exampleById('autoscaleApi').architecture, { frames, visibility: manualVisibility(), speed: 16 })
    const read = createEventLinesReader(createEventsStore(loop))
    const regions = [{ id: FIRST_REGION_ID, name: null }]
    loop.start()
    frames.advance(0)
    const empty = read(regions)
    frames.advance(37.5)
    expect(read([...regions])).toBe(empty)
    while (loop.getResult().time < 80) frames.advance(37.5)
    const filled = read(regions)
    expect(filled).not.toBe(empty)
    expect(filled[0].length).toBeGreaterThan(0)
    expect(read(regions)).toBe(filled)
  })
})
