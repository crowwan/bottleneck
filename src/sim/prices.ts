// 요금 표 (SPEC-013 "요금 표"): 서울 리전(ap-northeast-2) 온디맨드, 달러, 세금 제외. 값마다 출처와 확인한 날짜를 적는다
// 출처는 요금 페이지와, 서울의 값이 적힌 AWS 의 요금 파일이다(조사 docs/ideas/aws-prices.md)
// EKS 노드의 값은 인스턴스 표(instances.ts)에 있다. 무엇을 몇이나 세는지는 cost.ts 가 정한다
import type { CheckedSource } from './instances'
import type { ProductId } from './products'

// 요금 표를 확인한 날짜(인스턴스 표의 요금도). 값을 고치거나 다시 견주면 같이 고친다. 내역에 그대로 보인다
export const PRICES_CHECKED_ON = '2026-12-23'

type Priced<Unit extends string, Values> = Readonly<Values> & {
  readonly unit: Unit // 세는 법
  readonly sources: { readonly [Key in keyof Values]: readonly CheckedSource[] }
}

export type LoadBalancerPrice = Priced<'loadBalancer', { hourly: number; perLcuHour: number }>
export type ClusterPrice = Priced<'cluster', { hourly: number }>
export type InstancePrice = Priced<'instance', { hourly: number }> & { readonly instance: string } // instance: 이 제품을 대표하는 인스턴스
export type FunctionPrice = Priced<'function', { perMillionRequests: number; perGigabyteSecond: number }>
export type QueuePrice = Priced<'queue', { perMillionRequests: number }>

export type ProductPrice = LoadBalancerPrice | ClusterPrice | InstancePrice | FunctionPrice | QueuePrice

// 제품이 늘면 타입이 빠진 것을 잡는다. null 은 값을 세지 않는 제품이다
export type PriceTable = Readonly<Record<ProductId, ProductPrice | null>>

// 요금 페이지와, 그 서비스의 서울 요금 파일
function sourcesOf(page: `https://aws.amazon.com/${string}`, service: string): readonly CheckedSource[] {
  return [
    { url: page, checkedOn: PRICES_CHECKED_ON },
    { url: `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/${service}/current/ap-northeast-2/index.json`, checkedOn: PRICES_CHECKED_ON },
  ]
}

const ELB = sourcesOf('https://aws.amazon.com/elasticloadbalancing/pricing/', 'AWSELB')
const EKS = sourcesOf('https://aws.amazon.com/eks/pricing/', 'AmazonEKS')
const LAMBDA = sourcesOf('https://aws.amazon.com/lambda/pricing/', 'AWSLambda')
const SQS = sourcesOf('https://aws.amazon.com/sqs/pricing/', 'AWSQueueService')
const ELASTICACHE = sourcesOf('https://aws.amazon.com/elasticache/pricing/', 'AmazonElastiCache')
const RDS = sourcesOf('https://aws.amazon.com/rds/pricing/', 'AmazonRDS')

export const PRICES = {
  user: null,
  alb: { unit: 'loadBalancer', hourly: 0.0225, perLcuHour: 0.008, sources: { hourly: ELB, perLcuHour: ELB } },
  eks: { unit: 'cluster', hourly: 0.1, sources: { hourly: EKS } }, // 노드의 값은 따로 붙는다
  // x86, 월 60억 GB-초까지의 값
  lambda: {
    unit: 'function',
    perMillionRequests: 0.2,
    perGigabyteSecond: 0.0000166667,
    sources: { perMillionRequests: LAMBDA, perGigabyteSecond: LAMBDA },
  },
  sqs: { unit: 'queue', perMillionRequests: 0.4, sources: { perMillionRequests: SQS } }, // 표준 큐
  elasticache: { unit: 'instance', instance: 'cache.m7g.large', hourly: 0.192, sources: { hourly: ELASTICACHE } }, // Redis OSS
  // 단일 AZ. PostgreSQL 과 MySQL 이 같다
  rdsSmall: { unit: 'instance', instance: 'db.t4g.medium', hourly: 0.102, sources: { hourly: RDS } },
  rdsMedium: { unit: 'instance', instance: 'db.m7g.large', hourly: 0.2344, sources: { hourly: RDS } },
  rdsLarge: { unit: 'instance', instance: 'db.m7g.xlarge', hourly: 0.4688, sources: { hourly: RDS } },
  externalAi: null, // AWS 의 것이 아니다
  route53: null, // 질의의 값은 세지 않는다(SPEC-019 "범위 밖")
} as const satisfies PriceTable
