// 걸음마다의 결과를 견줄 글자로 적는다(SPEC-012 AC-8·26·27). 고치기 전의 계산으로 뽑은 기록(v5Runs.ts)과 지금의 계산이 같은 함수를 쓴다
// 요소가 늘거나 준 결과의 모양에 기대지 않게, 파드·노드의 모습(ClusterResult 의 nodes·pending)과 요소의 값만 읽는다
import type { Architecture } from '../sim/architecture'
import type { ClusterResult, PodResult } from '../sim/cluster'
import { isDeployment } from '../sim/products'
import { createState, readResult, step, type SimResult } from '../sim/step'
import { clusterOf, elementOf, ONE_SECOND } from '../sim/testing'

export type ClusterRun = {
  readonly seconds: number
  // 바뀐 걸음과 그때의 [걸음, 클러스터의 모습, Deployment 마다의 상태]. 적히지 않은 걸음은 앞의 것 그대로다
  readonly changes: ReadonlyArray<readonly [step: number, cluster: string, statuses: string]>
  // 요소마다 모든 걸음의 [나가는 양의 합, 대기열의 합]
  readonly totals: Readonly<Record<string, readonly [number, number]>>
}

export function recordRun(architecture: Architecture, seconds: number): ClusterRun {
  const ids = architecture.elements.filter(isDeployment).map(({ id }) => id)
  const changes: Array<readonly [number, string, string]> = []
  const totals = new Map<string, [number, number]>(architecture.elements.map(({ id }) => [id, [0, 0]]))
  let state = createState(architecture)
  for (let index = 0; index <= seconds * ONE_SECOND; index += 1) {
    if (index > 0) state = step(architecture, state)
    const result = readResult(state)
    for (const [id, total] of totals) {
      total[0] += elementOf(result, id).outgoing
      total[1] += elementOf(result, id).queue
    }
    const cluster = clusterText(clusterOf(result))
    const statuses = ids.map((id) => statusText(result, id)).join(' ')
    const last = changes.at(-1)
    if (last === undefined || last[1] !== cluster || last[2] !== statuses) changes.push([index, cluster, statuses])
  }
  return { seconds, changes, totals: Object.fromEntries(totals) }
}

// "1:api4 2:api1,worker3+ 3~75: | api2": 노드 번호(뜨는 중이면 ~뜰 시각), 놓인 차례의 파드(뜨는 중이면 +), 자리 없는 파드
function clusterText({ nodes, pending }: ClusterResult): string {
  return [
    ...nodes.map(({ number, up, upAt, pods }) => `${number}${up ? '' : `~${upAt.toFixed(2)}`}:${podsText(pods)}`),
    '|',
    ...pending.map(({ deployment, count }) => `${deployment}${count}`),
  ].join(' ')
}

function podsText(pods: readonly PodResult[]): string {
  const groups: { deployment: string; phase: string; count: number }[] = []
  for (const { deployment, phase } of pods) {
    const last = groups.at(-1)
    if (last?.deployment === deployment && last.phase === phase) last.count += 1
    else groups.push({ deployment, phase, count: 1 })
  }
  return groups.map(({ deployment, phase, count }) => `${deployment}${count}${phase === 'running' ? '' : '+'}`).join(',')
}

// "api:down+": 상태, 늘어날 것이 남아 있으면 +
function statusText(result: SimResult, id: string): string {
  const { status, canGrow } = elementOf(result, id)
  return `${id}:${status}${canGrow ? '+' : ''}`
}

// 발생원마다 모든 걸음의 [응답 시간의 합, 오류율의 합](SPEC-018 AC-1). 리전 사이의 지연은 양이 아니라 여기에 먼저 나타난다
export type SourceTotals = Readonly<Record<string, readonly [number, number]>>

export function recordSources(architecture: Architecture, seconds: number): SourceTotals {
  const totals = new Map<string, [number, number]>()
  let state = createState(architecture)
  for (let index = 1; index <= seconds * ONE_SECOND; index += 1) {
    state = step(architecture, state)
    for (const [id, { responseTime, errorRate }] of readResult(state).sources) {
      const [time, errors] = totals.get(id) ?? [0, 0]
      totals.set(id, [time + responseTime, errors + errorRate])
    }
  }
  return Object.fromEntries(totals)
}
