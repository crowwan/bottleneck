import type { Example } from '../src/sim/examples'

// SPEC-024 배포 중인 화면을 보는 E2E 가 같이 쓰는 도우미

export const ROLLOUT_START = 5

// 모든 Deployment 의 배포를 켠 예시. 기본값의 배포는 한 분 넘게 걸려 시작하고 몇 초 뒤에 재면 늘 진행 중이다
export function rollingOut({ architecture, ...example }: Example): Example {
  const elements = architecture.elements.map((element) =>
    element.kind === 'compute' && element.settings.rollout !== null ? { ...element, settings: { ...element.settings, rollout: { ...element.settings.rollout, enabled: true, start: ROLLOUT_START } } } : element,
  )
  return { ...example, architecture: { ...architecture, elements } }
}
