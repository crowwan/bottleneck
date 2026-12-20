// 흐르는 점을 그리는 쪽. React 를 모르는 작은 고리다(그리는 방법은 ADR 002: SVG 원을 직접 고친다).
// 연결 선마다 SVG 무리(<g>) 하나를 붙여 두면(attach), 프레임마다 계산 고리의 지금 결과를 읽어
// 연결마다 점의 수·모양을 정하고(dots.ts) 원의 자리(cx, cy)를 고친다. React 는 프레임마다 다시 그리지 않는다.
// 무리는 연결 선 안(React Flow 의 viewport 안)에 있어 점의 자리는 캔버스 좌표이고 확대·밀기와 같이 움직인다
import type { Architecture } from '../sim/architecture'
import type { FrameSource, SimLoop } from '../loop/simLoop'
import {
  advanceTrack,
  dotCount,
  dotLook,
  dotPoint,
  EMPTY_TRACK,
  movingTime,
  type DotLook,
  type DotSegment,
  type DotTrack,
} from './dots'

const SVG_NS = 'http://www.w3.org/2000/svg'

// 동작 줄이기(prefers-reduced-motion). 브라우저에서는 matchMedia
export type MotionPreference = {
  reduced(): boolean
  subscribe(listener: () => void): () => void
}

export type DotDriverOptions = {
  loop: SimLoop
  frames: FrameSource
  motion: MotionPreference
  travelMs: number // 점이 연결 하나를 지나는 시간(--dot-travel)
  stop: number // 점이 선의 끝에서 멈추는 거리(--dot-stop, 화살촉 앞)
}

export type DotDriver = {
  // 연결 id 의 점을 group 에 그린다. 점은 segment 위를 지난다. 돌려받은 함수로 뗀다
  attach(connectionId: string, group: SVGGElement, segment: DotSegment): () => void
  start(): void
  stop(): void
}

type Attachment = {
  readonly group: SVGGElement
  readonly segment: DotSegment
  track: DotTrack
  look: DotLook | null // 무리에 마지막으로 적은 모양. 바뀔 때만 다시 적는다
}

export function createDotDriver({ loop, frames, motion, travelMs, stop }: DotDriverOptions): DotDriver {
  const attachments = new Map<string, Attachment>()
  let targets: { readonly architecture: Architecture; readonly to: ReadonlyMap<string, string> } | null = null
  let started = false
  let handle: number | null = null
  let previousFrame: number | null = null
  let lastBeat: number | null = null
  let beat = false // 고리가 걸음을 알렸고 아직 프레임이 그 시각을 잡지 않았다
  let unsubscribe: Array<() => void> = []

  // 연결 id → 가는 요소 id. 아키텍처가 바뀔 때만 다시 만든다
  function targetOf(connectionId: string): string | undefined {
    const architecture = loop.getArchitecture()
    if (targets?.architecture !== architecture) {
      targets = {
        architecture,
        to: new Map(architecture.connections.map((connection) => [connection.id, connection.to])),
      }
    }
    return targets.to.get(connectionId)
  }

  function onFrame(now: number): void {
    handle = null
    if (beat) {
      lastBeat = now
      beat = false
    }
    const moved = movingTime({ previousFrame, now, lastBeat })
    if (moved > 0) {
      previousFrame = now
      advanceAll(moved / travelMs)
      schedule()
    } else if (previousFrame === null) {
      // 첫 프레임(또는 이어 가기의 첫 프레임)은 시각만 잡는다
      previousFrame = now
      schedule()
    } else {
      // 고리가 멈췄다(멈춤·탭 가림). 다음 걸음 알림까지 프레임을 요청하지 않는다
      previousFrame = null
    }
  }

  function advanceAll(fraction: number): void {
    const result = loop.getResult()
    for (const [id, attachment] of attachments) {
      const connection = result.connections.get(id)
      const to = targetOf(id)
      const status = (to === undefined ? undefined : result.elements.get(to)?.status) ?? 'ok'
      const look = dotLook(connection?.mode ?? 'call', status)
      attachment.track = advanceTrack(attachment.track, dotCount(connection?.flow ?? 0), fraction)
      paint(attachment, look)
    }
  }

  function paint(attachment: Attachment, look: DotLook): void {
    const { group, segment, track } = attachment
    if (attachment.look?.shape !== look.shape || attachment.look.hot !== look.hot) {
      group.setAttribute('data-shape', look.shape)
      group.setAttribute('data-hot', String(look.hot))
      attachment.look = look
    }
    const circles = group.children
    while (circles.length > track.progress.length) circles[circles.length - 1].remove()
    while (circles.length < track.progress.length) group.append(group.ownerDocument.createElementNS(SVG_NS, 'circle'))
    track.progress.forEach((progress, index) => {
      const point = dotPoint(segment, progress, stop)
      circles[index].setAttribute('cx', point.x.toFixed(1))
      circles[index].setAttribute('cy', point.y.toFixed(1))
    })
  }

  function clear(attachment: Attachment): void {
    attachment.track = EMPTY_TRACK
    attachment.group.replaceChildren()
  }

  // 돌고 있고 동작 줄이기가 꺼져 있으면 다음 프레임을 요청한다
  function schedule(): void {
    if (!started || motion.reduced() || handle !== null) return
    handle = frames.request(onFrame)
  }

  function cancel(): void {
    if (handle !== null) frames.cancel(handle)
    handle = null
    previousFrame = null
  }

  // 동작 줄이기는 바뀐 알림(change)과 걸음 알림 때 둘 다 본다.
  // 헤드리스 chromium 의 매체 흉내(emulateMedia)에서는 화면이 만든 MediaQueryList 에 change 가 오지 않는 일이 있었다(#27)
  function onBeat(): void {
    beat = true
    if (motion.reduced()) stopMoving()
    else schedule()
  }

  function onMotion(): void {
    if (motion.reduced()) stopMoving()
    else schedule()
  }

  function stopMoving(): void {
    cancel()
    for (const attachment of attachments.values()) {
      if (attachment.track !== EMPTY_TRACK || attachment.group.firstChild) clear(attachment)
    }
  }

  return {
    attach(connectionId, group, segment) {
      const attachment: Attachment = { group, segment, track: EMPTY_TRACK, look: null }
      attachments.set(connectionId, attachment)
      return () => {
        if (attachments.get(connectionId) === attachment) attachments.delete(connectionId)
        clear(attachment)
      }
    },
    start() {
      if (started) return
      started = true
      unsubscribe = [loop.subscribe(onBeat), motion.subscribe(onMotion)]
      schedule()
    },
    stop() {
      started = false
      cancel()
      for (const off of unsubscribe) off()
      unsubscribe = []
    },
  }
}
