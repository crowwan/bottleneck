import { clusterDataOf, type Workload } from '../cluster/clusterView'
import type { ClusterData } from '../cluster/clusterData'
import type { PodRequests } from '../sim/architecture'
import type { ClusterResult } from '../sim/cluster'
import { exampleById } from '../sim/examples'
import { isDeployment } from '../sim/products'
import { readResult } from '../sim/step'
import { ONE_SECOND, run } from '../sim/testing'

// 안쪽 그림의 견본(SPEC-017). 클러스터의 모습을 적거나 돌려서 만들고, 그릴 값은 앱과 같은 함수(clusterDataOf)가 만든다
export type InsideSample = { readonly caption: string; readonly data: ClusterData; readonly utilizations: ReadonlyMap<string, number> }

const API = 'api'
const WORKER = 'worker'
const REQUESTS: Readonly<Record<string, PodRequests>> = { [API]: { cpu: 450, memory: 1024 }, [WORKER]: { cpu: 250, memory: 2048 } }
const SMALL: PodRequests = { cpu: 180, memory: 512 } // m7g.large 에 열까지
const TINY: PodRequests = { cpu: 90, memory: 256 } // m7g.large 에 스물하나까지

function workloadOf(name: string, requests = REQUESTS[name]): Workload {
  return { id: name, name, down: false, requests }
}

// 노드마다 놓인 파드의 이름으로 클러스터를 적는다. 진하게 그릴 것(고른 것)은 api 다
function clusterOf(nodes: ReadonlyArray<readonly string[]>, workloads: readonly Workload[], pending = 0): ClusterData {
  const requestsOf = new Map(workloads.map(({ id, requests }) => [id, requests]))
  const usedBy = (pods: readonly string[], of: keyof PodRequests) => pods.reduce((total, pod) => total + (requestsOf.get(pod)?.[of] ?? 0), 0)
  const cluster: ClusterResult = {
    instanceType: 'm7g.large',
    nodes: nodes.map((pods, index) => ({
      number: index + 1,
      up: true,
      upAt: 0,
      used: { cpu: usedBy(pods, 'cpu'), memory: usedBy(pods, 'memory') },
      pods: pods.map((deployment) => ({ deployment, phase: 'running' })),
    })),
    pending: pending > 0 ? [{ deployment: API, count: pending }] : [],
  }
  return clusterDataOf(cluster, workloads, API, null)
}

function repeat<T>(count: number, value: T): T[] {
  return Array.from({ length: count }, () => value)
}

// 예시를 180초까지 돌린 모습: 셋째 노드가 뜨고 늘어난 api 넷이 그 위에 있다
function sharedNodes(): InsideSample {
  const { name, architecture } = exampleById('sharedNodes')
  const { elements, cluster } = readResult(run(architecture, 180 * ONE_SECOND))
  if (cluster === null) throw new Error('예시에 클러스터가 없다')
  const deployments = architecture.elements.filter(isDeployment)
  const workloads = deployments.map(({ id, name, settings: { requests } }): Workload => ({ id, name, down: false, requests }))
  return {
    caption: `예시 "${name}"의 3분: api 를 골라 worker 가 옅다`,
    data: clusterDataOf(cluster, workloads, API, null),
    utilizations: new Map(deployments.map(({ id, name }) => [name, elements.get(id)?.utilization ?? 0])),
  }
}

export const SMALL_SAMPLE: InsideSample = {
  caption: '노드 셋 · 파드 아홉: api 83%, worker 33%',
  data: clusterOf(repeat(3, [API, API, WORKER]), [workloadOf(API), workloadOf(WORKER)]),
  utilizations: new Map([[API, 0.83], [WORKER, 0.33]]),
}

export const SHARED_SAMPLE: InsideSample = sharedNodes()

export const LARGE_SAMPLE: InsideSample = {
  caption: '노드 서른 · 파드 삼백',
  data: clusterOf(repeat(30, [...repeat(7, API), ...repeat(3, WORKER)]), [workloadOf(API, SMALL), workloadOf(WORKER, SMALL)]),
  utilizations: new Map([[API, 0.72], [WORKER, 0.4]]),
}

export const OVER_SAMPLE: InsideSample = {
  caption: '그리는 끝을 넘음: 파드 스물인 노드, 노드 마흔, 자리 없는 파드 열둘',
  data: clusterOf([repeat(20, API), ...repeat(39, [API, API, WORKER, WORKER])], [workloadOf(API, TINY), workloadOf(WORKER, TINY)], 12),
  utilizations: new Map([[API, 1], [WORKER, 0.55]]),
}
