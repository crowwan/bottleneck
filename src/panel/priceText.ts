// 제품 → 설정 패널의 값 한 줄(SPEC-013 "설정 패널"). 값은 요금 표에서, 글자는 src/cost/costText 에서 온다. React 를 모르는 순수 함수.
// 놓여 있는 것의 단가다. 지금 얼마가 나가는지(흐르는 양에 따른 값)는 비용 내역의 일이다
import { clusterPriceText, instancePriceText, loadBalancerPriceText, requestPriceText } from '../cost/costText'
import { costWords } from '../language/words/cost'
import { PRICES, type ProductPrice } from '../sim/prices'
import type { ProductId } from '../sim/products'

// 값을 세지 않는 제품(사용자·외부 API)은 null. 세는 법이 늘면 타입이 빠진 것을 잡는다
export function productPriceText(product: ProductId): string | null {
  const price: ProductPrice | null = PRICES[product]
  if (price === null) return null
  switch (price.unit) {
    case 'loadBalancer':
      return loadBalancerPriceText(price.hourly)
    case 'cluster':
      return clusterPriceText(price.hourly)
    case 'instance':
      return instancePriceText(price.instance, price.hourly)
    case 'function':
      return requestPriceText(price.perMillionRequests, costWords().runtime)
    case 'queue':
      return requestPriceText(price.perMillionRequests)
  }
}
