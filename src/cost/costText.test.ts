import { describe, expect, it } from 'vitest'
import { costWords } from '../language/words/cost'
import {
  checkedText,
  clusterHow,
  clusterPriceText,
  costButtonName,
  formatHourly,
  formatMonthly,
  functionHow,
  instanceHow,
  instancePriceText,
  loadBalancerHow,
  loadBalancerPriceText,
  nodePriceText,
  queueHow,
  requestPriceText,
  totalText,
  withHourlyPrice,
} from './costText'

describe('SPEC-013 비용의 글자', () => {
  it.each([
    [0, '$0'],
    [0.5, '$0.50'],
    [0.0657, '$0.07'],
    [9.99, '$9.99'],
    [10, '$10.0'],
    [12.34, '$12.3'],
    [100, '$100'],
    [123.4, '$123'],
    [999, '$999'],
    [1000, '$1,000'],
    [1234.4, '$1,234'],
    [12345, '$12,345'],
  ])('시간당 값의 표기가 규칙대로다: %s → %s', (dollars, text) => {
    expect(formatHourly(dollars)).toBe(text)
  })

  it('자릿수는 반올림한 뒤의 값으로 정하고, 계산의 부동소수 오차가 반올림을 내리지 않는다', () => {
    expect(formatHourly(9.996)).toBe('$10.0')
    expect(formatHourly(99.96)).toBe('$100')
    expect(formatHourly(999.6)).toBe('$1,000')
    expect(formatHourly(1.005)).toBe('$1.01')
  })

  it('0 이 아닌 아주 작은 값은 0 과 갈린다', () => {
    expect(formatHourly(0.001)).toBe('$0.00')
  })

  it('한 달 값은 정수이고 천 단위에 쉼표가 있다', () => {
    expect([0, 366.4, 2430.9, 1234567].map(formatMonthly)).toEqual(['$0', '$366', '$2,431', '$1,234,567'])
  })

  it('단추의 이름과 내역의 합에 시간당 값과 한 달 값이 있다', () => {
    expect(costButtonName(0.5, 366)).toBe('비용 시간당 $0.50, 한 달 $366. 내역 보기')
    expect(totalText(0.5, 366)).toBe('시간당 $0.50 · 한 달 $366')
  })

  it('어떻게 센 것인지의 글자가 제품마다 규칙대로다', () => {
    expect(loadBalancerHow(0.0225, 5.4, 10)).toBe('$0.0225 + 지나간 양 5.4 LCU (요청 하나 10KB)')
    expect(instanceHow('db.m7g.xlarge', 1)).toBe('db.m7g.xlarge 1대')
    expect(functionHow(120, 0.5, 0.2)).toBe('초당 120건 · 0.5GB × 0.2초')
    expect(queueHow(300, 3)).toBe('초당 300건 × 3')
    expect(clusterHow(0.1, 'm7g.large', 4)).toBe('클러스터 $0.10 + m7g.large × 4')
  })

  it.each([
    [0, '0'],
    [0.036, '0.1 미만'],
    [9.96, '10'],
    [1234.5, '1,235'],
  ])('지나간 양은 10 아래만 소수 한 자리이고, 있는데 0 으로 보이지 않는다: %s → %s', (lcu, text) => {
    expect(loadBalancerHow(0.0225, lcu, 10)).toContain(`지나간 양 ${text} LCU`)
  })

  it('뺀 것과 확인한 날짜의 줄이 스펙의 글이다', () => {
    expect(costWords().excluded).toBe('어림입니다. 데이터 전송 · 스토리지 · 무료 사용량 · 할인은 세지 않았습니다. 외부 API 는 AWS 요금이 아닙니다.')
    expect(checkedText('2026-12-23')).toBe('서울 리전 온디맨드 요금, 2026-12-23 확인')
  })

  it('설정 패널의 한 줄은 시간으로 내는 것 · 쓴 만큼 내는 것 · 둘 다인 것으로 갈린다', () => {
    expect(instancePriceText('db.m7g.xlarge', 0.4688)).toBe('db.m7g.xlarge · 시간당 $0.47')
    expect(requestPriceText(0.2, '실행 시간')).toBe('요청 100만 건에 $0.20 + 실행 시간')
    expect(requestPriceText(0.4)).toBe('요청 100만 건에 $0.40')
    expect(loadBalancerPriceText(0.0225)).toBe('시간당 $0.0225 + 지나간 양')
  })

  it('AC-21 EKS 의 한 줄은 클러스터의 값과, 노드의 값이 어디서 정해지는지를 말한다', () => {
    expect(clusterPriceText(0.1)).toBe('클러스터 시간당 $0.10 + 노드 — 노드의 값은 클러스터에서 정합니다')
  })

  it('AC-22 고른 인스턴스 종류의 값은 노드 하나의 시간당 값이다', () => {
    expect(nodePriceText(0.1003)).toBe('노드 하나에 시간당 $0.10')
  })

  it('인스턴스 종류를 고르는 줄에 시간당 값이 붙는다', () => {
    expect(withHourlyPrice('m7g.large · 2 vCPU · 8 GiB', 0.1003)).toBe('m7g.large · 2 vCPU · 8 GiB · $0.10')
  })
})
