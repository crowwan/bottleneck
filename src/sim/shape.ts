// 부하 테스트의 모양 (SPEC-005 "모양 다섯"). 시각은 시험 길이에 대한 비율, 값은 꼭대기에 대한 비율이다
// 한 걸음(step.ts)이 보내는 양을 구할 때도, 화면이 앞으로 올 모양을 그릴 때도 여기를 쓴다(식을 따로 적지 않는다)
import type { LoadShape, SourceSettings } from './architecture'

// 바닥: 꼭대기의 25%. 몰아서만 바닥이 0 이다
export const FLOOR_RATIO = 0.25

// 모양이 꺾이거나 뛰는 진행. 이웃한 둘 사이에서는 모양 모두 곧은 선이다(그리는 쪽이 이 시각에서만 나눠 그린다)
export const SHAPE_CORNERS = [0.1, 0.2, 0.4, 0.6, 0.8, 0.95] as const

// 모양 값: 진행(시각 ÷ 시험 길이) → 꼭대기에 대한 비율. 경계의 시각은 뒤 구간의 값이고, 1 이상이면 끝 값이다(일정은 늘 1, 몰아서는 0)
export function shapeRatioAt(shape: LoadShape, progress: number): number {
  switch (shape) {
    case 'flat':
      return 1
    case 'ramp':
      if (progress < 0.1) return FLOOR_RATIO
      if (progress < 0.6) return FLOOR_RATIO + (1 - FLOOR_RATIO) * ((progress - 0.1) / 0.5)
      if (progress < 0.8) return 1
      if (progress < 0.95) return 1 - (1 - FLOOR_RATIO) * ((progress - 0.8) / 0.15)
      return FLOOR_RATIO
    case 'spike':
      return progress >= 0.2 && progress < 0.8 ? 1 : FLOOR_RATIO
    case 'step':
      if (progress < 0.2) return 0.25
      if (progress < 0.4) return 0.5
      if (progress < 0.6) return 0.75
      if (progress < 0.8) return 1
      return FLOOR_RATIO
    case 'burst':
      return progress >= 0.2 && progress < 0.6 ? 1 : 0
  }
}

// 그 시각의 양(초당) = 꼭대기 × 모양 값. 반올림하지 않는다. time 과 duration 은 초
export function sourceRateAt(settings: SourceSettings, duration: number, time: number): number {
  return settings.requestsPerSecond * shapeRatioAt(settings.shape, time / duration)
}
