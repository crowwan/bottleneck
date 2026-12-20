// 트래픽 조작의 규칙 (SPEC-002 "아래 조작 줄"). React 를 모르는 순수 함수
import type { Architecture, SimElement } from '../sim/architecture'

export type TrafficSource = {
  readonly id: string
  readonly name: string
  readonly requestsPerSecond: number
}

// 슬라이더의 끝은 처음 값의 몇 배인가(스펙 열린 질문: v0.1 사용 후 다시 본다)
const SLIDER_RANGE = 4

export function sourcesOf(architecture: Architecture): TrafficSource[] {
  return architecture.elements.flatMap((element) =>
    element.kind === 'source' ? [{ id: element.id, name: element.name, requestsPerSecond: element.settings.requestsPerSecond }] : [],
  )
}

// 발생원 하나의 초당 양만 바꾼 새 아키텍처. 다른 요소·연결은 같은 객체 그대로 둔다(상태는 id 로 이어진다, SPEC-001 AC-36)
export function withTraffic(architecture: Architecture, sourceId: string, requestsPerSecond: number): Architecture {
  return {
    ...architecture,
    elements: architecture.elements.map(
      (element): SimElement => (element.kind === 'source' && element.id === sourceId ? { ...element, settings: { requestsPerSecond } } : element),
    ),
  }
}

// 슬라이더의 화살표 키 한 번에 움직이는 양. 눈금(step)은 1 이라(숫자 칸의 1505 를 1510 자리에 그리지 않게) 화살표만 따로 10 씩
const ARROW_STEP = 10
const ARROW_DIRECTIONS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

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
