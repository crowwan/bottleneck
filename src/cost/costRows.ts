// 비용 계산의 줄 → 내역에 그릴 줄 (SPEC-013 "내역"). 순수 함수. 이름과 제품은 지금 아키텍처에서, 센 법의 글자는 costText 에서 온다
import { clusterNameOf } from '../display/clusterHead'
import { regionLabelOf } from '../display/regionNames'
import { getLanguage } from '../language/language'
import { regionIdOf, type Architecture, type SimElement } from '../sim/architecture'
import type { CostLine } from '../sim/cost'
import { productNameOf } from '../sim/products'
import type { CostGroup, CostRow } from './CostBreakdown'
import { clusterHow, functionHow, instanceHow, loadBalancerHow, queueHow } from './costText'

// 리전마다의 묶음(SPEC-018), 만든 차례. 리전이 하나면 묶음도 하나이고 이름이 없다. 값을 세는 요소가 없는 리전은 묶음이 없다
export function costGroupsOf(lines: readonly CostLine[], architecture: Architecture): readonly CostGroup[] {
  const { regions, elements } = architecture
  const regionOfElement = new Map(elements.map((element) => [element.id, regionIdOf(element)]))
  return regions.flatMap(({ id }): CostGroup[] => {
    const rows = costRowsOf(lines.filter((line) => (line.id === null ? line.region : regionOfElement.get(line.id)) === id), elements)
    if (rows.length === 0) return []
    return [{ id, name: regionLabelOf(architecture, id), hourly: rows.reduce((total, { hourly }) => total + hourly, 0), rows }]
  })
}

export function costRowsOf(lines: readonly CostLine[], elements: readonly SimElement[]): readonly CostRow[] {
  return lines.flatMap((line): CostRow[] => {
    const { hourly } = line
    const how = howOf(line)
    if (line.id === null) return [{ id: `cluster-${line.region}`, name: clusterNameOf(null), product: null, hourly, how }]

    const element = elements.find(({ id }) => id === line.id)
    if (element === undefined) return []
    const product = productNameOf(element.product, getLanguage())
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
