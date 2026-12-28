// 비용의 글자 (SPEC-013). 받은 값을 화면의 말로 바꾸기만 한다: 무엇을 어떻게 세는지는 모른다(요금 표와 계산은 src/sim)
import { formatCount, formatLessThan, formatRate, withoutNoise } from '../display/format'
import { costWords } from '../language/words/cost'
import { unitWords } from '../language/words/units'

// 시간당 값(달러): 소수 둘째 자리까지($0.50), 10달러부터 한 자리($12.3), 100달러부터 정수($123), 1,000달러부터 쉼표($1,234).
// 자릿수는 반올림한 뒤의 값으로 정한다(9.996 은 "$10.00" 이 아니라 "$10.0"). 0 만 "$0" 이라, 아주 작은 값은 "$0.00" 으로 0 과 갈린다
export function formatHourly(dollars: number): string {
  if (dollars === 0) return '$0'
  if (rounded(dollars, 2) < 10) return `$${rounded(dollars, 2).toFixed(2)}`
  if (rounded(dollars, 1) < 100) return `$${rounded(dollars, 1).toFixed(1)}`
  return formatMonthly(dollars)
}

// 한 달 값(달러): 정수, 천 단위에 쉼표
export function formatMonthly(dollars: number): string {
  return `$${rounded(dollars, 0).toLocaleString('en-US')}`
}

// 요금 표의 단가(달러): 소수 넷째 자리까지, 뒤의 0 은 둘째 자리까지만 남긴다($0.0225, $0.10)
function formatUnitPrice(dollars: number): string {
  return `$${dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
}

// 비용 단추의 접근성 이름
export function costButtonName(hourly: number, monthly: number): string {
  return costWords().button(hourlyText(hourly), unitWords().perMonth(formatMonthly(monthly)))
}

export function hourlyText(hourly: number): string {
  return unitWords().perHour(formatHourly(hourly))
}

// 내역의 합
export function totalText(hourly: number, monthly: number): string {
  return `${hourlyText(hourly)} · ${unitWords().perMonth(formatMonthly(monthly))}`
}

// ── 내역의 줄마다 어떻게 센 것인지 ──

// ALB: 켜 둔 시간의 단가 + 지금의 LCU. 요청 하나의 크기는 어림값이라 같이 적는다
export function loadBalancerHow(base: number, lcu: number, requestKilobytes: number): string {
  return costWords().loadBalancerHow(formatUnitPrice(base), formatLcu(lcu), requestKilobytes)
}

// RDS · ElastiCache: 인스턴스와 대수
export function instanceHow(instance: string, count: number): string {
  return costWords().instanceHow(instance, count)
}

// Lambda: 초당 요청, 메모리(어림값) × 한 건에 걸리는 시간(뒤 요소를 기다린 시간도)
export function functionHow(perSecond: number, gigabytes: number, seconds: number): string {
  return costWords().functionHow(formatRate(perSecond), gigabytes, Number(seconds.toPrecision(3)))
}

// SQS: 초당 메시지 × 메시지 하나가 내는 요청(보내기 · 받기 · 지우기)
export function queueHow(perSecond: number, requestsPerMessage: number): string {
  return costWords().queueHow(formatRate(perSecond), requestsPerMessage)
}

// EKS: 클러스터의 단가 + 노드의 인스턴스 × 대수
export function clusterHow(clusterPrice: number, instance: string, nodes: number): string {
  return costWords().clusterHow(formatUnitPrice(clusterPrice), instance, nodes)
}

// checkedOn: 요금 표를 확인한 날짜(YYYY-MM-DD)
export function checkedText(checkedOn: string): string {
  return costWords().checked(checkedOn)
}

// ── 설정 패널의 값 한 줄 ──

// 시간으로 내는 것(RDS · ElastiCache)
export function instancePriceText(instance: string, hourly: number): string {
  return `${instance} · ${hourlyText(hourly)}`
}

// 쓴 만큼 내는 것(Lambda · SQS). extra 는 요청 말고 더 내는 것("실행 시간")
export function requestPriceText(perMillion: number, extra?: string): string {
  const price = costWords().perMillionRequests(formatUnitPrice(perMillion))
  return extra === undefined ? price : `${price} + ${extra}`
}

// 둘 다인 것(ALB)
export function loadBalancerPriceText(base: number): string {
  return costWords().loadBalancerPrice(unitWords().perHour(formatUnitPrice(base)))
}

// 인스턴스 종류를 고르는 줄: 이미 있는 글자 뒤에 시간당 값을 붙인다
export function withHourlyPrice(option: string, hourly: number): string {
  return `${option} · ${formatHourly(hourly)}`
}

// 10 아래는 소수 한 자리(5.4), 그 위는 정수. 양이 있는데 0 으로 보이지 않게 한다
function formatLcu(lcu: number): string {
  const tenths = rounded(lcu, 1)
  if (lcu > 0 && tenths === 0) return formatLessThan('0.1')
  return tenths < 10 ? String(tenths) : formatCount(lcu)
}

function rounded(value: number, digits: number): number {
  const scale = 10 ** digits
  return Math.round(withoutNoise(value * scale)) / scale
}

// EKS(Deployment)의 패널: 클러스터 하나의 값. 노드의 값은 클러스터의 인스턴스 종류가 정해 여기서는 어디 있는지만 말한다
export function clusterPriceText(hourly: number): string {
  return costWords().clusterPrice(unitWords().perHour(formatUnitPrice(hourly)))
}

// 고른 인스턴스 종류의 값. 닫힌 고르는 칸에서는 끝의 값이 말줄임되어 칸 아래에 따로 보인다
export function nodePriceText(hourly: number): string {
  return costWords().nodePrice(hourlyText(hourly))
}
