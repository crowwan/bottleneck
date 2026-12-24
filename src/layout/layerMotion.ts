// 층이 바뀌는 움직임(SPEC-017 "들어가고 나오기"): 클러스터 틀의 네모에서 창 전체로 커지고, 나올 때는 그 네모로 줄어든다.
// 내용은 제 크기 그대로 두고 보이는 네모(clip-path)만 바꾼다: 그림의 자리와 배율이 바뀌는 동안에도 맞고, 바깥의 캔버스가 뒤에 그대로 보인다
import { durationOf } from '../styles/durationOf'

const MOTION = '--motion-layer'

// 움직일 시간(ms). 동작 줄이기를 켰거나 움직이지 못하는 곳에서는 0 이고, 층이 바로 바뀐다
export function layerDuration(): number {
  if (typeof Element.prototype.animate !== 'function') return 0
  return durationOf(getComputedStyle(document.documentElement).getPropertyValue(MOTION)) ?? 0
}

export type LayerMotion = {
  readonly box: DOMRect // 화면에서 클러스터 틀이 있는 네모
  readonly duration: number // layerDuration
  readonly direction: 'grow' | 'shrink'
  readonly onFinish?: () => void
}

// 층을 덮는 요소를 움직인다. 되돌려받은 함수로 그만둔다
export function moveLayer(layer: HTMLElement, { box, duration, direction, onFinish }: LayerMotion): () => void {
  const { innerWidth, innerHeight } = window
  const frame = { clipPath: `inset(${box.top}px ${innerWidth - box.right}px ${innerHeight - box.bottom}px ${box.left}px)` }
  const whole = { clipPath: 'inset(0px)' }
  const animation = layer.animate(direction === 'grow' ? [frame, whole] : [whole, frame], {
    duration,
    easing: 'ease-in-out',
    fill: direction === 'shrink' ? 'forwards' : 'none', // 줄어든 뒤 치울 때까지 다시 펼쳐지지 않게
  })
  animation.onfinish = () => onFinish?.()
  return () => animation.cancel()
}
