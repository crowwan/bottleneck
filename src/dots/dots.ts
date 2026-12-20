// 흐르는 점의 규칙(SPEC-002 "흐르는 점"). React·브라우저를 모르는 순수 함수다.
// 계산 결과에는 점이 없고 연결마다 흐르는 양만 있다. 점은 화면이 여기서 만든다:
//   흐르는 양 → 점의 수, 방식·가는 요소의 상태 → 점의 모양, 넣어 준 시간 → 점의 자리
import type { ConnectionMode } from '../sim/architecture'
import type { Status } from '../sim/status'

// 연결 하나에 한꺼번에 있는 점의 끝. 이보다 많이 흘러도 점은 늘지 않는다.
// 요소 30개 아키텍처의 연결 29개가 모두 끝에 닿아도 348개라, 잰 319개(ADR 002)와 같은 크기다
export const MAX_DOTS_PER_CONNECTION = 12

// 흐르는 양의 제곱근에 곱하는 수. 초당 500 → 4개, 2,000 → 7개, 5,184 부터 상한 12개
const DOTS_PER_SQRT_FLOW = 1 / 6

// 연결 하나에 한꺼번에 있는 점의 수. 흐르는 양(초당)의 제곱근에 비례하고, 조금이라도 흐르면 하나는 있다
export function dotCount(flow: number): number {
  if (!(flow > 0)) return 0
  return Math.min(MAX_DOTS_PER_CONNECTION, Math.max(1, Math.round(Math.sqrt(flow) * DOTS_PER_SQRT_FLOW)))
}

// 호출은 채운 점, 넣기·꺼내기는 빈 고리
export type DotShape = 'fill' | 'ring'

// hot: 무너진 요소(원인이든 따라 무너짐이든)로 가는 점. 빨갛고 조금 크다
export type DotLook = { readonly shape: DotShape; readonly hot: boolean }

export function dotLook(mode: ConnectionMode, targetStatus: Status): DotLook {
  return { shape: mode === 'call' ? 'fill' : 'ring', hot: targetStatus === 'down' }
}

// 연결 하나 위의 점들. progress 는 점마다 연결을 지난 몫(0 이 시작, 1 에 닿으면 사라진다).
// carry 는 다음 점이 생기기까지 모인 몫(점 단위). 1 이 되면 시작에서 점 하나가 생긴다
export type DotTrack = { readonly carry: number; readonly progress: readonly number[] }

// 처음 흐르기 시작하면 바로 점 하나가 생기게 carry 를 1 로 둔다
export const EMPTY_TRACK: DotTrack = { carry: 1, progress: [] }

// fraction: 이번에 지난 시간 ÷ 점이 연결 하나를 지나는 시간(--dot-travel).
// 점은 모두 같은 빠르기로 나아가고, 점의 수가 count 이면 1/count 간격으로 생겨 연결 위에 count 개가 고르게 있다.
// 점의 수가 바뀌어도 있던 점은 그대로 끝까지 가고 새 점의 간격만 바뀐다(점이 한꺼번에 자리를 옮기지 않게)
export function advanceTrack(track: DotTrack, count: number, fraction: number): DotTrack {
  if (fraction <= 0) return track
  const progress = track.progress.map((p) => p + fraction).filter((p) => p < 1)
  if (count <= 0) return { carry: track.carry, progress }
  let carry = track.carry + count * fraction
  while (carry >= 1) {
    carry -= 1
    // 넘친 몫만큼 이미 나아간 자리에서 생긴다(프레임 간격이 달라도 간격이 고르게)
    const born = carry / count
    if (born < 1 && progress.length < MAX_DOTS_PER_CONNECTION) progress.push(born)
  }
  return { carry, progress }
}

// 점이 지나는 선(캔버스 좌표). 연결 선과 같은 시작·끝이다
export type DotSegment = { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }

// 몫 progress 인 점의 자리(캔버스 좌표). 점은 선의 끝에서 stop 만큼 앞(화살촉 앞)까지만 간다
export function dotPoint(segment: DotSegment, progress: number, stop: number): { x: number; y: number } {
  const dx = segment.x2 - segment.x1
  const dy = segment.y2 - segment.y1
  const length = Math.hypot(dx, dy)
  if (length <= stop) return { x: segment.x1, y: segment.y1 }
  const travelled = ((length - stop) / length) * progress
  return { x: segment.x1 + dx * travelled, y: segment.y1 + dy * travelled }
}

// 고리가 마지막으로 걸음을 알린 뒤 점이 더 움직이는 시간(ms). 1배·60프레임에서 고리는 50ms 마다,
// 30프레임에서 67ms 마다 알린다. 그보다 길게 알림이 없으면 멈춤이나 탭 가림으로 보고 점을 세운다
export const BEAT_HOLD_MS = 100

export type DotClockReading = {
  readonly previousFrame: number | null // 앞 프레임의 시각(ms). 첫 프레임이면 null
  readonly now: number // 이번 프레임의 시각(ms)
  readonly lastBeat: number | null // 고리가 마지막으로 걸음을 알린 시각(ms). 아직 없으면 null
}

// 이번 프레임에 점이 움직일 시간(ms). 점은 고리가 도는 동안만 움직인다(SPEC-002 AC-16 멈추면 점도 멈춤).
// 빠르기와는 상관없이 실제 시간으로 움직인다: 점이 연결 하나를 지나는 시간은 늘 같다
export function movingTime({ previousFrame, now, lastBeat }: DotClockReading): number {
  if (previousFrame === null || lastBeat === null) return 0
  if (now - lastBeat > BEAT_HOLD_MS) return 0
  return Math.min(Math.max(0, now - previousFrame), BEAT_HOLD_MS)
}
