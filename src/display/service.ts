// 계산 결과 → Service 이름표와 연결에 올리면 뜨는 정보의 글자 (SPEC-010 "Service 이름표")
// Service 는 Deployment 로 들어오는 호출을 Running 인 파드에 나눠 주는 것이다(SPEC-022 부터 준비된 것만). 계산에 따로 있는 것이 아니라 지금 파드 수를 보이게 할 뿐이다
import { tipWords } from '../language/words/tips'
import { connectionMode, type Architecture } from '../sim/architecture'
import { isDeployment } from '../sim/products'
import type { ElementResult, SimResult } from '../sim/step'
import { formatWhole } from './tipFormat'

// Service 가 있는 연결 하나의 글자
export type ServiceText = {
  readonly label: string // 선 곁의 이름표 "Service 5/8"
  readonly line: string // 올리면 뜨는 정보의 한 줄
}

// Service 가 있는 연결마다의 글자. 있는 것은 Deployment 로 들어오는 호출뿐이다(꺼내기, Lambda 로 가는 호출에는 없다)
export function servicesOf(architecture: Architecture, result: SimResult): Map<string, ServiceText> {
  const elements = new Map(architecture.elements.map((element) => [element.id, element] as const))
  const services = new Map<string, ServiceText>()
  for (const connection of architecture.connections) {
    const from = elements.get(connection.from)
    const to = elements.get(connection.to)
    if (from === undefined || to === undefined || !isDeployment(to)) continue
    if (connectionMode(from.kind, to.kind) !== 'call') continue
    const { running, total } = podsOf(result.elements.get(to.id))
    services.set(connection.id, {
      label: `Service ${formatWhole(running)}/${formatWhole(total)}`,
      line: tipWords().service(formatWhole(total), formatWhole(running)),
    })
  }
  return services
}

export function sameService(a: ServiceText, b: ServiceText): boolean {
  return a.label === b.label && a.line === b.line
}

// Ready 인 파드 수와 replicas(Terminating 을 뺀 수). 멈춘 동안 놓았거나 제품을 바꿔 아직 클러스터에 들어오지 않은 것(자리 없는 수가 null)은 파드가 없다
function podsOf(result: ElementResult | undefined): { running: number; total: number } {
  if (result === undefined || result.unplaced === null) return { running: 0, total: 0 }
  const running = result.count ?? 0
  return { running, total: running + (result.starting ?? 0) + (result.notReady ?? 0) + result.unplaced }
}
