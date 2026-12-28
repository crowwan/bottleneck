// 비용 단추 · 내역 · 카드의 값 한 줄(SPEC-013). 달러의 표기는 두 언어가 같다(src/cost/costText.ts). "시간당" · "한 달"은 units.ts
import { wordsOf } from '../language'

const ko = {
  button: (perHour: string, perMonth: string) => `비용 ${perHour}, ${perMonth}. 내역 보기`,
  breakdown: '비용 내역',
  rows: '요소마다의 비용',
  rowsOf: (region: string) => `${region} 요소마다의 비용`,
  total: '합',
  // 어떻게 센 것인지
  loadBalancerHow: (base: string, lcu: string, kilobytes: number) => `${base} + 지나간 양 ${lcu} LCU (요청 하나 ${kilobytes}KB)`,
  instanceHow: (instance: string, count: number) => `${instance} ${count}대`,
  functionHow: (rate: string, gigabytes: number, seconds: number) => `${rate}건 · ${gigabytes}GB × ${seconds}초`,
  queueHow: (rate: string, requestsPerMessage: number) => `${rate}건 × ${requestsPerMessage}`,
  clusterHow: (price: string, instance: string, nodes: number) => `클러스터 ${price} + ${instance} × ${nodes}`,
  excluded: '어림입니다. 데이터 전송 · 스토리지 · 무료 사용량 · 할인은 세지 않았습니다. 외부 API 는 AWS 요금이 아닙니다.',
  noCost: '값을 세는 요소가 없습니다',
  checked: (date: string) => `서울 리전 온디맨드 요금, ${date} 확인`,
  // 카드의 값 한 줄
  perMillionRequests: (price: string) => `요청 100만 건에 ${price}`,
  runtime: '실행 시간',
  loadBalancerPrice: (perHour: string) => `${perHour} + 지나간 양`,
  clusterPrice: (perHour: string) => `클러스터 ${perHour} + 노드 — 노드의 값은 클러스터에서 정합니다`,
  nodePrice: (perHour: string) => `노드 하나에 ${perHour}`,
}

const en = {
  button: (perHour, perMonth) => `Cost ${perHour}, ${perMonth}. Show breakdown`,
  breakdown: 'Cost breakdown',
  rows: 'Cost by element',
  rowsOf: (region) => `${region} cost by element`,
  total: 'Total',
  loadBalancerHow: (base, lcu, kilobytes) => `${base} + ${lcu} LCU of traffic (${kilobytes} KB per request)`,
  instanceHow: (instance, count) => `${instance} × ${count}`,
  functionHow: (rate, gigabytes, seconds) => `${rate} · ${gigabytes} GB × ${seconds} s`,
  queueHow: (rate, requestsPerMessage) => `${rate} × ${requestsPerMessage}`,
  clusterHow: (price, instance, nodes) => `Cluster ${price} + ${instance} × ${nodes}`,
  excluded: 'Estimate only. Data transfer, storage, free tier, and discounts are not included. The external API is not billed by AWS.',
  noCost: 'No elements with a cost',
  checked: (date) => `On-demand prices in the Seoul Region, checked ${date}`,
  perMillionRequests: (price) => `${price} per million requests`,
  runtime: 'execution time',
  loadBalancerPrice: (perHour) => `${perHour} + traffic`,
  clusterPrice: (perHour) => `Cluster ${perHour} + nodes — node pricing is set on the cluster`,
  nodePrice: (perHour) => `${perHour} per node`,
} satisfies typeof ko

export const costWords = wordsOf({ ko, en })
