// @vitest-environment node
// SPEC-021 카드와 조각의 글자: 줄 · 요약 · 비용 · 알림의 문장이 영어로 나오는지. 화면에 붙은 것은 src/AppLanguageCards.test.tsx
import { beforeEach, describe, expect, it } from 'vitest'
import { insertHintText, insertReasonText, placeAfterReasonText, problemText } from '../canvas/problemText'
import { durationOptions, finishedNotice, shapeOptions } from '../controls/loadTest'
import { shortcutGroups } from '../controls/shortcuts'
import { clusterHow, clusterPriceText, costButtonName, functionHow, instancePriceText, loadBalancerHow, queueHow } from '../cost/costText'
import { fileFailureText } from '../doc/fileFailureText'
import { connectionLinesOf } from '../panel/connectionLines'
import { clusterLines, lifecycleSummary, linesOf, nodeSummary, podSummary, productOptions } from '../panel/elementLines'
import { fitText } from '../panel/sizingText'
import { rangeText, rejectText, summaryNumber } from '../panel/units'
import { exampleById } from '../sim/examples'
import { DEFAULT_CLUSTER, PRODUCTS } from '../sim/products'
import { rangeOf } from '../sim/validate'
import { setLanguage } from './language'

beforeEach(() => setLanguage('en'))

describe('SPEC-021 카드와 조각의 영어', () => {
  it('AC-13 카드의 숫자와 요약', () => {
    expect([summaryNumber(3600, '초'), summaryNumber(0.7, '%'), summaryNumber(0.06, 'ms'), summaryNumber(450, 'm')]).toEqual(['3,600 s', '70%', '60 ms', '450m'])
    const { autoscale } = PRODUCTS.eks.settings
    expect(podSummary({ ...autoscale, enabled: true })).toBe('Utilization 70% · every 15 s')
    expect(podSummary({ ...autoscale, enabled: true, method: 'queue' })).toBe('5 requests per pod · every 15 s')
    expect(podSummary(autoscale)).toBe('Off')
    expect(lifecycleSummary(autoscale)).toBe('Ready in 30 s · terminates in 5 s')
    expect(nodeSummary(DEFAULT_CLUSTER.nodes)).toBe('Karpenter · starts in 60 s')
    expect(fitText('m7g.large', { cpu: 450, memory: 1024 })).toBe('4 per m7g.large — CPU fills up first')
  })

  it('줄의 레이블과 묶음의 제목. 묶음의 열쇠는 언어와 상관없다', () => {
    const { elements, connections } = exampleById('autoscaleApi').architecture
    const groupsOf = () => elements.flatMap((element) => linesOf(element, 'm7g.large', 300)).flatMap((line) => (line.type === 'group' ? [[line.key, line.title]] : []))
    expect(groupsOf()).toEqual([['work', 'Processing'], ['requests', 'Requests'], ['pods', 'Pod scaling'], ['lifecycle', 'Pod lifecycle'], ['rollout', 'Rollout'], ['work', 'Processing']])
    setLanguage('ko')
    expect(groupsOf()).toEqual([['work', '처리'], ['requests', '요청량'], ['pods', '파드 확장'], ['lifecycle', '파드의 한살이'], ['rollout', '배포'], ['work', '처리']])
    setLanguage('en')
    expect(clusterLines('r0', DEFAULT_CLUSTER.nodes).at(-1)).toMatchObject({ key: 'nodes', title: 'Node scaling' })
    expect(connectionLinesOf(exampleById('autoscaleApi').architecture, connections[1]).at(-1)).toMatchObject({ key: 'call', title: 'Call', summary: 'Timeout 3 s · Retries 0' })
    expect(productOptions('db').map(({ label }) => label)).toEqual(['RDS small', 'RDS medium', 'RDS large'])
  })

  it('받지 않는 값의 문장', () => {
    expect(rangeText(rangeOf('hitRate'), '%')).toBe('Enter a value from 0 to 100')
    expect(rejectText('minAboveMax', 'autoscale.min', null)).toBe('minReplicas cannot be greater than maxReplicas')
    expect(rejectText('nodeMinAboveMax', 'nodes.min', null)).toBe('Min nodes cannot be greater than max nodes')
  })

  it('AC-13 비용의 글자', () => {
    expect(costButtonName(0.5, 365)).toBe('Cost $0.50/hr, $365/mo. Show breakdown')
    expect(loadBalancerHow(0.0225, 0.01, 1)).toBe('$0.0225 + <0.1 LCU of traffic (1 KB per request)')
    expect(functionHow(500, 0.125, 0.2)).toBe('500 req/s · 0.125 GB × 0.2 s')
    expect(queueHow(10, 3)).toBe('10 req/s × 3')
    expect(clusterHow(0.1, 'm7g.large', 3)).toBe('Cluster $0.10 + m7g.large × 3')
    expect(instancePriceText('cache.m7g.large', 0.2)).toBe('cache.m7g.large · $0.20/hr')
    expect(clusterPriceText(0.1)).toBe('Cluster $0.10/hr + nodes — node pricing is set on the cluster')
  })

  it('부하 테스트의 고르는 값과 알림, 단축키 목록', () => {
    expect(shapeOptions().map(({ label }) => label)).toEqual(['Constant', 'Ramp-up', 'Spike', 'Step', 'Burst'])
    expect(durationOptions().map(({ label }) => label)).toEqual(['5 min', '10 min'])
    expect(finishedNotice(300)).toBe('The 5 min load test has finished')
    const [edit, view] = shortcutGroups({ mac: true, wide: true })
    expect([edit.title, view.title]).toEqual(['Edit', 'View'])
    expect(edit.rows.find(({ label }) => label === 'Select with a selection box')?.keys).toEqual([['Shift', 'Drag']])
  })

  it('문제와 이유의 문장', () => {
    expect(problemText({ code: 'unknownElement', target: 'connection', id: 'c2', field: 'to' })).toBe('Connection c2, to: points to an element that does not exist')
    expect(placeAfterReasonText('DB', 'queue', [])).toBe('Nothing can be connected after DB')
    expect(placeAfterReasonText('ALB', 'queue', ['compute'])).toBe('Queue cannot be connected after ALB')
    const ends = { from: { name: '캐시' }, to: { name: 'DB' } }
    expect(insertHintText(ends)).toBe('Drop to insert between 캐시 and DB')
    expect(insertReasonText(ends, 'queue')).toBe('Queue cannot be inserted between 캐시 and DB')
    expect(fileFailureText({ code: 'newerVersion' })).toBe('Could not open the file — it was made with a newer version')
    expect(fileFailureText({ code: 'invalid', problems: [{ code: 'outOfRange', target: 'architecture', id: null, field: 'outage.start' }] })).toBe(
      'Could not open the file — the architecture has a problem (a region outage value is out of range)',
    )
  })
})
