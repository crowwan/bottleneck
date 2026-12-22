// 트래픽 조작의 규칙 (SPEC-002 "아래 조작 줄"). React 를 모르는 순수 함수.
// 초당 양을 바꾸는 것은 고치는 명령 setSettings(발생원)다(src/edit, SPEC-003 — 되돌리기 기록에 쌓인다)
import type { Architecture, LoadShape } from '../sim/architecture'

export type TrafficSource = {
  readonly id: string
  readonly name: string
  readonly requestsPerSecond: number // 꼭대기
  readonly shape: LoadShape
}

// 슬라이더의 끝은 처음 값의 몇 배인가(스펙 열린 질문: v0.1 사용 후 다시 본다)
const SLIDER_RANGE = 4

export function sourcesOf(architecture: Architecture): TrafficSource[] {
  return architecture.elements.flatMap((element) =>
    element.kind === 'source' ? [{ id: element.id, name: element.name, ...element.settings }] : [],
  )
}

// 슬라이더의 화살표 키 한 번에 움직이는 양. 눈금(step)은 1 이라(숫자 칸의 1505 를 1510 자리에 그리지 않게) 화살표만 따로 10 씩
const ARROW_STEP = 10
const ARROW_DIRECTIONS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

// 슬라이더를 끌어 넣은 값의 단위(SPEC-003 AC-30). 눈금이 1 이라 끌면 1,487 같은 값이 나오므로 끈 값만 10 단위로 맞춘다.
// 화살표 키(arrowStep)와 숫자 칸의 값은 맞추지 않는다(1505 는 그대로)
const DRAG_STEP = 10

export function sliderMax(initial: number): number {
  return initial * SLIDER_RANGE
}

// 숫자 칸의 글자 → 초당 양. 0 이상의 정수만 받는다(음수·소수·쉼표·글자는 null)
export function parseTraffic(text: string): number | null {
  const trimmed = text.trim()
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null
}

// 슬라이더에서 누른 키 → 다음 값. 화살표만 10 씩(0 과 끝 사이) 움직이고, 나머지 키(Page Up/Down, Home/End)는 null 을 돌려
// 브라우저의 표준 동작에 맡긴다
export function arrowStep(key: string, value: number, max: number): number | null {
  const direction = ARROW_DIRECTIONS[key]
  if (direction === undefined) return null
  return Math.min(max, Math.max(0, value + direction * ARROW_STEP))
}

// 슬라이더를 끌어 넣은 값 → 10 단위. 끝이 10 의 배수가 아니면(숫자 칸으로 늘어난 끝) 끝을 넘지 않는다
export function draggedTraffic(value: number, max: number): number {
  return Math.min(max, Math.round(value / DRAG_STEP) * DRAG_STEP)
}
