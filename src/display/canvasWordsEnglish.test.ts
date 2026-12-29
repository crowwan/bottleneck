// @vitest-environment node
// SPEC-021 캔버스의 글자를 만드는 함수가 두 언어로 맞는 글자를 낸다. 한국어의 글자는 함수마다의 테스트가 본다
import { beforeEach, describe, expect, it } from 'vitest'
import { clusterCountsText, nodeCountsText, summaryOf } from '../cluster/clusterText'
import { zoneBandLabel } from '../canvas/zoneNodes'
import { behindTimeText } from '../graph/behindText'
import { outageMarkText } from '../graph/outageText'
import { setLanguage } from '../language/language'
import { copyTitleOf, outageFailuresText, regionOptionText } from '../region/regionText'
import { routedRegions } from '../test/architectures'
import { clusterHeadLabel } from './clusterHead'
import { diagramFrameNameOf } from './frameNames'
import { latencySourceText } from './latency'
import { regionLabelOf } from './regionNames'
import { routeRowsOf } from './routes'
import { nowRowsOf } from './tips'

beforeEach(() => setLanguage('en'))

describe('SPEC-021 영어로 보기 — 캔버스의 글자를 만드는 함수', () => {
  it('클러스터 틀의 머리 · 요약 문장 · 영역 띠', () => {
    expect(clusterHeadLabel({ up: 3, starting: 1, capped: true }, true, 'Seoul')).toBe('Seoul · EKS cluster, Nodes 3, Starting 1, Max nodes, selected')
    const usage = { used: { cpu: 500, memory: 100 }, allocatable: { cpu: 1000, memory: 1000 } }
    const workloads = ['a', 'b', 'c', 'd', 'e'].map((name) => ({ id: name, name, running: 2, starting: 0, notReady: 0, waiting: 1, terminating: 0 }))
    expect(summaryOf({ readyNodes: 2, startingNodes: 1, usage, workloads, cappedBy: 'pods' })).toBe(
      'EKS cluster. Nodes 2, Starting 1. CPU 50%, Memory 10%. a pods Running 2, Pending 1. b pods Running 2, Pending 1. c pods Running 2, Pending 1. d pods Running 2, Pending 1. 1 more. Max replicas',
    )
    expect(zoneBandLabel([{ zone: 'a', up: 1, starting: 1 }, { zone: 'b', up: 1, starting: 0 }], 'ap-northeast-2')).toBe('Nodes per Availability Zone: 2a 1 (1 starting), 2b 1')
    expect(nodeCountsText([{ ready: true }, { ready: true }, { ready: false }])).toBe('Ready 2 · Starting 1')
    expect(clusterCountsText(2, 12)).toBe('Deployments 2 · Pods 12')
  })

  it('리전: 이름 · 틀 · 복제 · 장애로 실패한 요청', () => {
    expect(regionLabelOf(routedRegions(), 'r1')).toBe('N. Virginia')
    expect(diagramFrameNameOf('region', 'us-east-1', 'N. Virginia')).toBe('Region us-east-1 · N. Virginia')
    expect(regionOptionText('eu-central-1')).toBe('eu-central-1 · Frankfurt')
    expect(copyTitleOf('Tokyo')).toBe('Duplicate Tokyo')
    expect(outageFailuresText(36_150)).toBe('About 36,000 requests failed in this outage')
    expect(latencySourceText(true)).toMatch(/^Based on public measurements\. .* region-to-region values\.$/)
  })

  it('Route 53 의 줄: 위치마다의 지연은 줄이 바뀌어도 이름과 값이 떨어지지 않는다', () => {
    const [seoul, virginia] = routeRowsOf(routedRegions(), 'dns')
    expect([seoul.name, virginia.name]).toEqual(['Seoul', 'N. Virginia'])
    const texts = [seoul, virginia].flatMap(({ value }) => (value.type === 'latency' ? (value.text ?? '').split(' · ') : []))
    expect(texts.length).toBeGreaterThan(0)
    for (const text of texts) expect(text).toMatch(/^(Korea|US\u00a0East)\u00a0(same\u00a0location|\d+\u00a0ms)$/)
  })

  it('카드의 "지금"은 영어의 이름으로도 같은 줄을 고르고 묶는다', () => {
    expect(nowRowsOf([['Incoming', '1'], ['Capacity', '2'], ['Utilization', '3'], ['Backlog', '4'], ['Response time', '5'], ['Root cause', 'DB']])).toEqual([
      ['Incoming', '1'],
      ['Capacity', '2'],
      ['Backlog · Response time', '4 · 5'],
      ['Root cause', 'DB'],
    ])
  })

  it('그래프: 못 따라간 동안과 장애의 세로선. 한 번이면 단수다', () => {
    expect(behindTimeText({ now: 105, previous: 0 }).replaceAll('\u00a0', ' ')).toBe('Scaling lag 1 min 45 s · Previous run 0 s')
    expect(behindTimeText({ now: 0, previous: null })).toBe('Scaling lag None')
    expect(outageMarkText([{ kind: 'judged', at: 150, checks: 1 }])).toBe('Marked unhealthy 2:30 — 1 failed health check')
    expect(outageMarkText([{ kind: 'healthy', at: 270, checks: 5 }])).toBe('Marked healthy 4:30 — 5 successful health checks')
  })
})
