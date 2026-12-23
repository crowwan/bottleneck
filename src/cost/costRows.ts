// 비용 계산의 줄 → 내역에 그릴 줄 (SPEC-013 "내역"). 순수 함수. 이름과 제품은 지금 아키텍처에서, 센 법의 글자는 costText 에서 온다
import { CLUSTER_NAME } from '../display/clusterHead'
import type { SimElement } from '../sim/architecture'
import type { CostLine } from '../sim/cost'
import { PRODUCTS } from '../sim/products'
import type { CostRow } from './CostBreakdown'
import { clusterHow, functionHow, instanceHow, loadBalancerHow, queueHow } from './costText'

export function costRowsOf(lines: readonly CostLine[], elements: readonly SimElement[]): readonly CostRow[] {
  return lines.flatMap((line): CostRow[] => {
    const { hourly } = line
    const how = howOf(line)
    if (line.id === null) return [{ id: 'cluster', name: CLUSTER_NAME, product: null, hourly, how }]

    const element = elements.find(({ id }) => id === line.id)
    if (element === undefined) return []
    const product = PRODUCTS[element.product].name
    // 이름을 바꾸지 않은 ALB 처럼 이름이 곧 제품이면 한 번만 보인다
    return [{ id: `element-${line.id}`, name: element.name, product: product === element.name ? null : product, hourly, how }]
  })
}

function howOf(line: CostLine): string {
  switch (line.unit) {
    case 'loadBalancer':
      return loadBalancerHow(line.basePrice, line.lcu, line.requestKilobytes)
    case 'instance':
      return instanceHow(line.instance, line.count)
    case 'function':
      return functionHow(line.perSecond, line.gigabytes, line.seconds)
    case 'queue':
      return queueHow(line.perSecond, line.requestsPerMessage)
    case 'cluster':
      return clusterHow(line.clusterPrice, line.instanceType, line.nodes)
  }
}
