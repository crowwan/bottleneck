// @vitest-environment node
// 계산을 걸음으로 돌려 남는 줄을 스펙의 표와 글자까지 견준다. 쌓기와 되풀이는 eventsStore.test.ts
import { describe, expect, it } from 'vitest'
import type { Architecture, AutoscaleSettings, NodeSettings, SimElement } from '../sim/architecture'
import type { Outage } from '../sim/failover'
import type { Happening } from '../sim/happenings'
import { DEFAULT_CLUSTER, PRODUCTS, seoulOnly } from '../sim/products'
import { createState, readHappenings, step, STEP_SECONDS, type SimState } from '../sim/step'
import { compute, connect, db, HUNDRED, ONE_SECOND, queue, requestsFor, run, source } from '../sim/testing'
import { linesOf, podNamesOf, type EventReason, type StepLine } from './lines'
import { deploymentNamesIn, nodeClaimNameOf, nodeGroupNameOf, podNameOf, replicaSetNameOf } from './names'

const PODS: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, startupTime: 2, readyTime: 3, terminationTime: 5, enabled: true, min: 1, max: 30, interval: 10, scaleDownWait: 0 }
const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, callInterval: 1, startupTime: 20, emptyWait: 0 } // 노드 하나에 파드 넷

const api = (count: number, autoscale: Partial<AutoscaleSettings> = {}, name = 'api'): SimElement => ({ ...compute('c', { ...HUNDRED, count, autoscale: { ...PODS, ...autoscale } }), name })

function architectureOf(rate: number, elements: readonly SimElement[], nodes: Partial<NodeSettings> = {}, outage?: Outage): Architecture {
  const [seoul] = seoulOnly({ nodes: { ...NODES, ...nodes } })
  return {
    duration: 300,
    regions: [outage === undefined ? seoul : { ...seoul, outage }],
    elements: [source('s', rate), ...elements],
    connections: elements.map(({ id }) => connect('s', id)),
  }
}

type Timed = StepLine & { readonly at: number }

// seconds 초를 돌며 남는 줄. 걸음마다의 것을 이어 붙인다
function linesIn(architecture: Architecture, seconds: number, from: SimState = createState(architecture)): Timed[] {
  let state = from
  return Array.from({ length: Math.round(seconds * ONE_SECOND) }).flatMap(() => {
    state = step(architecture, state)
    const at = Math.round(state.steps * STEP_SECONDS * 100) / 100
    return [...readHappenings(state)].flatMap(([region, happenings]) => linesOf(architecture, region, happenings).map((line) => ({ ...line, at })))
  })
}

const textOf = ({ at, type, reason, object, message, pods }: Timed) => `${at} ${type} ${reason} ${object}${pods && pods.count > 1 ? ` ×${pods.count}` : ''} | ${message}`
const only = (lines: readonly Timed[], ...reasons: EventReason[]) => lines.filter(({ reason }) => reasons.includes(reason)).map(textOf)

const RS = replicaSetNameOf('api', 'c', 1)
const pod = (serial: number) => podNameOf(RS, 'c', serial)
const NODE_1 = 'ip-10-0-1-11.ap-northeast-2.compute.internal'
const NODE_2 = 'ip-10-0-2-12.ap-northeast-2.compute.internal'

describe('SPEC-023 Events — 남는 줄', () => {
  it('AC-1 사용률 기준이 replicas 를 올리면 SuccessfulRescale 과 ScalingReplicaSet 이 남는다', () => {
    // 파드 둘(초당 200)에 초당 200: 100% ÷ 50% → 4
    expect(only(linesIn(architectureOf(200, [api(2, { targetUtilization: 0.5, max: 4 })]), 10), 'SuccessfulRescale', 'ScalingReplicaSet')).toEqual([
      '10 Normal SuccessfulRescale horizontalpodautoscaler/api | New size: 4; reason: cpu resource utilization (percentage of request) above target',
      `10 Normal ScalingReplicaSet deployment/api | Scaled up replica set ${RS} from 2 to 4`,
    ])
  })

  it('AC-1 내리면 이유가 All metrics below target 이다', () => {
    expect(only(linesIn(architectureOf(100, [api(4, { targetUtilization: 0.5 })]), 10), 'SuccessfulRescale', 'ScalingReplicaSet')).toEqual([
      '10 Normal SuccessfulRescale horizontalpodautoscaler/api | New size: 2; reason: All metrics below target',
      `10 Normal ScalingReplicaSet deployment/api | Scaled down replica set ${RS} from 4 to 2`,
    ])
  })

  it('AC-1 파드 최소를 올려 맞추는 것은 확인이 아니라 ScalingReplicaSet 만 남는다', () => {
    const before = run(architectureOf(50, [api(1)]), 10)
    const lines = linesIn(architectureOf(50, [api(1, { min: 3 })]), STEP_SECONDS, before)
    expect(only(lines, 'SuccessfulRescale', 'ScalingReplicaSet')).toEqual([`0.55 Normal ScalingReplicaSet deployment/api | Scaled up replica set ${RS} from 1 to 3`])
  })

  describe('큐 기준', () => {
    // 큐에서 꺼내는 워커. 이름은 worker, 큐는 jobs
    const queued = (rate: number, count: number, autoscale: Partial<AutoscaleSettings> = {}): Architecture => ({
      ...architectureOf(rate, []),
      elements: [source('s', rate), { ...queue('q'), name: 'Jobs' }, api(count, { method: 'queue', min: 0, perPod: 100, wakeInterval: 5, ...autoscale }, 'worker'), db('d', {}, 'rdsLarge')],
      connections: [connect('s', 'q'), connect('q', 'c'), connect('c', 'd')],
    })
    const METRIC = 's0-aws-sqs-jobs'

    it('AC-2 0 에서 깨우면 KEDAScaleTargetActivated 가, 1 이상에서 올리면 keda-hpa- 의 SuccessfulRescale 이 남는다', () => {
      expect(only(linesIn(queued(100, 0, { max: 5 }), 15), 'SuccessfulRescale', 'KEDAScaleTargetActivated', 'ScalingReplicaSet')).toEqual([
        `5 Normal KEDAScaleTargetActivated scaledobject/worker | Scaled apps/v1.Deployment default/worker from 0 to 1, triggered by ${METRIC}`,
        `5 Normal ScalingReplicaSet deployment/worker | Scaled up replica set ${replicaSetNameOf('worker', 'c', 1)} from 0 to 1`,
        `15 Normal SuccessfulRescale horizontalpodautoscaler/keda-hpa-worker | New size: 5; reason: external metric ${METRIC}(&LabelSelector{MatchLabels:map[string]string{scaledobject.keda.sh/name: worker,},MatchExpressions:[]LabelSelectorRequirement{},}) above target`,
        `15 Normal ScalingReplicaSet deployment/worker | Scaled up replica set ${replicaSetNameOf('worker', 'c', 1)} from 1 to 5`,
      ])
    })

    it('AC-2 0 으로 재우면 KEDAScaleTargetDeactivated 가 남고 SuccessfulRescale 은 없다', () => {
      expect(only(linesIn(queued(0, 1), 10), 'SuccessfulRescale', 'KEDAScaleTargetDeactivated')).toEqual([
        '10 Normal KEDAScaleTargetDeactivated scaledobject/worker | Deactivated apps/v1.Deployment default/worker from 1 to 0',
      ])
    })

    it('AC-2 1 이상으로 내리면 keda-hpa- 의 SuccessfulRescale 이다', () => {
      expect(only(linesIn(queued(0, 4, { min: 2 }), 10), 'SuccessfulRescale')).toEqual(['10 Normal SuccessfulRescale horizontalpodautoscaler/keda-hpa-worker | New size: 2; reason: All metrics below target'])
    })

    it('꺼내 오는 큐가 없으면 지표의 이름은 Deployment 의 이름이다', () => {
      const direct = architectureOf(500, [api(0, { method: 'queue', min: 0, perPod: 1, wakeInterval: 5 }, 'worker')])
      expect(only(linesIn(direct, 5), 'KEDAScaleTargetActivated')[0]).toMatch(/triggered by s0-aws-sqs-worker$/)
    })
  })

  // 노드 하나에 셋이 있다가 0.05초에 파드 최소를 바꿔 여럿을 만든다
  const start = (now: number, nodes: Partial<NodeSettings> = {}, seconds = STEP_SECONDS, autoscale: Partial<AutoscaleSettings> = {}) => {
    const settled = { interval: 1000, ...autoscale }
    const before = createState(architectureOf(50, [api(3, { ...settled, min: 3 })], nodes))
    return linesIn(architectureOf(50, [api(3, { ...settled, min: now })], nodes), seconds, before)
  }

  it('AC-3 놓인 파드는 Scheduled, 놓을 노드가 없는 파드는 Warning 인 FailedScheduling 이다', () => {
    expect(only(start(6), 'Scheduled', 'FailedScheduling')).toEqual([
      `0.05 Normal Scheduled pod/${pod(4)} | Successfully assigned default/${pod(4)} to ${NODE_1}`,
      `0.05 Warning FailedScheduling pod/${pod(5)} ×2 | 0/1 nodes are available: 1 Insufficient cpu. preemption: 0/1 nodes are available: 1 No preemption victims found for incoming pod.`,
    ])
  })

  it('AC-3 까닭은 노드마다 모자란 것을 모두 세어 글자 차례로 잇는다', () => {
    // a 가 노드 1 의 CPU 를, b 가 노드 2 의 메모리를 채우고, 큰 c 는 어디에도 들어가지 않는다
    const sized = (id: string, cpu: number, memory: number, count: number, min = count): SimElement => compute(id, { ...HUNDRED, count, requests: { cpu, memory }, autoscale: { ...PODS, interval: 1000, min, max: 10 } })
    const of = (min: number) => architectureOf(10, [sized('a', 1900, 100, 1), sized('b', 100, 7000, 1), sized('x', 1000, 1000, 0, min)], { min: 2, max: 2 })
    const spread = createState(of(0))
    expect(only(linesIn(of(1), STEP_SECONDS, spread), 'FailedScheduling').map((text) => text.split(' | ')[1])).toEqual([
      '0/2 nodes are available: 1 Insufficient cpu, 1 Insufficient memory. preemption: 0/2 nodes are available: 2 No preemption victims found for incoming pod.',
    ])
  })

  it('AC-3 파드 수 상한이 차면 Too many pods 다', () => {
    const tiny = (min: number) => architectureOf(10, [compute('c', { ...HUNDRED, count: 29, requests: requestsFor(200), autoscale: { ...PODS, interval: 1000, min, max: 100 } })], { max: 1 })
    expect(only(linesIn(tiny(30), STEP_SECONDS, createState(tiny(29))), 'FailedScheduling')[0]).toContain('| 0/1 nodes are available: 1 Too many pods. preemption:')
  })

  it('AC-3 빈 노드에도 들어가지 않는 크기면 뒤 문장이 다르고, 노드를 부르는 줄이 없다', () => {
    const large = (min: number, max = 5) => architectureOf(10, [compute('c', { ...HUNDRED, count: 0, requests: { cpu: 9000, memory: 100 }, autoscale: { ...PODS, method: 'queue', interval: 1000, min, max } })])
    expect(linesIn(large(1), 5, createState(large(0))).filter(({ reason }) => reason !== 'ScalingReplicaSet').map(({ message }) => message)).toEqual([
      '0/1 nodes are available: 1 Insufficient cpu. preemption: 0/1 nodes are available: 1 Preemption is not helpful for scheduling.',
    ])
  })

  it('AC-3 뜬 노드가 하나도 없으면 스케줄러가 노드를 거르기 전에 끝낸 메시지다', () => {
    const none = (min: number) => architectureOf(10, [api(0, { method: 'queue', interval: 1000, min })], { min: 0 })
    expect(only(linesIn(none(1), STEP_SECONDS, createState(none(0))), 'FailedScheduling').map((text) => text.split(' | ')[1])).toEqual(['no nodes available to schedule pods'])
  })

  it('AC-4 FailedScheduling 은 Pending 이 된 걸음에 한 번, 그 뒤로는 뜬 노드의 수가 바뀌었는데도 못 놓은 걸음에만 남는다', () => {
    // 여덟을 더 만들면 노드 둘을 부르는데, 둘째는 노드 최대라 넷이 끝까지 기다린다
    const failed = start(11, { max: 2 }, 60).filter(({ reason }) => reason === 'FailedScheduling')
    expect(failed.map(({ at, pods, message }) => [at, pods?.count, message.slice(0, 41)])).toEqual([
      [0.05, 7, '0/1 nodes are available: 1 Insufficient c'],
      [21, 3, '0/2 nodes are available: 2 Insufficient c'],
    ])
  })

  it('AC-4 뒤에 더 만든 파드는 그것만 한 번 남는다', () => {
    const max = { max: 1 }
    const state = run(architectureOf(50, [api(3, { interval: 1000, min: 6 })], max), 20)
    const failed = linesIn(architectureOf(50, [api(3, { interval: 1000, min: 8 })], max), 10, state).filter(({ reason }) => reason === 'FailedScheduling')
    expect(failed.map(({ pods, object }) => [pods?.count, object])).toEqual([[2, `pod/${pod(7)}`]])
  })

  it('AC-5 Karpenter 는 노드마다 그것을 부른 파드에 Nominated 를, NodeClaim 에 Launched 를 남긴다', () => {
    expect(only(start(9, {}, 1), 'Nominated', 'Launched', 'TriggeredScaleUp', 'NotTriggerScaleUp')).toEqual([
      `1 Normal Nominated pod/${pod(5)} ×4 | Pod should schedule on: nodeclaim/${nodeClaimNameOf('r0', 2)}`,
      `1 Normal Nominated pod/${pod(9)} | Pod should schedule on: nodeclaim/${nodeClaimNameOf('r0', 3)}`,
      `1 Normal Launched nodeclaim/${nodeClaimNameOf('r0', 2)} | Status condition transitioned, Type: Launched, Status: Unknown -> True, Reason: Launched`,
      `1 Normal Launched nodeclaim/${nodeClaimNameOf('r0', 3)} | Status condition transitioned, Type: Launched, Status: Unknown -> True, Reason: Launched`,
    ])
  })

  it('AC-5 이미 뜨는 중인 노드에 놓일 파드는 노드를 부른 것이 아니다', () => {
    expect(only(start(6, {}, 10), 'Nominated')).toHaveLength(1)
  })

  it('AC-5 Cluster Autoscaler 는 부른 파드에 TriggeredScaleUp 을, 노드 최대면 NotTriggerScaleUp 을 남긴다', () => {
    const method = 'clusterAutoscaler'
    expect(only(start(9, { method }, 1), 'Nominated', 'Launched', 'TriggeredScaleUp', 'NotTriggerScaleUp')).toEqual([
      `1 Normal TriggeredScaleUp pod/${pod(5)} ×5 | pod triggered scale-up: [{${nodeGroupNameOf('r0')} 1->3 (max: 10)}]`,
    ])
    expect(only(start(5, { method, max: 1 }, 1), 'Nominated', 'Launched', 'TriggeredScaleUp', 'NotTriggerScaleUp')).toEqual([
      `1 Normal NotTriggerScaleUp pod/${pod(5)} | pod didn't trigger scale-up: 1 max node group size reached`,
    ])
    // 하나라도 부른 때에는 남은 파드의 것을 남기지 않는다
    expect(only(start(9, { method, max: 2 }, 1), 'NotTriggerScaleUp')).toEqual([])
  })

  it('AC-5 Karpenter 의 노드 최대는 줄이 없다', () => {
    expect(only(start(5, { max: 1 }, 5), 'Nominated', 'Launched', 'NotTriggerScaleUp')).toEqual([])
  })

  it('AC-6 노드가 뜨면 NodeReady 가 놓인 파드의 Scheduled 보다 먼저 남는다', () => {
    expect(start(6, {}, 21).filter(({ at }) => at === 21).map(textOf)).toEqual([
      `21 Normal NodeReady node/${NODE_2} | Node ${NODE_2} status is now: NodeReady`,
      `21 Normal Scheduled pod/${pod(5)} ×2 | Successfully assigned default/${pod(5)} to ${NODE_2}`,
    ])
  })

  it('AC-6 노드가 뜨는 시간이 0초이면 부른 걸음에 Launched · NodeReady · Scheduled 가 차례로 남는다', () => {
    const reasons = start(5, { startupTime: 0 }, 1).filter(({ at }) => at === 1).map(({ reason }) => reason)
    expect(reasons).toEqual(['Nominated', 'Launched', 'NodeReady', 'Scheduled'])
  })

  it('AC-6 빈 노드가 지워지면 Karpenter 는 DisruptionTerminating, Cluster Autoscaler 는 ScaleDown 이다', () => {
    const removed = (method: NodeSettings['method']) => linesIn(architectureOf(50, [api(2)], { method }), 3, createState(architectureOf(50, [api(2)], { method, min: 2 })))
    expect(removed('karpenter').map(textOf)).toEqual([`0.05 Normal DisruptionTerminating node/${NODE_2} | Disrupting Node: Empty`])
    expect(removed('clusterAutoscaler').map(textOf)).toEqual([`0.05 Normal ScaleDown node/${NODE_2} | marked the node as toBeDeleted/unschedulable`])
  })

  it('AC-7 컨테이너가 뜨면 Started 이고, 그 뒤 Ready 가 되는 때에는 아무것도 남지 않는다', () => {
    const lines = start(4, {}, 10)
    expect(lines.map(({ at, reason }) => [at, reason])).toEqual([[0.05, 'ScalingReplicaSet'], [0.05, 'Scheduled'], [2.05, 'Started']])
    expect(only(lines, 'Started')).toEqual([`2.05 Normal Started pod/${pod(4)} | Container started`])
  })

  it('AC-7 뜨는 시간이 0초이면 놓인 걸음에 Started 도 남는다', () => {
    expect(start(4, {}, 1, { startupTime: 0 }).map(({ at, reason }) => [at, reason])).toEqual([[0.05, 'ScalingReplicaSet'], [0.05, 'Scheduled'], [0.05, 'Started']])
  })

  it.each([5, 0])('AC-7 파드를 지우면 Terminating 이 되는 걸음에 Killing 이 한 번 남는다(끝나는 시간 %i초)', (terminationTime) => {
    const removing = (max: number) => architectureOf(50, [api(4, { interval: 1000, min: 1, max, terminationTime })])
    expect(linesIn(removing(2), 10, createState(removing(4))).map(textOf)).toEqual([
      `0.05 Normal ScalingReplicaSet deployment/api | Scaled down replica set ${RS} from 4 to 2`,
      `0.05 Normal Killing pod/${pod(3)} ×2 | Stopping container api`,
    ])
  })

  it('AC-7 놓이지 못한 파드는 컨테이너가 없어 Killing 없이 사라진다', () => {
    const removing = (min: number, max: number) => architectureOf(50, [api(3, { interval: 1000, min, max })], { max: 1 })
    const waiting = run(removing(6, 6), 5) // 넷은 놓이고(하나는 뜨는 중) 둘은 기다린다
    expect(linesIn(removing(1, 3), 5, waiting).map(({ reason, object, pods }) => [reason, object, pods?.count])).toEqual([['ScalingReplicaSet', 'deployment/api', undefined], ['Killing', `pod/${pod(4)}`, 1]])
  })

  it('AC-7 뜨기 전에 지운 파드는 같이 놓인 파드가 떠도 Started 가 없다', () => {
    const settings = (min: number, max: number) => architectureOf(50, [api(2, { interval: 1000, min, max })])
    const starting = run(settings(4, 4), 5, createState(settings(2, 2)))
    expect(linesIn(settings(1, 3), 5, starting).map(({ reason, object, pods }) => [reason, object, pods?.count])).toEqual([
      ['ScalingReplicaSet', 'deployment/api', undefined],
      ['Killing', `pod/${pod(4)}`, 1],
      ['Started', `pod/${pod(3)}`, 1],
    ])
  })

  it('AC-8 한 파드의 Scheduled · Started · Killing 은 이름이 같다', () => {
    const grown = architectureOf(50, [api(3, { interval: 1000, min: 4 })])
    const before = createState(architectureOf(50, [api(3, { interval: 1000, min: 3 })]))
    const lines = [...linesIn(grown, 5, before), ...linesIn(architectureOf(50, [api(3, { interval: 1000, min: 1, max: 3 })]), 1, run(grown, 100, before))]
    expect(lines.filter(({ pods }) => pods !== null).map(({ reason, object }) => [reason, object])).toEqual([['Scheduled', `pod/${pod(4)}`], ['Started', `pod/${pod(4)}`], ['Killing', `pod/${pod(4)}`]])
  })

  it('AC-8 지운 뒤 다시 만든 파드는 새 이름이다', () => {
    const settings = (min: number, max: number) => architectureOf(50, [api(4, { interval: 1000, min, max, terminationTime: 0 })])
    const removed = run(settings(1, 3), 1, createState(settings(4, 4)))
    expect(only(linesIn(settings(4, 4), STEP_SECONDS, removed), 'Scheduled')).toEqual([`0.1 Normal Scheduled pod/${pod(5)} | Successfully assigned default/${pod(5)} to ${NODE_1}`])
  })

  it('AC-9 같은 걸음의 같은 reason 은 파드의 이름만 다르면 한 줄이고, 놓인 노드나 Deployment 가 다르면 따로다', () => {
    const two = (min: number) => architectureOf(50, [api(1, { interval: 1000, min }), { ...compute('w', { ...HUNDRED, count: 1, autoscale: { ...PODS, interval: 1000, min } }), name: 'worker' }], { min: 2 })
    const scheduled = linesIn(two(4), STEP_SECONDS, createState(two(1))).filter(({ reason }) => reason === 'Scheduled')
    expect(scheduled.map(({ subject, pods, message }) => [subject.type === 'deployment' && subject.id, pods?.count, message.split(' to ')[1]])).toEqual([['c', 2, NODE_1], ['c', 1, NODE_2], ['w', 3, NODE_2]])
    const [first] = scheduled
    // 묶인 이름은 들고 있고, 줄의 것은 첫 파드다
    const names = first.pods === null ? [] : podNamesOf(first.pods, 10)
    expect(names).toEqual([pod(3), pod(4)])
    expect(first.object).toBe(`pod/${names[0]}`)
    expect(first.message).toContain(`default/${names[0]} `)
  })

  it('AC-9 사이에 다른 파드가 끼어 번호가 이어지지 않아도 한 줄이고, 파드가 아주 많아도 이름을 펴 두지 않는다', () => {
    const started = (first: number, count: number): Happening => ({ type: 'started', deployment: 'c', version: 1, pods: [{ first, count }] })
    const [line, ...others] = linesOf(architectureOf(50, [api(1)]), 'r0', [started(9, 1), started(3, 1), started(20, 1e12)])
    expect(others).toEqual([])
    expect(line.pods).toMatchObject({ count: 1e12 + 2, runs: [{ first: 3, count: 1 }, { first: 9, count: 1 }, { first: 20, count: 1e12 }] })
    expect(line.pods && podNamesOf(line.pods, 3)).toEqual([pod(3), pod(9), pod(20)])
  })

  it('처음부터 있던 파드와 노드는 줄이 없고, 자리 없는 것이 있어도 걸음이 지난다고 남지 않는다', () => {
    expect(linesIn(architectureOf(50, [api(9, { interval: 1000 })], { max: 1 }), 5)).toEqual([])
  })

  it('설정을 바꿔 처음 상태로 맞춘 Deployment 는 줄이 없다: 개수, 요청량, 인스턴스 종류', () => {
    const before = run(architectureOf(50, [api(3, { interval: 1000 })]), 10)
    const fresh = (change: Architecture) => linesIn(change, STEP_SECONDS, before).map(({ reason }) => reason)
    expect(fresh(architectureOf(50, [api(9, { interval: 1000 })], { max: 2 }))).toEqual([])
    expect(fresh(architectureOf(50, [compute('c', { ...HUNDRED, count: 3, requests: requestsFor(1), autoscale: { ...PODS, interval: 1000 } })], { max: 2 }))).toEqual([])
    expect(fresh(architectureOf(50, [api(3, { interval: 1000 })], { instanceType: 'r7g.large' }))).toEqual([])
  })

  it('AC-8 인스턴스 종류를 바꿔 처음 상태로 맞춘 뒤에 만든 파드도 앞의 파드와 이름이 겹치지 않는다', () => {
    const xlarge = (min: number) => architectureOf(50, [api(3, { interval: 1000, min })], { instanceType: 'm7g.xlarge' })
    const changed = run(xlarge(3), 1, run(architectureOf(50, [api(3, { interval: 1000 })]), 1))
    expect(only(linesIn(xlarge(4), STEP_SECONDS, changed), 'Scheduled')[0]).toContain(`pod/${pod(7)} `)
  })

  it('노드 최대를 낮춰 자리를 잃은 파드는 새 파드로 다시 기다린다', () => {
    const before = createState(architectureOf(50, [api(6, { interval: 1000 })]))
    expect(linesIn(architectureOf(50, [api(6, { interval: 1000 })], { max: 1 }), STEP_SECONDS, before).map(textOf)).toEqual([
      `0.05 Warning FailedScheduling pod/${pod(7)} ×2 | 0/1 nodes are available: 1 Insufficient cpu. preemption: 0/1 nodes are available: 1 No preemption victims found for incoming pod.`,
    ])
  })

  it('장애로 멈춘 리전은 줄이 없고, 끝나면 멈춘 만큼 늦게 이어진다. 시각은 화면의 지난 시간이다', () => {
    const outage = { start: 5, length: 30 }
    const of = (min: number) => architectureOf(50, [api(3, { interval: 1000, min })], {}, outage)
    // 1초에 부른 노드는 멈추지 않으면 21초에 뜬다
    const lines = linesIn(of(6), 60, createState(of(3)))
    expect(lines.filter(({ at }) => at >= 5 && at < 35)).toEqual([])
    expect(lines.filter(({ reason }) => reason === 'NodeReady').map(({ at }) => at)).toEqual([51])
    // 멈추기 바로 앞 걸음의 일이 멈춘 걸음마다 다시 나오지 않는다
    const late = (min: number) => architectureOf(50, [api(3, { interval: 1000, min, startupTime: 4.9 })], {}, outage)
    expect(linesIn(late(4), 40, createState(late(3))).filter(({ reason }) => reason === 'Started').map(({ at }) => at)).toEqual([4.95])
  })

  it('요소의 이름을 바꾸면 그 뒤의 줄부터 새 이름이다', () => {
    const before = createState(architectureOf(50, [api(3, { interval: 1000, min: 3 })]))
    const renamed = architectureOf(50, [api(3, { interval: 1000, min: 4 }, 'Web 서버')])
    expect([...deploymentNamesIn(renamed, 'r0').values()]).toEqual(['web'])
    expect(linesIn(renamed, STEP_SECONDS, before).map(({ object }) => object)).toEqual(['deployment/web', `pod/${podNameOf(replicaSetNameOf('web', 'c', 1), 'c', 4)}`])
  })
})

describe('SPEC-024 롤링 배포 — 남는 줄', () => {
  const NEW_RS = replicaSetNameOf('api', 'c', 2)
  const rolling = (count: number, maxUnavailable = 25) => {
    const element = api(count, { enabled: false })
    if (element.kind !== 'compute') throw new Error('컴퓨트가 아니다')
    return architectureOf(0, [{ ...element, settings: { ...element.settings, rollout: { enabled: true, start: 5, maxSurge: 25, maxUnavailable } } }])
  }

  it('AC-18 배포가 늘리고 줄인 것이 새 ReplicaSet 과 옛 ReplicaSet 의 이름으로 번갈아 남는다', () => {
    const lines = linesIn(rolling(8), 40)
    expect(only(lines, 'ScalingReplicaSet').slice(0, 3)).toEqual([
      `5 Normal ScalingReplicaSet deployment/api | Scaled up replica set ${NEW_RS} from 0 to 2`,
      `5.05 Normal ScalingReplicaSet deployment/api | Scaled down replica set ${RS} from 8 to 6`,
      `5.1 Normal ScalingReplicaSet deployment/api | Scaled up replica set ${NEW_RS} from 2 to 4`,
    ])
    expect(only(lines, 'ScalingReplicaSet').at(-1)).toContain(`Scaled down replica set ${RS} from 2 to 0`)
    expect(NEW_RS).toMatch(/^api-[456789bcdf]{1,10}$/)
    expect(NEW_RS).not.toBe(RS)
  })

  it('AC-18 새 버전의 파드는 새 ReplicaSet 의 이름을, 지워지는 파드는 옛 ReplicaSet 의 이름을 딴다', () => {
    const named = (reason: EventReason) => linesIn(rolling(8), 40).filter((line) => line.reason === reason).map(({ pods }) => pods?.replicaSet)
    expect(new Set(named('Started'))).toEqual(new Set([NEW_RS]))
    expect(new Set(named('Killing'))).toEqual(new Set([RS]))
  })

  it('같은 걸음에 같은 까닭으로 놓이지 못한 두 버전의 파드는 저마다 한 줄이다', () => {
    const waiting = (version: number, first: number): Happening => ({ type: 'notPlaced', deployment: 'c', version, pods: [{ first, count: 2 }], upNodes: 1, shortage: { cpu: 1, memory: 0, pods: 0 }, tooLarge: false })
    const lines = linesOf(rolling(8), 'r0', [waiting(1, 7), waiting(2, 9)])
    expect(lines.map(({ pods }) => [pods?.replicaSet, pods?.count])).toEqual([[RS, 2], [NEW_RS, 2]])
  })
})
