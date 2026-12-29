// 걸음에 일어난 일(src/sim/happenings.ts) → Events 의 줄 (SPEC-023 "남는 줄" · "묶기"의 앞의 것). 순수 함수
// reason · type · 오브젝트 · 메시지는 쿠버네티스가 남기는 글자 그대로라 언어를 타지 않는다. 사전(src/language)에 넣지 않는다
// 근거는 docs/ideas/pod-lifecycle.md 4절
import type { Architecture, RegionCode } from '../sim/architecture'
import type { Happening, PodRun } from '../sim/happenings'
import { deploymentNamesIn, kubeNameOf, kubeNodeNameOf, nodeClaimNameOf, nodeGroupNameOf, podNameOf, replicaSetNameOf } from './names'

export type EventReason =
  | 'SuccessfulRescale'
  | 'KEDAScaleTargetActivated'
  | 'KEDAScaleTargetDeactivated'
  | 'ScalingReplicaSet'
  | 'Scheduled'
  | 'FailedScheduling'
  | 'Nominated'
  | 'TriggeredScaleUp'
  | 'NotTriggerScaleUp'
  | 'Started'
  | 'Killing'
  | 'Launched'
  | 'NodeReady'
  | 'DisruptionTerminating'
  | 'ScaleDown'

// 어느 카드의 줄인가. 클러스터의 카드에는 모두 있다
export type EventSubject = { readonly type: 'deployment'; readonly id: string } | { readonly type: 'node'; readonly number: number }

// 한 줄로 묶인 파드. 수에 위 끝이 없어 이름 대신 번호를 든다. 이름은 podNamesOf
export type EventPods = {
  readonly count: number // 1 이면 묶이지 않은 것이다. 2 부터 "×2"
  readonly runs: readonly PodRun[]
  readonly replicaSet: string
  readonly deployment: string // 요소 id
}

// 한 걸음에 생긴 줄. 시각과 되풀이는 저장소(eventsStore.ts)가 붙인다
export type StepLine = {
  readonly subject: EventSubject
  readonly type: 'Normal' | 'Warning'
  readonly reason: EventReason
  readonly object: string // "pod/api-…". 묶었으면 첫 파드
  readonly message: string // 묶었으면 첫 파드의 것
  readonly pods: EventPods | null // 파드의 줄이 아니면 null
  readonly happening: Happening // 이 줄이 된 일. 풀이가 값(수 · 노드 · 까닭)을 여기서 읽는다. 묶었으면 첫 것이라 파드는 pods 를 본다
}

// 묶인 파드의 이름, 만든 차례. 앞의 limit 개까지
export function podNamesOf({ runs, replicaSet, deployment }: EventPods, limit: number): string[] {
  const names: string[] = []
  for (const { first, count } of runs) {
    for (let index = 0; index < count && names.length < limit; index += 1) names.push(podNameOf(replicaSet, deployment, first + index))
  }
  return names
}

// 한 리전의 한 걸음에 일어난 일 → 줄, 일어난 차례. 같은 reason 이고 같은 ReplicaSet 의 파드의 이름만 다른 것은 한 줄이다
export function linesOf(architecture: Architecture, regionId: string, happenings: readonly Happening[]): StepLine[] {
  const code = architecture.regions.find(({ id }) => id === regionId)?.code
  if (code === undefined) throw new Error(`문서에 없는 리전의 일이다: ${regionId}`)
  const context: Context = { architecture, regionId, code, names: deploymentNamesIn(architecture, regionId) }
  const lines = new Map<string, StepLine>()
  for (const happening of happenings) {
    for (const draft of draftsOf(happening, context)) {
      const key = keyOf(draft)
      lines.set(key, lineOf(draft, happening, lines.get(key)))
    }
  }
  return [...lines.values()]
}

type Context = {
  readonly architecture: Architecture
  readonly regionId: string
  readonly code: RegionCode
  readonly names: ReadonlyMap<string, string>
}

type Head = Pick<StepLine, 'subject' | 'reason'> & { readonly type?: 'Warning' }
type ObjectDraft = Head & { readonly object: string; readonly message: string }
type PodDraft = Head & { readonly pods: readonly PodRun[]; readonly replicaSet: string; readonly deployment: string; readonly message: (pod: string) => string }
type Draft = ObjectDraft | PodDraft

function keyOf(draft: Draft): string {
  return 'pods' in draft ? [draft.reason, draft.replicaSet, draft.message('')].join('\n') : [draft.reason, draft.object, draft.message].join('\n')
}

// before: 이 걸음에 이미 있는, 이것과 묶일 줄
function lineOf(draft: Draft, happening: Happening, before: StepLine | undefined): StepLine {
  const { subject, reason, type = 'Normal' } = draft
  if (!('pods' in draft)) return { subject, type, reason, object: draft.object, message: draft.message, pods: null, happening }
  const { deployment, replicaSet } = draft
  const runs = joinRuns([...(before?.pods?.runs ?? []), ...draft.pods])
  const pods = { count: runs.reduce((total, { count }) => total + count, 0), runs, replicaSet, deployment }
  const [name] = podNamesOf(pods, 1)
  return { subject, type, reason, object: `pod/${name}`, message: draft.message(name), pods, happening: before?.happening ?? happening }
}

// 번호 차례로 늘어놓고 이어진 것은 합친다
function joinRuns(runs: readonly PodRun[]): PodRun[] {
  const joined: PodRun[] = []
  for (const run of [...runs].sort((a, b) => a.first - b.first)) {
    const last = joined.at(-1)
    if (last !== undefined && last.first + last.count === run.first) joined[joined.length - 1] = { first: last.first, count: last.count + run.count }
    else joined.push(run)
  }
  return joined
}

// 일 하나가 남기는 줄. 남기지 않는 일도 있다(표에 없는 것: Cluster Autoscaler 의 인스턴스 띄우기, Karpenter 의 노드 최대)
function draftsOf(happening: Happening, context: Context): Draft[] {
  const { regionId, code } = context
  switch (happening.type) {
    case 'rescaled':
      return [rescaleDraft(happening, context)]
    case 'replicasChanged': {
      const { deployment, version, from, to } = happening
      const name = nameOf(context, deployment)
      return [
        {
          subject: { type: 'deployment', id: deployment },
          reason: 'ScalingReplicaSet',
          object: `deployment/${name}`,
          message: `Scaled ${to > from ? 'up' : 'down'} replica set ${replicaSetNameOf(name, deployment, version)} from ${from} to ${to}`,
        },
      ]
    }
    case 'placed':
      return [podDraft('Scheduled', happening, context, (pod) => `Successfully assigned default/${pod} to ${kubeNodeNameOf(code, happening.node)}`)]
    case 'notPlaced':
      return [{ ...podDraft('FailedScheduling', happening, context, () => notPlacedText(happening)), type: 'Warning' }]
    case 'started':
      return [podDraft('Started', happening, context, () => 'Container started')]
    case 'killed':
      return [podDraft('Killing', happening, context, () => `Stopping container ${nameOf(context, happening.deployment)}`)]
    case 'nodeCalled': {
      const { node, method, from, to, max } = happening
      return method === 'karpenter'
        ? [podDraft('Nominated', happening, context, () => `Pod should schedule on: nodeclaim/${nodeClaimNameOf(regionId, node)}`)]
        : [podDraft('TriggeredScaleUp', happening, context, () => `pod triggered scale-up: [{${nodeGroupNameOf(regionId)} ${from}->${to} (max: ${max})}]`)]
    }
    case 'nodeCapped':
      return happening.method === 'karpenter' ? [] : [podDraft('NotTriggerScaleUp', happening, context, () => "pod didn't trigger scale-up: 1 max node group size reached")]
    case 'nodeLaunched':
      if (happening.method !== 'karpenter') return []
      return [
        {
          subject: { type: 'node', number: happening.node },
          reason: 'Launched',
          object: `nodeclaim/${nodeClaimNameOf(regionId, happening.node)}`,
          message: 'Status condition transitioned, Type: Launched, Status: Unknown -> True, Reason: Launched',
        },
      ]
    case 'nodeReady':
      return [nodeDraft('NodeReady', happening.node, code, `Node ${kubeNodeNameOf(code, happening.node)} status is now: NodeReady`)]
    case 'nodeRemoved':
      return [
        happening.method === 'karpenter'
          ? nodeDraft('DisruptionTerminating', happening.node, code, 'Disrupting Node: Empty')
          : nodeDraft('ScaleDown', happening.node, code, 'marked the node as toBeDeleted/unschedulable'),
      ]
  }
}

function nameOf({ names }: Context, deployment: string): string {
  const name = names.get(deployment)
  if (name === undefined) throw new Error(`문서에 없는 Deployment 의 일이다: ${deployment}`)
  return name
}

function podDraft(reason: EventReason, { deployment, version, pods }: { readonly deployment: string; readonly version: number; readonly pods: readonly PodRun[] }, context: Context, message: (pod: string) => string): PodDraft {
  return { subject: { type: 'deployment', id: deployment }, reason, pods, deployment, replicaSet: replicaSetNameOf(nameOf(context, deployment), deployment, version), message }
}

function nodeDraft(reason: EventReason, node: number, code: RegionCode, message: string): ObjectDraft {
  return { subject: { type: 'node', number: node }, reason, object: `node/${kubeNodeNameOf(code, node)}`, message }
}

// 사용률 기준은 HPA 가 한다. 큐 기준은 0 에서 깨우고 0 으로 재우는 것을 KEDA 가, 1 이상에서 바꾸는 것을 KEDA 가 만든 HPA 가 한다
function rescaleDraft({ deployment, method, from, to }: Extract<Happening, { type: 'rescaled' }>, context: Context): ObjectDraft {
  const name = nameOf(context, deployment)
  const subject = { type: 'deployment', id: deployment } as const
  const isQueue = method === 'queue'
  const metric = `s0-aws-sqs-${queueNameOf(context.architecture, deployment) ?? name}`
  if (isQueue && from === 0) {
    return { subject, reason: 'KEDAScaleTargetActivated', object: `scaledobject/${name}`, message: `Scaled apps/v1.Deployment default/${name} from ${from} to ${to}, triggered by ${metric}` }
  }
  if (isQueue && to === 0) {
    return { subject, reason: 'KEDAScaleTargetDeactivated', object: `scaledobject/${name}`, message: `Deactivated apps/v1.Deployment default/${name} from ${from} to ${to}` }
  }
  const selector = `&LabelSelector{MatchLabels:map[string]string{scaledobject.keda.sh/name: ${name},},MatchExpressions:[]LabelSelectorRequirement{},}`
  const above = isQueue ? `external metric ${metric}(${selector}) above target` : 'cpu resource utilization (percentage of request) above target'
  return {
    subject,
    reason: 'SuccessfulRescale',
    object: `horizontalpodautoscaler/${isQueue ? `keda-hpa-${name}` : name}`,
    message: `New size: ${to}; reason: ${to > from ? above : 'All metrics below target'}`,
  }
}

// 그 Deployment 가 꺼내 오는 큐의 이름. 여럿이면 먼저 이은 것
function queueNameOf({ elements, connections }: Architecture, deployment: string): string | null {
  const queues = new Map(elements.flatMap(({ id, kind, name }) => (kind === 'queue' ? [[id, name] as const] : [])))
  const connection = connections.find(({ from, to }) => to === deployment && queues.has(from))
  const name = connection && queues.get(connection.from)
  return name === undefined ? null : kubeNameOf(name)
}

function notPlacedText({ upNodes, shortage, tooLarge }: Extract<Happening, { type: 'notPlaced' }>): string {
  // 등록된 노드가 하나도 없으면 스케줄러가 노드를 거르기 전에 끝낸다(scheduler.go 의 ErrNoNodesAvailable)
  if (upNodes === 0) return 'no nodes available to schedule pods'
  const counts = [[shortage.cpu, 'Insufficient cpu'], [shortage.memory, 'Insufficient memory'], [shortage.pods, 'Too many pods']] as const
  const reasons = counts.flatMap(([count, text]) => (count > 0 ? [`${count} ${text}`] : [])).sort() // 글자 차례다: "10 …" 이 "2 …" 앞이다
  const preemption = tooLarge ? 'Preemption is not helpful for scheduling.' : 'No preemption victims found for incoming pod.'
  return `0/${upNodes} nodes are available: ${reasons.join(', ')}. preemption: 0/${upNodes} nodes are available: ${upNodes} ${preemption}`
}
