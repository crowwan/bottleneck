# 파드의 상태 · 이벤트 · 롤링 업데이트 — 사실 확인

- 조사한 날짜: 2026-12-29
- 본 버전: Kubernetes `v1.38.0`(소스) · Karpenter `v1.16.0` · Cluster Autoscaler `1.37`(핵심 코드는 `kubernetes-sigs/cluster-autoscaler` 의 `v0.0.0-k8s.v1.37.1`) · AWS Load Balancer Controller 문서 `main`
- 메시지는 소스의 포맷 문자열을 그대로 옮겼다. `%s` · `%d` · `%v` · `%q`(따옴표를 붙인 글자)는 값이 들어가는 자리다.
- 공식 문서는 조사한 날의 최신판을 봤다. 표의 "예"는 포맷에 일반적인 이름을 넣어 만든 것이고, 실제 클러스터에서 찍은 출력이 아니다.
- EKS 는 클러스터의 버전이 최신보다 뒤일 수 있다. 버전마다 글자가 다른 것은 4-1 에 모았다.

## 1. 파드의 상태

### STATUS 열

STATUS 는 `phase` 가 아니라 여러 필드를 차례로 덮어써서 만든 표시용 글자다. `phase` 의 값은 `Pending` · `Running` · `Succeeded` · `Failed` · `Unknown` 다섯뿐이다.

정하는 차례(뒤의 것이 앞의 것을 덮는다):

1. `status.phase`
2. `status.reason` 이 있으면 그 값
3. 초기화 컨테이너가 끝나지 않았으면 `Init:…`
4. 컨테이너의 `state.waiting.reason`, 또는 `state.terminated.reason`(없으면 `Signal:%d` / `ExitCode:%d`). 컨테이너가 여럿이면 목록의 앞쪽 것이 이긴다
5. `metadata.deletionTimestamp` 가 있고 phase 가 끝난 상태(`Succeeded` · `Failed`)가 아니면 `Terminating`

| 보이는 글자 | 나오는 곳 | 뜻 |
|---|---|---|
| `Pending` | phase | 아직 노드에 배치되지 않음(컨테이너 상태가 없어 phase 가 그대로 보인다) |
| `ContainerCreating` | 컨테이너의 `waiting.reason` | 노드에 배치됐고 컨테이너는 아직 없음. **phase 는 여전히 `Pending`**. 이미지를 받는 시간이 여기 들어간다 |
| `PodInitializing` | 컨테이너의 `waiting.reason` | 초기화 컨테이너가 있는 파드에서 위 자리의 기본값 |
| `Init:0/1` 등 | 초기화 컨테이너의 상태 | `Init:%d/%d` |
| `Running` | phase | 컨테이너가 돌고 있음. **준비됐다는 뜻은 아니다**(`0/1 Running` 이 있을 수 있다) |
| `CrashLoopBackOff` | 컨테이너의 `waiting.reason` | 다시 띄우기를 기다리는 중. phase 는 `Running` 일 수 있다 |
| `ErrImagePull` · `ImagePullBackOff` | 컨테이너의 `waiting.reason` | 이미지를 받지 못함 / 다시 받기를 기다리는 중 |
| `Error` · `OOMKilled` · `Completed` | 컨테이너의 `terminated.reason` | 컨테이너가 끝남 |
| `Terminating` | `deletionTimestamp` | 지우는 중. phase 의 값이 아니다 |
| `Unknown` | `deletionTimestamp` + `status.reason` 이 `NodeLost` | 노드와 연락이 끊긴 채 지우는 중 |

출처:
- STATUS 를 만드는 함수 `printPod`: https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/printers/internalversion/printers.go
- 기본 대기 이유 `ContainerCreating` · `PodInitializing`: https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/kubelet_pods.go
- phase 의 뜻, STATUS 와 phase 의 구별: https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-phase

### READY 열

- 모양은 `준비된 컨테이너 수/전체 컨테이너 수`. 준비된 수는 `ready` 가 참이고 `state.running` 인 컨테이너만 센다. 사이드카(다시 띄우는 초기화 컨테이너)도 전체 수에 든다.
- `0/1` → `1/1` 은 readinessProbe 가 성공했을 때 바뀐다. readinessProbe 가 없으면 컨테이너가 돌기 시작한 때 바뀐다.
- readiness gate 는 이 열의 수에 들어가지 않는다. 그래서 `1/1` 인데 파드의 `Ready` 조건은 거짓일 수 있다(5절의 ALB 게이트가 그런 경우). `kubectl get pods -o wide` 에는 `READINESS GATES` 열이 따로 있다.

출처: 위 `printPod` · https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/prober/prober_manager.go

### Service 의 엔드포인트(EndpointSlice)

| 파드 | `ready` | `serving` | `terminating` | 요청이 가는가 |
|---|---|---|---|---|
| 준비됨 | `true` | `true` | `false` | 간다 |
| 준비되지 않음 | `false` | `false` | `false` | 안 간다 |
| Terminating, 아직 준비된 상태 | `false` | `true` | `true` | 보통은 안 간다. 쓸 수 있는 엔드포인트가 **모두** terminating 이면 갈 수 있다 |
| Terminating, 준비되지 않음 | `false` | `false` | `true` | 안 간다 |

- 소스의 식: `serving = 파드의 Ready 조건`, `terminating = deletionTimestamp != nil`, `ready = publishNotReadyAddresses || (serving && !terminating)`.
- Terminating 인 파드의 엔드포인트는 바로 지워지지 않고 `terminating` 표시를 달고 남는다.
- 엔드포인트를 고치는 일은 kubelet 이 컨테이너를 끄기 시작하는 일과 **동시에** 벌어진다. 그래서 TERM 을 받은 뒤에도 잠깐 새 요청이 올 수 있고, EKS 모범 사례는 `preStop` 으로 TERM 을 늦추라고 권한다.

출처:
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/staging/src/k8s.io/endpointslice/utils.go
- https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/#conditions
- https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/
- https://docs.aws.amazon.com/eks/latest/best-practices/load-balancing.html

## 2. 기본값

| 필드 | 기본값 | 덧붙임 |
|---|---|---|
| `terminationGracePeriodSeconds` | 30초 | 지나면 `SIGKILL`. `preStop` 이 그때까지 돌고 있으면 2초를 한 번 더 준다 |
| readinessProbe `initialDelaySeconds` | 0초 | 소스에서 따로 채우지 않는다(정수의 기본값 0) |
| readinessProbe `periodSeconds` | 10초 | 준비되기 전에는 이 간격 밖에서도 확인할 수 있다(더 빨리 준비되게) |
| readinessProbe `timeoutSeconds` | 1초 | |
| readinessProbe `failureThreshold` | 3 | 준비됨 → 준비 안 됨으로 바뀌는 데 필요한 연속 실패 수 |
| readinessProbe `successThreshold` | 1 | |
| readinessProbe 없음 | 늘 성공으로 본다 | 컨테이너가 돌면 바로 준비됨. startupProbe 가 있으면 그것이 성공한 뒤 |
| readinessProbe 있음, 첫 확인 전 | 실패로 본다 | 처음은 반드시 `0/1` |
| `maxSurge` | 25% | 퍼센트는 **올림** |
| `maxUnavailable` | 25% | 퍼센트는 **내림** |
| `progressDeadlineSeconds` | 600초 | 넘으면 조건 `Progressing=False`, `ProgressDeadlineExceeded`. 되돌리지는 않고 계속 시도한다 |
| `minReadySeconds` | 0초 | 준비되면 바로 available 로 센다 |

`maxSurge` 와 `maxUnavailable` 이 계산 뒤 둘 다 0 이 되면 `maxUnavailable` 을 1 로 친다.

| replicas | maxSurge 25% | maxUnavailable 25% | 파드 수의 위 끝 | available 의 아래 끝 |
|---|---|---|---|---|
| 1 | 1 | 0 | 2 | 1 |
| 2 | 1 | 0 | 3 | 2 |
| 3 | 1 | 0 | 4 | 3 |
| 4 | 1 | 1 | 5 | 3 |
| 8 | 2 | 2 | 10 | 6 |
| 10 | 3 | 2 | 13 | 8 |

(표는 위 규칙으로 계산한 값)

### CrashLoopBackOff 의 간격

| 항목 | 값 |
|---|---|
| 첫 간격 | 10초 |
| 늘어나는 법 | 두 배씩: 10 · 20 · 40 · 80 · 160 · 300초 |
| 끝 | 300초(5분) |
| 재는 시작점 | 마지막 컨테이너가 끝난 시각 |
| 되돌아가는 조건 | 문서: 컨테이너가 **10분** 동안 문제없이 돌면 처음으로. 소스: 앞서 간격을 고친 때부터 이번에 끝난 때까지 600초를 넘으면 처음으로 |

- 맨 처음 죽었을 때는 기다림 없이 바로 다시 띄운다. 간격을 적어 두는 것이 그때부터라서, 기다림은 두 번째로 죽은 뒤에 시작한다(`doBackOff` 를 읽은 결과).
- 버전마다 다름: 노드마다 끝 값을 바꾸는 `KubeletCrashLoopBackOffMax` 는 1.32 알파, 1.35 부터 베타로 켜져 있다(값을 안 주면 300초 그대로). 1초부터 60초까지로 줄이는 `ReduceDefaultCrashLoopBackOffDecay` 는 1.38 에서도 알파로 꺼져 있다.

출처:
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/apis/core/v1/defaults.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/apis/apps/v1/defaults.go
- https://kubernetes.io/docs/concepts/workloads/pods/probes/
- https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#rolling-update-deployment
- https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#restart-policy
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/kubelet.go (`initialCrashLoopBackOff`, `HasExpiredFunc`)
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/kuberuntime/kuberuntime_manager.go (`doBackOff`)
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/features/kube_features.go

## 3. 롤링 업데이트의 셈

컨트롤러는 한 번 돌 때 **늘리기를 먼저** 해 보고, 늘렸으면 거기서 끝낸다. 늘릴 것이 없을 때만 줄이기를 한다. 파드의 상태가 바뀌면 다시 돈다.

아래에서 `spec` 은 ReplicaSet 에 적힌 수(`spec.replicas`), `available` 은 `status.availableReplicas` 다.

### 새 ReplicaSet 늘리기 (`NewRSNewReplicas`)

```
maxTotalPods    = replicas + maxSurge
currentPodCount = 모든 ReplicaSet 의 spec 합
currentPodCount >= maxTotalPods 이면 그대로 둔다
scaleUpCount    = min(maxTotalPods - currentPodCount, replicas - newRS.spec)
newRS.spec      = newRS.spec + scaleUpCount
```

새 ReplicaSet 을 처음 만들 때도 같은 식으로 첫 수를 정한다.

### 옛 ReplicaSet 줄이기 (`reconcileOldReplicaSets`)

```
minAvailable            = replicas - maxUnavailable
newRSUnavailablePodCount = newRS.spec - newRS.available
maxScaledDown           = allPodsCount - minAvailable - newRSUnavailablePodCount
maxScaledDown <= 0 이면 줄이지 않는다
```

`allPodsCount` 도 spec 의 합이다. 줄일 수 있으면 두 단계로 한다.

1. `cleanupUnhealthyReplicas`: 옛 ReplicaSet 의 available 이 아닌 파드부터, 오래된 ReplicaSet 차례로, `maxScaledDown` 까지 줄인다.
   `scaledDownCount = min(maxCleanupCount - totalScaledDown, oldRS.spec - oldRS.available)`
2. `scaleDownOldReplicaSetsForRollingUpdate`: 남은 것을 available 의 수로 줄인다.

```
availablePodCount   = 모든 ReplicaSet 의 available 합
availablePodCount <= minAvailable 이면 줄이지 않는다
totalScaleDownCount = availablePodCount - minAvailable
scaleDownCount      = min(oldRS.spec, totalScaleDownCount - totalScaledDown)   (오래된 ReplicaSet 부터)
```

### 예: replicas 8, 기본값(위 식으로 계산)

위 끝 10, available 의 아래 끝 6. 새 파드는 한꺼번에 준비된다고 친다.

| 차례 | 새 spec | 옛 spec | 새 available | 까닭 |
|---|---|---|---|---|
| 1 | 0 → 2 | 8 | 0 | 10 - 8 = 2 |
| 2 | 2 | 8 → 6 | 0 | 10 - 6 - 2 = 2 |
| 3 | 2 → 4 | 6 | 0 | 10 - 8 = 2 |
| 4 | 4 | 6 | 0 | 10 - 6 - 4 = 0, 새 파드가 준비될 때까지 멈춤 |
| 5 | 4 | 6 → 2 | 4 | 10 - 6 - 0 = 4 |
| 6 | 4 → 8 | 2 | 4 | 10 - 6 = 4 |
| 7 | 8 | 2 | 4 | 10 - 6 - 4 = 0, 다시 멈춤 |
| 8 | 8 | 2 → 0 | 8 | 10 - 6 - 0 = 4, 남은 2개를 모두 줄임 |

새 파드가 끝내 준비되지 않으면 4 에서 멈춘 채로 남고, 옛 파드 6개가 계속 요청을 받는다. 실제로는 파드가 하나씩 준비되므로 5 ~ 8 이 더 잘게 나뉜다.

### Terminating 인 파드

- **maxSurge 의 셈에 들어가지 않는다.** 셈에 쓰는 것이 실제 파드 수가 아니라 spec 의 합이라서, 옛 ReplicaSet 의 수를 줄인 순간 자리가 난 것으로 친다. `availableReplicas` 에도 들어가지 않는다.
- 그래서 롤링 중에 실제로 떠 있는 파드는 `replicas + maxSurge` 를 넘을 수 있다. 공식 문서도 유예 시간이 끝날 때까지 그럴 수 있다고 적는다.
- `status.terminatingReplicas` 는 수를 보여 주기만 한다(`DeploymentReplicaSetTerminatingReplicas`, 1.33 알파, 1.35 부터 베타로 켜짐). 1.38 의 롤링 셈에는 쓰이지 않는다.

출처:
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/deployment/rolling.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/deployment/util/deployment_util.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/deployment/sync.go
- https://kubernetes.io/docs/concepts/workloads/controllers/deployment/

## 4. Events 의 글자

### 스케줄러 → 파드

| reason | type | 메시지 |
|---|---|---|
| `Scheduled` | Normal | `Successfully assigned %v/%v to %v` (네임스페이스/파드, 노드) |
| `FailedScheduling` | Warning | `0/%v nodes are available: <까닭들>. preemption: <같은 모양>` |

`FailedScheduling` 의 모양:

- 까닭은 `<노드 수> <까닭>` 을 글자 차례로 정렬해 `, ` 로 잇고 마침표로 끝낸다. 까닭의 예: `Insufficient cpu` · `Insufficient memory` · `Too many pods`. 한 노드가 까닭을 둘 가지면 둘 다 세므로, 수의 합이 노드 수보다 클 수 있다.
- 뒤에 `preemption: ` 이 붙고, 같은 꼴의 문장이 한 번 더 온다. 어느 문장인지는 요청의 크기에 달렸다.

| 경우 | 전체 메시지의 예 |
|---|---|
| 노드 크기로는 들어가지만 지금 자리가 없음 | `0/3 nodes are available: 3 Insufficient cpu. preemption: 0/3 nodes are available: 3 No preemption victims found for incoming pod.` |
| 노드가 비어 있어도 안 들어감 | `0/3 nodes are available: 3 Insufficient cpu. preemption: 0/3 nodes are available: 3 Preemption is not helpful for scheduling.` |

출처:
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/scheduler/schedule_one.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/scheduler/framework/types.go (`FitError.Error`)
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/scheduler/framework/plugins/helper/resource_fit.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/scheduler/framework/plugins/defaultpreemption/default_preemption.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/scheduler/framework/preemption/preemption.go

### kubelet → 파드

| reason | type | 메시지 (1.38) |
|---|---|---|
| `Pulling` | Normal | `Pulling image %q` |
| `Pulled` (받음) | Normal | `Successfully pulled image %q in %v (%v including waiting). Image size: %v bytes.` |
| `Pulled` (이미 있음) | Normal | `Container image %q already present on machine` 또는 `Container image %q already present on machine and can be accessed by the pod` |
| `Created` | Normal | `Container created` (버전마다 다름, 4-1) |
| `Started` | Normal | `Container started` (버전마다 다름, 4-1) |
| `Killing` | Normal | `Stopping container %s` |
| `Killing` (liveness 실패) | Normal | `Container %s failed liveness probe, will be restarted` |
| `Unhealthy` | Warning | `%s probe failed: %s` → `Readiness probe failed: HTTP probe failed with statuscode: 503` |
| `BackOff` (컨테이너) | Warning | `Back-off restarting failed container %s in pod %s` (파드는 `이름_네임스페이스(uid)`) |
| `BackOff` (이미지) | Normal | `Back-off pulling image %q` |

- `Unhealthy` 는 확인이 **실패할 때마다** 남는다. `failureThreshold` 를 채우기 전에도, 아직 한 번도 준비되지 않은 파드에도 남는다.
- 준비됨으로 바뀌었다는 이벤트는 kubelet 의 이벤트 이름 목록에 없다.
- 이벤트의 `BackOff` 와 STATUS 의 `CrashLoopBackOff` 는 이름이 다르다.

출처:
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/images/image_manager.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/kuberuntime/kuberuntime_container.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/kuberuntime/kuberuntime_manager.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/prober/prober.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/probe/http/http.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/events/event.go

### 컨트롤러

| 남기는 곳 → 오브젝트 | reason | type | 메시지 (1.38) |
|---|---|---|---|
| Deployment 컨트롤러 → Deployment | `ScalingReplicaSet` | Normal | `Scaled %s replica set %s from %d to %d` (`up` 또는 `down`) |
| 같음, 새 ReplicaSet 을 만들 때 | `ScalingReplicaSet` | Normal | `Scaled up replica set %s from 0 to %d` |
| ReplicaSet 컨트롤러 → ReplicaSet | `SuccessfulCreate` | Normal | `Created pod: %v` |
| 같음 | `SuccessfulDelete` | Normal | `Deleted pod: %v` |
| HPA → HorizontalPodAutoscaler | `SuccessfulRescale` | Normal | `New size: %d; reason: %s` |
| 노드 수명 컨트롤러 → 노드 | `RegisteredNode` | Normal | `Node %s event: Registered Node %v in Controller` (이름이 두 번) |
| kubelet → 노드 | `NodeReady` | Normal | `Node %s status is now: NodeReady` |
| 노드 수명 컨트롤러 → 노드 | `NodeNotReady` | Normal | `Node %s status is now: NodeNotReady` |

HPA 의 reason:

| 경우 | 글자 |
|---|---|
| 늘림, CPU 사용률 | `cpu resource utilization (percentage of request) above target` |
| 늘림, 메모리 사용률 | `memory resource utilization (percentage of request) above target` |
| 늘림, 사용률이 아닌 자원 값 | `cpu resource above target` |
| 늘림, 파드 지표 | `pods metric <이름> above target` |
| 늘림, 오브젝트 지표 | `<종류> metric <이름> above target` |
| 늘림, 외부 지표 | `external metric <이름>(<셀렉터>) above target` |
| 줄임 | `All metrics below target` |
| 최대보다 많음 | `Current number of replicas above Spec.MaxReplicas` |
| 최소보다 적음 | `Current number of replicas below Spec.MinReplicas` |

출처:
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/deployment/sync.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/controller_utils.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/podautoscaler/horizontal.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/nodelifecycle/node_lifecycle_controller.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/util/node/controller_utils.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/kubelet/kubelet_node_status.go

### Cluster Autoscaler

| 오브젝트 | reason | type | 메시지 |
|---|---|---|---|
| 파드 | `TriggeredScaleUp` | Normal | `pod triggered scale-up: [{<노드 그룹> 3->4 (max: 10)}]` |
| 파드 | `NotTriggerScaleUp` | Normal | `pod didn't trigger scale-up: 1 max node group size reached` |
| 노드 | `ScaleDown` | Normal | `marked the node as toBeDeleted/unschedulable` → 뒤에 `nodes removed by cluster autoscaler` |
| 비우는 파드 | `ScaleDown` | Normal | `deleting pod for node scale down` |
| ConfigMap `cluster-autoscaler-status` | `ScaleDownEmpty` | Normal | `Scale-down: removing empty node %q` → `Scale-down: empty node %s removed` |
| ConfigMap `cluster-autoscaler-status` | `ScaleDown` | Normal | `Scale-down: removing node %s, utilization: %v, pods to reschedule: %s` → `Scale-down: node %s removed with drain` |

- 노드 그룹의 포맷은 `{%v %v->%v (max: %v)}`, 바깥 대괄호는 목록이라 붙는다.
- `NotTriggerScaleUp` 의 까닭은 `<노드 그룹 수> <까닭>` 을 `, ` 로 이은 것. 까닭의 예: `max node group size reached` · `in backoff after failed scale-up` · `not ready for scale-up`. 클러스터 전체 노드 수가 끝에 닿으면 `pod didn't trigger scale-up: max total nodes in cluster reached`.
- FAQ 의 옛 예(`pod triggered scale-up, group: …, sizes (current/new): 3/4`)는 지금 소스와 모양이 다르다.

출처:
- https://github.com/kubernetes-sigs/cluster-autoscaler/blob/v0.0.0-k8s.v1.37.1/pkg/processors/status/eventing_scale_up_processor.go
- https://github.com/kubernetes-sigs/cluster-autoscaler/blob/v0.0.0-k8s.v1.37.1/pkg/processors/nodegroupset/nodegroup_set_processor.go
- https://github.com/kubernetes-sigs/cluster-autoscaler/blob/v0.0.0-k8s.v1.37.1/pkg/core/scaleup/orchestrator/skippedreasons.go
- https://github.com/kubernetes-sigs/cluster-autoscaler/tree/v0.0.0-k8s.v1.37.1/pkg/core/scaledown/actuation
- https://github.com/kubernetes/autoscaler/blob/cluster-autoscaler-1.37.0/cluster-autoscaler/FAQ.md#what-events-are-emitted-by-ca

### Karpenter (v1.16.0)

| 오브젝트 | reason | type | 메시지 |
|---|---|---|---|
| 파드 (새 노드) | `Nominated` | Normal | `Pod should schedule on: nodeclaim/default-8xk2p` |
| 파드 (이미 있는 노드) | `Nominated` | Normal | `Pod should schedule on: nodeclaim/default-8xk2p, node/<노드 이름>` |
| 파드 | `FailedScheduling` | Warning | `Failed to schedule pod, %s` (스케줄러의 것과 reason 이 같다) |
| NodeClaim | `Launched` | Normal | `Status condition transitioned, Type: Launched, Status: Unknown -> True, Reason: Launched` |
| NodeClaim | `Registered` | Normal | `Status condition transitioned, Type: Registered, Status: Unknown -> True, Reason: Registered` |
| NodeClaim | `Initialized` | Normal | `Status condition transitioned, Type: Initialized, Status: Unknown -> True, Reason: Initialized` |
| NodeClaim (바꿔 넣을 노드를 띄울 때) | `DisruptionLaunching` | Normal | `Launching NodeClaim: %s` |
| NodeClaim (같음) | `DisruptionWaitingReadiness` | Normal | `Waiting on readiness to continue disruption` |
| 노드 | `DisruptionTerminating` | Normal | `Disrupting Node: Empty` |
| NodeClaim | `DisruptionTerminating` | Normal | `Disrupting NodeClaim: Empty` |
| 노드 · NodeClaim | `DisruptionBlocked` | Normal | 까닭 문장 |
| 비우는 파드 | `Evicted` | Normal | `Evicted pod: %s` |

- `Launched` · `Registered` · `Initialized` 의 메시지는 조건이 바뀐 것을 옮긴 공용 문장이다. 조건에 메시지가 있으면 끝에 `, Message: %s` 가 붙는다. 소스의 설명에 "놓칠 수 있다"고 적혀 있어 셋이 늘 다 남는다는 보장은 없다.
- 지우는 까닭의 값: `Empty` · `Underutilized` · `Drifted` (그리고 노드 고치기의 `Unhealthy`). 바꿔 넣을 노드보다 먼저 지울 때는 뒤에 `, terminating it before its replacement because …` 가 더 붙는다(1.12.0 에는 없고 1.16.0 에는 있다).
- `Nominated` 와 `Disrupting Node: …` 의 모양은 v1.0.0 · 1.4.0 · 1.8.0 · 1.12.0 · 1.16.0 이 같다.

출처:
- https://github.com/kubernetes-sigs/karpenter/blob/v1.16.0/pkg/controllers/provisioning/scheduling/events.go
- https://github.com/kubernetes-sigs/karpenter/blob/v1.16.0/pkg/controllers/provisioning/provisioner.go
- https://github.com/kubernetes-sigs/karpenter/blob/v1.16.0/pkg/controllers/disruption/events/events.go
- https://github.com/kubernetes-sigs/karpenter/blob/v1.16.0/pkg/controllers/node/termination/terminator/events/events.go
- https://github.com/kubernetes-sigs/karpenter/blob/v1.16.0/pkg/apis/v1/nodepool.go
- https://github.com/awslabs/operatorpkg/blob/5e8ed3699dea/status/controller.go (조건이 바뀔 때의 문장)

### KEDA (v2.21.2)

| 남기는 곳 → 오브젝트 | reason | type | 메시지 |
|---|---|---|---|
| KEDA operator → ScaledObject (0 → 1) | `KEDAScaleTargetActivated` | Normal | `Scaled %s %s/%s from %d to %d, triggered by %s` |
| 같음, 강제로 깨우는 애너테이션을 달았을 때 | `KEDAScaleTargetActivated` | Normal | `Scaled %s %s/%s from %d to %d, caused by forced activation annotation` |
| KEDA operator → ScaledObject (1 → 0) | `KEDAScaleTargetDeactivated` | Normal | `Deactivated %s %s/%s from %d to %d` |
| 같음, 깨우기 실패 | `KEDAScaleTargetActivationFailed` | Warning | `Failed to scale %s %s/%s from %d to %d: %v` |
| 같음, 재우기 실패 | `KEDAScaleTargetDeactivationFailed` | Warning | `Failed to deactivate %s %s/%s from %d to %d: %v` |

- 자리의 차례는 대상의 종류 · 네임스페이스/이름 · 앞의 수 · 뒤의 수. 종류는 `<group>/<version>.<kind>` 꼴이라 Deployment 는 `apps/v1.Deployment` 로 찍힌다. `triggered by` 뒤는 켜진 트리거의 지표 이름을 `;` 로 이은 것이다.
- 예: `Scaled apps/v1.Deployment default/worker from 0 to 1, triggered by s0-aws-sqs-jobs` / `Deactivated apps/v1.Deployment default/worker from 1 to 0`
- 이 이벤트들은 Deployment 가 아니라 **ScaledObject** 에 남는다. Deployment 에는 수가 바뀐 결과로 Deployment 컨트롤러의 `ScalingReplicaSet` 이 따로 남는다.

KEDA 가 만드는 HPA:

| 항목 | 값 |
|---|---|
| HPA 의 이름 | `keda-hpa-%s` (ScaledObject 의 이름). `advanced.horizontalPodAutoscalerConfig.name` 을 주면 그 이름 |
| SQS 의 지표 이름 | `s<트리거 차례>-aws-sqs-<큐 이름>`. 차례는 0부터. 큐 이름은 `queueURL` 의 마지막 조각이고, `/` `.` `:` `%` `(` `)` 는 `-` 로 바뀐다. 예: `s0-aws-sqs-jobs` |
| 셀렉터 | `scaledobject.keda.sh/name: <ScaledObject 의 이름>` 하나 |

1 → N 은 HPA 가 하므로 `SuccessfulRescale` 이 HPA 에 남는다. HPA 가 셀렉터를 `%+v` 로 찍고 셀렉터의 `String()` 이 아래 모양을 만들므로, ScaledObject 가 `worker`, 큐가 `jobs` 이면 메시지는 다음과 같다(소스의 포맷을 이어 맞춘 것이고, 실제 출력으로 확인한 것은 아니다).

```
New size: 4; reason: external metric s0-aws-sqs-jobs(&LabelSelector{MatchLabels:map[string]string{scaledobject.keda.sh/name: worker,},MatchExpressions:[]LabelSelectorRequirement{},}) above target
```

줄일 때는 다른 HPA 와 같이 `All metrics below target` 이다.

출처:
- https://github.com/kedacore/keda/blob/v2.21.2/pkg/scaling/executor/scale_scaledobjects.go
- https://github.com/kedacore/keda/blob/v2.21.2/pkg/scaling/scale_handler.go
- https://github.com/kedacore/keda/blob/v2.21.2/pkg/eventreason/eventreason.go
- https://github.com/kedacore/keda/blob/v2.21.2/apis/keda/v1alpha1/gvkr_types.go
- https://github.com/kedacore/keda/blob/v2.21.2/apis/keda/v1alpha1/scaledobject_types.go
- https://github.com/kedacore/keda/blob/v2.21.2/pkg/scalers/aws_sqs_queue_scaler.go
- https://github.com/kedacore/keda/blob/v2.21.2/pkg/scalers/scaler.go
- https://github.com/kedacore/keda/blob/v2.21.2/pkg/util/normalize_string.go
- https://github.com/kedacore/keda/blob/v2.21.2/controllers/keda/hpa.go
- https://keda.sh/docs/2.21/reference/events/
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/controller/podautoscaler/horizontal.go
- https://github.com/kubernetes/apimachinery/blob/v0.38.0/pkg/apis/meta/v1/generated.pb.go (`LabelSelector.String`)

### 묶어 보여 주기와 남는 시간

- 같은 이벤트(컴포넌트 · 오브젝트 · type · reason · 메시지가 모두 같음)는 새로 쌓지 않고 `count` 와 마지막 시각을 고친다. 스케줄러가 쓰는 새 이벤트 API 는 `count` 대신 `series.count` 를 쓴다.
- 메시지만 다른 비슷한 이벤트가 10분 안에 10번을 넘으면 `(combined from similar events): ` 를 앞에 붙여 하나로 묶는다.
- 보이는 모양은 명령마다 다르다.

| 명령 | 횟수가 보이는가 |
|---|---|
| `kubectl get events` | 기본 열은 `LAST SEEN` · `TYPE` · `REASON` · `OBJECT` · `MESSAGE` 이고 **횟수가 없다**. `-o wide` 에 `COUNT` · `FIRST SEEN` 이 있다. 오브젝트는 `pod/api-…` 처럼 소문자 |
| `kubectl events` | `LAST SEEN` 에 `10s (x3 over 2m)`. 오브젝트는 `Pod/api-…` |
| `kubectl describe` 의 Events | `Age` 에 `10s (x3 over 2m)` |

- `10s (x3 over 2m)` 은 "마지막이 10초 전, 처음부터 2분 동안 3번"이라는 뜻이다.
- 남는 시간은 kube-apiserver 의 `--event-ttl`, 기본 1시간.

출처:
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/staging/src/k8s.io/client-go/tools/record/events_cache.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/printers/internalversion/printers.go (`printEvent`)
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/staging/src/k8s.io/kubectl/pkg/cmd/events/event_printer.go
- https://github.com/kubernetes/kubernetes/blob/v1.38.0/staging/src/k8s.io/kubectl/pkg/describe/describe.go
- https://kubernetes.io/docs/reference/command-line-tools-reference/kube-apiserver/

### 4-1. 버전마다 다른 글자

1.23 ~ 1.38 의 각 `.0` 태그에서 같은 파일을 견줬다(`Pulled` 는 1.28 · 1.30 · 1.32 · 1.34 · 1.38 만).

| reason | 버전 | 메시지 |
|---|---|---|
| `ScalingReplicaSet` | 1.23 ~ 1.24 | `Scaled up replica set %s to %d` |
| | 1.25 ~ 1.31 | `Scaled up replica set %s to %d from %d` (새로 만들 때는 `to %d` 까지만) |
| | 1.32 ~ 1.38 | `Scaled up replica set %s from %d to %d` (새로 만들 때도 `from 0 to %d`) |
| `Created` | 1.23 ~ 1.31 | `Created container %s` |
| | 1.32 ~ 1.34 | `Created container: %v` (쌍점이 붙음) |
| | 1.35 ~ 1.38 | `Container created` |
| `Started` | 1.23 ~ 1.34 | `Started container %s` |
| | 1.35 ~ 1.38 | `Container started` |
| `Pulled` | 1.28 | `Image size: …` 가 없음 |
| | 1.30 부터 본 판 모두 | `Image size: %v bytes.` 가 붙음 |

출처: https://github.com/kubernetes/kubernetes/blob/v1.31.0/pkg/controller/deployment/sync.go · https://github.com/kubernetes/kubernetes/blob/v1.32.0/pkg/controller/deployment/sync.go · https://github.com/kubernetes/kubernetes/blob/v1.34.0/pkg/kubelet/kuberuntime/kuberuntime_container.go · https://github.com/kubernetes/kubernetes/blob/v1.35.0/pkg/kubelet/kuberuntime/kuberuntime_container.go (다른 판은 주소의 태그만 바꾸면 된다)

## 5. ALB 의 IP 타깃 (범위 밖의 근거)

IP 타깃에서는 파드의 상태와 ALB 의 타깃 상태가 따로 움직인다. 파드가 Ready 가 되어도 컨트롤러가 타깃을 등록하고 ALB 의 헬스 체크를 통과할 때까지는 `initial` 이라 요청을 받지 못한다(등록 뒤 한 번 통과하면 healthy, 컨트롤러의 기본 간격은 15초). 이 틈에 롤링 업데이트가 옛 파드를 지우면 타깃 그룹에 `initial` 과 `draining` 만 남아 끊길 수 있어서, 네임스페이스에 `elbv2.k8s.aws/pod-readiness-gate-inject: enabled` 라벨을 달면 타깃이 healthy 가 될 때까지 파드의 `Ready` 조건을 미루는 pod readiness gate 를 넣어 준다. 거꾸로 파드가 지워지면 타깃은 `draining` 이 되어 새 요청은 다른 healthy 타깃으로 가고, 처리 중이던 요청은 deregistration delay(기본 300초)까지 기다려 준다. 다만 그 전에 파드가 먼저 연결을 끊으면 클라이언트는 500번대 오류를 받는다. 파드의 유예 시간 기본값(30초)이 300초보다 짧으므로, 30초보다 긴 요청은 ALB 가 기다려 줘도 파드가 먼저 끝나 끊길 수 있다(두 기본값을 견준 해석).

출처:
- https://github.com/kubernetes-sigs/aws-load-balancer-controller/blob/main/docs/deploy/pod_readiness_gate.md
- https://github.com/kubernetes-sigs/aws-load-balancer-controller/blob/main/docs/guide/ingress/annotations.md
- https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html
- https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html

## 확인 못 한 것

- 실제 클러스터의 출력: 모두 소스와 문서로만 확인했다. 이벤트가 화면에 보이는 차례와 간격은 재지 않았다.
- 파드가 Ready 가 된 뒤 컨트롤러가 타깃을 등록하기까지 걸리는 시간: 문서에서 숫자를 찾지 못했다.
- EKS 가 `--event-ttl` 이나 kubelet 의 기본값을 바꿔 쓰는지: 확인하지 않았다.
- `FailedScheduling` 의 `preemption: ` 뒤 문장이 버전마다 어떻게 달랐는지: 전체 문장은 1.38 만 읽었다. `preemption: ` 머리말은 1.24 ~ 1.26 · 1.29 · 1.32 · 1.38 에서 봤다.
- Cluster Autoscaler 와 HPA 의 옛 판 메시지: Cluster Autoscaler 는 1.36.2 와 1.37 만, HPA 는 1.38 만 봤다.
