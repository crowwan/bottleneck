// 비용 계산 (SPEC-013 "세는 법"): (아키텍처, 결과) → 줄 목록과 합. 지금 이대로 한 시간이 이어질 때의 값(달러)이다
// 줄에는 센 것의 수를 그대로 담는다. 글자로 바꾸는 것은 화면 쪽(src/cost/costText.ts)이 한다
import { regionOf, type Architecture, type InstanceType, type Region, type SimElement } from './architecture'
import { INSTANCES } from './instances'
import { isDeployment } from './products'
import { PRICES, type ClusterPrice, type ProductPrice } from './prices'
import type { ElementResult } from './step'

export const HOURS_PER_MONTH = 730 // 365일 × 24시간 ÷ 12달. AWS 계산기의 가정과 같다
const SECONDS_PER_HOUR = 3600
const MILLION = 1_000_000

const REQUEST_KILOBYTES = 10 // ALB 를 지나는 요청 하나의 크기(어림)
const KILOBYTES_PER_LCU = 1_000_000 // 시간당 1GB 가 1 LCU
const FUNCTION_GIGABYTES = 0.5 // Lambda 의 메모리(어림)
const REQUESTS_PER_MESSAGE = 3 // SQS: 보내기 · 받기 · 지우기

// 요소 하나의 줄. unit 마다 센 것의 수가 다르다
export type ElementCostLine = { readonly id: string; readonly hourly: number } & (
  | { readonly unit: 'loadBalancer'; readonly basePrice: number; readonly lcu: number; readonly requestKilobytes: number }
  | { readonly unit: 'instance'; readonly instance: string; readonly count: number }
  // seconds: 한 건에 걸리는 시간(자기 일 + 호출한 뒤 요소를 기다린 시간)
  | { readonly unit: 'function'; readonly perSecond: number; readonly gigabytes: number; readonly seconds: number }
  | { readonly unit: 'queue'; readonly perSecond: number; readonly requestsPerMessage: number }
)

// EKS 클러스터의 줄, 리전마다 하나(SPEC-018). 노드를 나눠 쓰므로 Deployment 가 여럿이어도 하나고, 어느 요소의 것도 아니라 id 가 없다
export type ClusterCostLine = {
  readonly id: null
  readonly unit: 'cluster'
  readonly region: string // 어느 리전(id)의 클러스터인가
  readonly hourly: number
  readonly clusterPrice: number
  readonly instanceType: InstanceType
  readonly nodes: number // 뜬 노드 + 뜨는 중인 노드
}

export type CostLine = ElementCostLine | ClusterCostLine

export type Cost = {
  readonly lines: readonly CostLine[] // 값을 세는 요소, 요소 목록의 차례. 양이 0 이라 값이 0 인 줄도 있다. 클러스터는 그 리전의 첫 Deployment 의 자리다
  readonly hourly: number
  readonly monthly: number
}

// 비용이 읽는 결과. 멈춘 동안 놓아 아직 결과에 없는 요소는 양이 0 이다
export type CostSource = {
  readonly elements: ReadonlyMap<string, Pick<ElementResult, 'incoming' | 'outgoing' | 'serviceTime'>>
  readonly clusters: ReadonlyMap<string, { readonly nodes: readonly unknown[] }>
}

export function costOf(architecture: Architecture, result: CostSource): Cost {
  const lines: CostLine[] = []
  for (const element of architecture.elements) {
    const price: ProductPrice | null = PRICES[element.product]
    if (price === null) continue
    if (price.unit !== 'cluster') lines.push(elementLineOf(element, price, result))
    else if (isDeployment(element) && !lines.some((line) => line.unit === 'cluster' && line.region === element.region)) {
      const region = regionOf(architecture, element)
      if (region !== null) lines.push(clusterLineOf(region, price, result))
    }
  }
  const hourly = lines.reduce((total, line) => total + line.hourly, 0)
  return { lines, hourly, monthly: hourly * HOURS_PER_MONTH }
}

function elementLineOf({ id }: SimElement, price: Exclude<ProductPrice, ClusterPrice>, { elements }: CostSource): ElementCostLine {
  const { incoming, outgoing, serviceTime } = elements.get(id) ?? { incoming: 0, outgoing: 0, serviceTime: 0 }
  switch (price.unit) {
    case 'loadBalancer': {
      const lcu = (outgoing * SECONDS_PER_HOUR * REQUEST_KILOBYTES) / KILOBYTES_PER_LCU
      return { id, unit: price.unit, hourly: price.hourly + lcu * price.perLcuHour, basePrice: price.hourly, lcu, requestKilobytes: REQUEST_KILOBYTES }
    }
    case 'instance':
      return { id, unit: price.unit, hourly: price.hourly, instance: price.instance, count: 1 }
    case 'function': {
      // 함수가 끝날 때까지의 시간에 값을 낸다. 대기열에서 기다린 시간은 함수가 돌기 전이라 들지 않는다
      const requestPrice = price.perMillionRequests / MILLION + FUNCTION_GIGABYTES * serviceTime * price.perGigabyteSecond
      return { id, unit: price.unit, hourly: outgoing * SECONDS_PER_HOUR * requestPrice, perSecond: outgoing, gigabytes: FUNCTION_GIGABYTES, seconds: serviceTime }
    }
    case 'queue': {
      const requests = incoming * SECONDS_PER_HOUR * REQUESTS_PER_MESSAGE
      return { id, unit: price.unit, hourly: (requests / MILLION) * price.perMillionRequests, perSecond: incoming, requestsPerMessage: REQUESTS_PER_MESSAGE }
    }
  }
}

// 뜨는 중인 노드도 인스턴스는 이미 켜져 있어 센다
function clusterLineOf({ id: region, cluster }: Region, price: ClusterPrice, result: CostSource): ClusterCostLine {
  const { instanceType } = cluster.nodes
  const nodes = result.clusters.get(region)?.nodes.length ?? 0
  return { id: null, unit: price.unit, region, hourly: price.hourly + nodes * INSTANCES[instanceType].hourlyPrice, clusterPrice: price.hourly, instanceType, nodes }
}
