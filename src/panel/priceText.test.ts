// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isProductId, PRODUCTS, type ProductId } from '../sim/products'
import { productPriceText } from './priceText'

const TEXTS: Readonly<Record<ProductId, string | null>> = {
  user: null,
  alb: '시간당 $0.0225 + 지나간 양',
  eks: '클러스터 시간당 $0.10 + 노드 — 노드의 값은 클러스터에서 정합니다',
  lambda: '요청 100만 건에 $0.20 + 실행 시간',
  sqs: '요청 100만 건에 $0.40',
  elasticache: 'cache.m7g.large · 시간당 $0.19',
  rdsSmall: 'db.t4g.medium · 시간당 $0.10',
  rdsMedium: 'db.m7g.large · 시간당 $0.23',
  rdsLarge: 'db.m7g.xlarge · 시간당 $0.47',
  externalAi: null,
  route53: null,
}

describe('SPEC-013 제품의 값 한 줄', () => {
  it.each(Object.keys(PRODUCTS).filter(isProductId))('AC-21 %s 의 한 줄이 요금 표의 값으로 규칙대로다', (product) => {
    expect(productPriceText(product)).toBe(TEXTS[product])
  })
})
