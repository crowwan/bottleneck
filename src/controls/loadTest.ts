// 부하 테스트를 조작 줄에서 고르는 값과 글자 (SPEC-005 "조작 줄에서 고르기"). React 를 모르는 순수 함수와 목록.
// 고를 수 있는 값은 src/sim 의 목록(SHAPES·DURATIONS), 모양의 그림은 계산이 쓰는 식(shapeRatioAt)에서 나온다
import { formatLength } from '../display/format'
import type { GraphPoint } from '../graph/graphData'
import { controlsWords } from '../language/words/controls'
import { DURATIONS, SHAPES, type LoadShape } from '../sim/architecture'
import { shapeRatioAt } from '../sim/shape'

type Option<Value extends string> = { readonly value: Value; readonly label: string }

export function shapeOptions(): Option<LoadShape>[] {
  const { shapes } = controlsWords()
  return SHAPES.map((shape) => ({ value: shape, label: shapes[shape] }))
}

export function durationOptions(): Option<string>[] {
  return DURATIONS.map((duration) => ({ value: String(duration), label: formatLength(duration) }))
}

// 작은 그림에 찍는 점의 간격(시험 길이의 1%). 표의 경계(10·20·60·95% …)가 모두 이 위에 있다
const GLYPH_STEPS = 100

const SHAPE_POINTS: Readonly<Record<LoadShape, readonly GraphPoint[]>> = {
  flat: sampled('flat'),
  ramp: sampled('ramp'),
  spike: sampled('spike'),
  step: sampled('step'),
  burst: sampled('burst'),
}

// 모양 → 작은 그림의 점들: (시험 길이에 대한 시각 비율, 꼭대기에 대한 값 비율)
export function shapePoints(shape: LoadShape): readonly GraphPoint[] {
  return SHAPE_POINTS[shape]
}

// 시험이 끝난 순간의 알림 한 줄
export function finishedNotice(duration: number): string {
  return controlsWords().finished(formatLength(duration))
}

function sampled(shape: LoadShape): GraphPoint[] {
  return Array.from({ length: GLYPH_STEPS + 1 }, (_, index): GraphPoint => {
    const progress = index / GLYPH_STEPS
    return [progress, shapeRatioAt(shape, progress)]
  })
}
