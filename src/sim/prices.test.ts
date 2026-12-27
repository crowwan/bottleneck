// @vitest-environment node
import { describe, expect, expectTypeOf, it } from 'vitest'
import { INSTANCE_TYPES, type InstanceType } from './architecture'
import { INSTANCES, type Instance } from './instances'
import { PRICES, PRICES_CHECKED_ON, type PriceTable } from './prices'
import { PRODUCTS } from './products'

// 출처와 단위를 뺀 값만
function valuesOf(price: NonNullable<PriceTable[keyof PriceTable]>): object {
  return Object.fromEntries(Object.entries(price).filter(([key]) => key !== 'sources' && key !== 'unit'))
}

describe('SPEC-013 비용 보기 — 요금 표', () => {
  it('AC-1 제품마다의 값이 스펙의 표와 같다. 사용자와 외부 API 는 값이 없다', () => {
    const table = Object.entries(PRICES).map(([id, price]) => [id, price === null ? null : valuesOf(price)])
    expect(Object.fromEntries(table)).toEqual({
      user: null,
      alb: { hourly: 0.0225, perLcuHour: 0.008 },
      eks: { hourly: 0.1 },
      lambda: { perMillionRequests: 0.2, perGigabyteSecond: 0.0000166667 },
      sqs: { perMillionRequests: 0.4 },
      elasticache: { instance: 'cache.m7g.large', hourly: 0.192 },
      rdsSmall: { instance: 'db.t4g.medium', hourly: 0.102 },
      rdsMedium: { instance: 'db.m7g.large', hourly: 0.2344 },
      rdsLarge: { instance: 'db.m7g.xlarge', hourly: 0.4688 },
      externalAi: null,
      route53: null,
    })
    expect(Object.keys(PRICES)).toEqual(Object.keys(PRODUCTS))
  })

  it('AC-1 인스턴스 여섯의 시간당 값이 스펙의 표와 같다', () => {
    expect(INSTANCE_TYPES.map((type) => [type, INSTANCES[type].hourlyPrice])).toEqual([
      ['t4g.medium', 0.0416],
      ['c7g.large', 0.0816],
      ['m7g.large', 0.1003],
      ['r7g.large', 0.1292],
      ['m7g.xlarge', 0.2006],
      ['m7g.2xlarge', 0.4012],
    ])
  })

  it('AC-1 값마다 AWS 의 출처와 확인한 날짜가 있다', () => {
    const sourcesByPrice = [
      ...Object.values(PRICES).flatMap((price) => {
        if (price === null) return []
        const { sources } = price
        // 대표 인스턴스의 이름은 값이 아니라 출처를 따로 두지 않는다
        expect(Object.keys(sources).sort()).toEqual(Object.keys(valuesOf(price)).filter((key) => key !== 'instance').sort())
        return Object.values(sources)
      }),
      ...INSTANCE_TYPES.map((type) => INSTANCES[type].sources.hourlyPrice),
    ]
    for (const sources of sourcesByPrice) {
      expect(sources[0].url).toMatch(/^https:\/\/aws\.amazon\.com\/.*pricing\//)
      expect(sources.map(({ checkedOn }) => checkedOn)).toEqual(sources.map(() => PRICES_CHECKED_ON))
    }
  })

  // 실행이 아니라 타입 검사(npm run typecheck)가 지킨다: 빠진 것을 받아 주게 되면 거기서 실패한다
  it('AC-1 제품이나 인스턴스의 값이 빠지면 타입이 잡는다', () => {
    expectTypeOf<Omit<typeof PRICES, 'sqs'>>().not.toExtend<PriceTable>()
    expectTypeOf<Omit<typeof INSTANCES, 'm7g.large'>>().not.toExtend<Record<InstanceType, Instance>>()
    expectTypeOf<Omit<Instance, 'hourlyPrice'>>().not.toExtend<Instance>()
  })
})
