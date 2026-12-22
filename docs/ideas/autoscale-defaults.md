# 자동 확장 기본값 (공식 문서 확인, 2026-12-22)

모두 공식 문서 값이다. 블로그·포럼 값은 쓰지 않았다. 인용은 출처마다 한 곳만 하고 나머지는 풀어 썼다.

## 1. HPA (kubernetes.io)

출처(이 절 전체): https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/

| 항목 | 기본값 | 뜻 |
|---|---|---|
| 확인 주기 `--horizontal-pod-autoscaler-sync-period` | 15초 | 이 간격마다 지표를 보고 개수를 다시 계산 |
| 원하는 개수 | `ceil(현재 개수 × 현재 값 ÷ 목표 값)` | 목표의 2배면 개수도 2배 |
| tolerance | 0.1 (10%) | 비율이 1.0 에서 이 안쪽이면 아무것도 안 함 |
| scaleUp 안정화 창 | 0초 | 늘릴 때는 기다리지 않음 |
| scaleUp policies | 15초마다 100% 또는 4개, `selectPolicy: Max` | 둘 중 큰 쪽까지 늘릴 수 있음 |
| scaleDown 안정화 창 | 300초 | 최근 5분 권고 중 가장 큰 값을 따름 |
| scaleDown policies | 15초마다 100% | 창을 지나면 최소 개수까지 한 번에 줄 수 있음 |
| initial readiness delay | 30초 | 파드 시작 직후, Ready 아닌 파드를 "아직 초기화 중"으로 보는 짧은 창 |
| cpu initialization period | 5분 | 시작 뒤 이 동안은 Ready 이고, 표본도 전부 Ready 구간에서 잰 것일 때만 CPU 값을 씀 |

준비 안 된 파드의 계산(CPU 기준):
1. 준비 안 된 파드와 지표 없는 파드를 빼고 비율을 구한다.
2. 늘리는 방향이면 준비 안 된 파드를 사용량 0% 로 넣어 다시 계산한다(늘리는 폭이 작아짐).
3. 지표 없는 파드는 늘릴 때 0%, 줄일 때 100% 로 본다.
4. 다시 구한 비율이 방향을 뒤집거나 tolerance 안이면 아무것도 하지 않는다.

외부 지표(큐 길이 등)는 위와 달리 Running 이고 Ready 인 파드 수를 바탕으로 한다.

인용: "For scaling up there is no stabilization window."

## 2. KEDA (문서 2.21)

출처 A: https://keda.sh/docs/2.21/reference/scaledobject-spec/
출처 B: https://keda.sh/docs/2.21/concepts/scaling-deployments/
출처 C: https://keda.sh/docs/2.21/scalers/aws-sqs/

| 항목 | 기본값 | 뜻 | 출처 |
|---|---|---|---|
| pollingInterval | 30초 | KEDA 가 큐를 보는 간격. 0개일 때 0→1 을 정함 | A |
| cooldownPeriod | 300초 | 마지막으로 활성이던 때부터 0 으로 줄이기까지. **0 으로 줄일 때만** 적용 | A |
| minReplicaCount | 0 | 최소 개수 | A |
| maxReplicaCount | 100 | HPA 에 넘기는 최대 개수 | A |
| 0 ↔ 1 | KEDA(operator) | 활성 여부로 정함 | B |
| 1 ↔ N | HPA | KEDA 는 목표 값을 넘기고 HPA 가 계산(15초 주기) | A, B |
| SQS queueLength | 5 | 파드 하나가 맡을 메시지 수. 목표 10, 메시지 30 이면 3개 | C |
| SQS activationQueueLength | 0 | 이 값보다 **커야** 0→1. 기본이면 1건부터 | B, C |
| SQS scaleOnInFlight | true | 처리 중인 메시지도 큐 길이에 포함 | C |
| SQS scaleOnDelayed | false | 지연 메시지는 미포함 | C |

- 1 → N 식: 파드 수 = 올림(메시지 수 ÷ queueLength). 1 ↔ N 의 속도 제한과 5분 창은 1번 HPA 값을 그대로 따른다.
- minReplicaCount 가 1 이상이고 idleReplicaCount, useCachedMetrics, scalingModifiers 를 안 쓰면 KEDA 는 pollingInterval 로 따로 보지 않고 HPA 가 전부 맡는다(출처 A). HPA 의 지표 값이 없을 때는 예외로 KEDA 가 직접 본다.

인용(A): "the KEDA `cooldownPeriod` only applies when scaling to 0"
인용(B): "only applies to 0<->1 scaling"
인용(C): "if one pod can handle 10 messages, set the queue length target to 10"

## 3. Cluster Autoscaler (FAQ, master 브랜치)

출처(이 절 전체): https://github.com/kubernetes/autoscaler/blob/master/cluster-autoscaler/FAQ.md

| 항목 | 기본값 | 뜻 |
|---|---|---|
| scan-interval | 10초 | 늘릴지 줄일지 다시 보는 간격 |
| scale-down-unneeded-time | 10분 | 이만큼 계속 필요 없던 노드를 지움 |
| scale-down-delay-after-add | 10분 | 노드를 더한 뒤 줄이기 검토를 쉬는 시간 |
| scale-down-utilization-threshold | 0.5 | 노드의 요청량 ÷ 할당 가능량이 이보다 작으면 지울 후보 |
| max-node-provision-time | 15분 | 이 안에 노드가 안 뜨면 포기(걸리는 시간이 아니라 한도) |

- 늘리는 조건: 스케줄러가 자리를 못 찾아 unschedulable 이 된 파드가 있고, 새 노드를 더하면 그 파드가 들어갈 때. CPU 사용률은 보지 않는다.
- 줄이는 조건: 요청량이 임계값 아래이고, 그 위의 파드가 모두 다른 노드로 옮겨질 수 있을 때. 실제 사용량이 아니라 **requests** 기준이다.
- 차 있는 노드는 한 번에 하나씩, 빈 노드는 여러 개를 함께(전체 동시 10개까지) 지운다.

인용: "If a node is unneeded for more than 10 minutes, it will be terminated."

## 4. Karpenter (문서 v1.15, 최신 릴리스 v1.15.5, 2026-12-16)

출처 A: https://karpenter.sh/docs/
출처 B: https://karpenter.sh/docs/reference/settings/
출처 C: https://karpenter.sh/docs/concepts/disruption/
출처 D(판 번호): https://api.github.com/repos/aws/karpenter-provider-aws/releases/latest

| 항목 | 기본값 | 뜻 | 출처 |
|---|---|---|---|
| 늘리는 조건 | 해당 없음 | unschedulable 파드를 지켜보다 그 요구에 맞는 노드를 바로 만듦 | A |
| batch idle duration | 1초 | 새 대기 파드가 이만큼 안 오면 묶음을 닫음 | B |
| batch max duration | 10초 | 계속 와도 묶음은 여기까지 | B |
| consolidationPolicy | `WhenEmptyOrUnderutilized` | 아래 세 값 중 하나 | C |
| consolidateAfter | 0초 | 파드가 들고 난 뒤 이만큼 조용해야 줄일 후보. `Never` 면 끔 | C |

consolidationPolicy 값:
- `WhenEmpty`: 빈 노드만 지움(데몬셋처럼 중단 비용이 없는 파드만 남은 노드 포함).
- `Balanced`: 아끼는 비용이 파드 중단보다 클 때만 정리.
- `WhenEmptyOrUnderutilized`: 비용을 줄일 수 있으면 지우거나 더 싼 노드로 바꿈.

NodePool 문서의 예시에는 `consolidateAfter: 1m` 이 적혀 있으나 예시 값이고, 기본값은 0초다.

인용(A): "Watching for pods that the Kubernetes scheduler has marked as unschedulable"
인용(B): "The maximum length of a batch window."
인용(C): "Karpenter resets this timer whenever a pod is added to or removed from the node"

## 5. 노드가 뜨는 데 걸리는 시간

| 문서 | 숫자 | 뜻 | 출처 |
|---|---|---|---|
| EKS (Karpenter 소개) | 1분 미만 | 부하 변화에 맞춰 컴퓨트를 띄우는 시간. 어디서부터 어디까지인지는 정의하지 않음 | https://docs.aws.amazon.com/eks/latest/userguide/autoscaling.html |
| Cluster Autoscaler FAQ | 3~4분 | **GCE** 경험값. CA 요청부터 새 노드에 파드를 놓을 수 있을 때까지 | 3번 FAQ |
| Cluster Autoscaler FAQ | 약 5분 | HPA + CA + 노드 준비를 모두 더한 값 | 3번 FAQ |
| Karpenter (확인한 쪽) | 문서에 기본값 없음 | 홈·settings·disruption·nodepools 네 쪽만 확인 | 4번 A~C, https://karpenter.sh/docs/concepts/nodepools/ |

- 모두 설정 기본값이 아니라 소개 문구이거나 경험값이다. EKS 에서 Cluster Autoscaler 를 쓸 때의 숫자는 확인한 쪽에 없다.
- 공식 문서에 숫자가 있어 AWS 블로그는 찾지 않았다.
- FAQ 의 같은 단락은 HPA 확인 주기를 30초, 변경 뒤 대기를 3분으로 적는다. 현재 HPA 문서(15초, 늘릴 때 창 없음)와 다르므로 HPA 값은 1번을 따른다. "약 5분" 합계도 그 전제로 나온 값이다.

인용(EKS): "in response to changing application load in under a minute"

## 시뮬레이터에 옮길 때 단순하게 넘길 것

1. 지표 수집 지연: 실제로는 HPA 의 15초 주기 앞에 kubelet·Metrics Server 수집 지연이 더 있다.
2. 준비 안 된 파드: "늘릴 때는 0% 로 계산" 하나만 옮기고, 30초·5분 창의 세부 판정은 뺀다.
3. 노드 준비 시간: 기본값이 없으니 사용자가 바꾸는 값으로 둔다(예: Karpenter 1분, Cluster Autoscaler 3~4분, 둘 다 어림).
4. 노드 줄이기: 파드를 옮길 수 있는지, 가격 비교, PDB 는 빼고 "비었거나 요청량이 적은가"만 본다.
5. 파드 시작 시간(이미지 받기·앱 준비)은 이번에 확인하지 않았다. 따로 정하는 값으로 둔다.
