// 장애의 구간 · 글자 · 세로선이 놓이는 곳(SPEC-020 "보기"의 그래프 띠). 순수 함수
import { axisRatio, sectionOf } from './geometry'
import type { GraphAxis, GraphPoint, GraphSpan, OutageMark } from './graphData'

// "장애"가 걸치는 폭(축의 비율). 폭을 재지 않으니 가장 좁은 그래프(폭 390 의 띠)에서 글자 36px 이 차지하는 만큼으로 본다
const WORD_W = 0.1
// 트래픽이 눈금의 이만큼 위에 있으면 글자(17.5px)가 위 칸(61px)의 바닥에서 선에 닿지 않는다
const CLEAR_OF_WORD = 0.35

// 축에 드는 구간들, 시각 순서. 겹치거나 이어지는 것(두 리전의 장애)은 하나로 합쳐 글자가 겹치지 않는다
export function outageBands(spans: readonly GraphSpan[], { start, end }: GraphAxis): GraphSpan[] {
  const bands: GraphSpan[] = []
  for (const { from, to } of [...spans].sort((a, b) => a.from - b.from)) {
    const band = { from: Math.max(from, start), to: Math.min(to, end) }
    if (band.from >= band.to) continue
    const last = bands.at(-1)
    if (last !== undefined && band.from <= last.to) bands[bands.length - 1] = { from: last.from, to: Math.max(last.to, band.to) }
    else bands.push(band)
  }
  return bands
}

// 구간의 글자가 놓이는 줄: 위 칸의 바닥. 글자가 걸치는 동안 트래픽의 선(지난 것 · 올 모양)이 바닥 가까이를 지나면 칸의 위
export function outageWordRow(lines: ReadonlyArray<readonly GraphPoint[]>, from: number, axis: GraphAxis, max: number, wordWidth = WORD_W): 'top' | 'bottom' {
  const width = (axis.end - axis.start) * wordWidth
  const start = Math.min(from, axis.end - width)
  const values = lines.flatMap((line) => sectionOf(line, { from: start, to: start + width })).map(([, value]) => value)
  if (values.length === 0) return 'bottom'
  return max > 0 && Math.min(...values) / max > CLEAR_OF_WORD ? 'bottom' : 'top'
}

// 세로선들: 축에 드는 것만 시각 순서로. 같은 시각의 것은 선 하나다(60초 장애면 "다 넘어감"과 "다시 건강함"이 겹친다)
export type OutageMarkGroup = { readonly at: number; readonly marks: readonly OutageMark[] }
export function outageMarkGroups(marks: readonly OutageMark[], axis: GraphAxis): OutageMarkGroup[] {
  const shown = marks.filter(({ at }) => axisRatio(axis, at) >= 0 && axisRatio(axis, at) <= 1)
  const times = [...new Set(shown.map(({ at }) => at))].sort((a, b) => a - b)
  return times.map((at) => ({ at, marks: shown.filter((mark) => mark.at === at) }))
}
