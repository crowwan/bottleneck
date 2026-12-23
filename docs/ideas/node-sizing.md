# 노드 자리 계산 · 인스턴스 종류 · 가용 영역 · 비용 — 공식 문서 확인

- 확인한 날짜: 모든 값 2026-12-23
- 표시: **확인** = 문서·코드에 적힌 값, **계산** = 확인한 식에 값을 넣은 것, **못 봄** = 이번에 읽은 문서에 없던 것(없다는 뜻이 아님)
- 읽은 양: 웹 문서 14쪽 + 요금 데이터 파일 1개, 그 밖에 amazon-eks-ami 저장소의 파일 3개. 출처는 `[번호]` 로 적고 주소는 맨 아래

## 1. 노드에 파드가 몇 개까지 놓이나 (maxPods)

| 항목 | 값 | 출처 |
|---|---|---|
| 식 | `ENI 수 × (ENI 당 IPv4 수 − 1) + 2` | [1] "How maxPods is determined", 코드 [2] `calculateStandardMaxPods` |
| `+ 2` 의 뜻 | 파드 IP 를 쓰지 않고 노드마다 도는 VPC CNI 와 kube-proxy 몫 | [1] |
| 상한 | vCPU 30 **미만** 110, 30 **초과** 250. 딱 30 은 문서에 적혀 있지 않음 | [1] |
| 상한이 걸리는 곳 | 커스텀 AMI 를 쓰지 않는 **관리형 노드 그룹**. 자체 관리 노드는 직접 정할 수 있음 | [1] |
| 정하는 순서(높은 것부터) | 관리형 노드 그룹의 상한 → kubelet `maxPods` → nodeadm `maxPodsExpression` → 위 식 | [1] |
| EKS Auto Mode | `110` 과 `ENI 수 × (ENI 당 IP − 1)` 가운데 작은 것(`+ 2` 없음) | [1] |
| prefix delegation | 노드에 IP 를 훨씬 많이 줄 수 있음(VPC CNI 1.9.0 이상, 설정 필요). 켰을 때의 식과 인스턴스별 값은 못 봄 | [1] |

### 인스턴스별 값

ENI 수와 ENI 당 IP 는 EC2 문서 [3][4][5] 와 저장소의 `instance-info.jsonl` [6] 두 곳에서 같았음. maxPods 는 **계산**. 아홉 모두 상한 110 아래.

| 인스턴스 | ENI 수 | ENI 당 IPv4 | maxPods(계산) | EC2 문서 |
|---|---:|---:|---:|---|
| `t4g.medium` | 3 | 6 | 17 | [3] |
| `m7g.large` | 3 | 10 | 29 | [3] |
| `m7g.xlarge` | 4 | 15 | 58 | [3] |
| `m7g.2xlarge` | 4 | 15 | 58 | [3] |
| `c7g.large` | 3 | 10 | 29 | [4] |
| `c7g.xlarge` | 4 | 15 | 58 | [4] |
| `r7g.large` | 3 | 10 | 29 | [5] |
| `m6i.large` | 3 | 10 | 29 | [3] |
| `m6i.xlarge` | 4 | 15 | 58 | [3] |

- `m7g.xlarge` 와 `m7g.2xlarge` 는 크기가 두 배여도 maxPods 가 같음.
- 저장소의 지금 구조에서는 nodeadm 이 `nodeadm/internal/kubelet/instance-info.jsonl` 을 읽음. 저장소에 `eni-max-pods.txt` 라는 이름의 파일은 없었음(같은 이름의 동기화 워크플로만 있음).

## 2. 노드가 파드에 줄 수 있는 양 (allocatable)

`allocatable = capacity − kubeReserved − systemReserved − eviction threshold` [7]

### EKS 최적화 AMI(AL2023, nodeadm)가 정하는 값

| 항목 | 값 | 알려진 식과 비교 | 출처 |
|---|---|---|---|
| kube-reserved CPU | 첫 1코어 6%, 다음 1코어 1%, 다음 2코어 0.5%, 4코어 넘는 부분 0.25% | 같음 | [8] `getCPUMillicoresToReserve` |
| kube-reserved 메모리 | `255Mi + 11Mi × maxPods` | 같음 | [8] `getMemoryMebibytesToReserve` |
| kube-reserved 임시 저장소 | `1Gi` | — | [8] |
| system-reserved | 읽은 코드에서는 cgroup 이름만 정하고 양은 정하지 않음 → 계산에서 0 | — | [8] `withDefaultReservedResources` |
| eviction(hard) | `memory.available: 100Mi`, `nodefs.available: 10%`, `nodefs.inodesFree: 5%` | 같음 | [8], kubelet 기본값도 메모리 100Mi [7] |

- 인스턴스 정보를 읽지 못하면 maxPods 는 110 으로 떨어짐 [8][2].
- eviction 의 메모리 100Mi 는 빼지만 CPU 에는 eviction 이 없음(메모리와 임시 저장소만 지원) [7].

### 계산한 값

식: CPU = `vCPU × 1000m − 예약`, 메모리 = `GiB × 1024 − (255 + 11 × maxPods) − 100`

| 인스턴스 | CPU 예약(m) | 메모리 예약(Mi) | allocatable CPU(m, 계산) | allocatable 메모리(Mi, 계산) |
|---|---:|---:|---:|---:|
| `m7g.large` | 70 | 574 | 1930 | 7518 |
| `m7g.xlarge` | 80 | 893 | 3920 | 15391 |
| `c7g.large` | 70 | 574 | 1930 | 3422 |
| `r7g.large` | 70 | 574 | 1930 | 15710 |

**메모리 값은 실제보다 큼.** 쿠버네티스의 메모리 capacity 는 물리 메모리가 아니라 `/proc/meminfo` 의 `MemTotal` 이고, 커널과 펌웨어가 잡은 몫은 빠져 있음 [7]. 위 표는 제품 표의 메모리(GiB)를 capacity 로 놓은 상한값. 인스턴스별 실제 `MemTotal` 은 못 봄.

## 3. 스케줄러가 자리를 재는 법

| 항목 | 확인한 내용 | 출처 |
|---|---|---|
| 재는 값 | 자원 종류마다, 놓인 파드의 **requests 합**이 노드가 줄 수 있는 양 안에 들어야 함 | [9] |
| 노드 쪽 기준 | 스케줄러는 `allocatable` 을 파드에 줄 수 있는 양으로 봄 | [7][9] |
| 실제 사용량 | 사용량이 아주 낮아도 requests 기준으로 넘치면 놓지 않음 | [9] |
| limits | 자리 계산에 안 씀. 문서의 예에서도 limits 합은 100% 를 넘을 수 있음 | [9] |
| CPU 단위 | millicore, 가장 작은 단위 `1m`(= 0.001 CPU) | [9] |
| 메모리 단위 | 바이트. `Ki · Mi · Gi`(2의 거듭제곱), `k · M · G`(10의 거듭제곱) | [9] |
| 노드 점수 기본 | `NodeResourcesFit` 의 `LeastAllocated` — 빈 자리가 많은 노드를 먼저 고름 | [10] |

### DaemonSet 이 노드마다 차지하는 요청량

| 대상 | 기본 요청량 |
|---|---|
| `aws-node`(VPC CNI) | 못 봄 |
| `kube-proxy`(EKS) | 못 봄 |

[9] 의 노드 출력 예에 `kube-proxy` CPU 100m 이 나오지만 EKS 가 아닌 예시 클러스터라 EKS 기본값으로 쓰면 안 됨.

## 4. 인스턴스 종류를 누가 고르나

### Karpenter (문서 v1.15)

| 단계 | 확인한 내용 | 출처 |
|---|---|---|
| 후보 좁히기 | NodePool requirements 의 라벨: `karpenter.k8s.aws/instance-category`, `…/instance-family`, `…/instance-size`, `node.kubernetes.io/instance-type`, `karpenter.sh/capacity-type`(reserved · spot · on-demand), `topology.kubernetes.io/zone` | [10][11] |
| 조건이 겹치는 법 | 클라우드가 가진 것 → NodePool → 파드 순서로 좁힘. 파드 조건이 NodePool 밖이면 놓이지 않음 | [10] |
| 묶기 | 대기 파드를 모아 CPU · 메모리 · GPU **requests** 로 채워 봄. 노드 예약분, VPC CNI 자원, 새 노드에 뜰 DaemonSet 도 셈에 넣음 | [12][10] |
| 넘기는 후보 | 묶음이 들어가는 **가장 작은 종류** + 그보다 큰 59개 = 60개를 EC2 Fleet 에 넘김 | [12] |
| 온디맨드 | `lowest-price` 와 사실상 같음(가장 싼 것) | [12] |
| 스팟 | Price Capacity Optimized — 값과 끊길 가능성을 함께 봄. 가장 싼 것이 아닐 수 있음 | [12] |
| 자리가 없을 때 | 그 종류 · 영역 조합을 3분 동안 후보에서 뺌 | [11] |

고르는 방식은 scheduling · nodepools 문서가 아니라 **FAQ** 에 있었음. disruption 문서(노드 합치기)는 읽지 않음.

### Cluster Autoscaler (master 브랜치 FAQ)

| 항목 | 확인한 내용 | 출처 |
|---|---|---|
| 노드 그룹 | 한 그룹의 노드는 capacity · 라벨 · 시스템 파드가 모두 같아야 함. 종류를 고르는 것이 아니라 **늘릴 그룹**을 고름 | [13] |
| 기본 expander | **`least-waste`** — 늘린 뒤 노는 CPU 가 가장 적은 그룹(같으면 메모리). 알려진 `random` 과 다름 | [13] |
| 그 밖 | `random`, `most-pods`, `least-nodes`, `price`(GCE · GKE · Equinix Metal 만), `priority`, `grpc` | [13] |
| 여러 개 쓰기 | 1.23.0 부터 쉼표로 이어 차례로 거름. 끝까지 같으면 무작위 | [13] |

기본값이 어느 버전부터 바뀌었는지는 못 봄. 쓰는 버전에 따라 다를 수 있음.

## 5. 가용 영역에 어떻게 나뉘나

| 누가 | 확인한 내용 | 출처 |
|---|---|---|
| kube-scheduler 기본 제약 | `kubernetes.io/hostname` maxSkew 3, `topology.kubernetes.io/zone` maxSkew 5, 둘 다 `ScheduleAnyway`(못 맞춰도 놓음). 클러스터 기본 제약을 따로 정하지 않았을 때 | [14] |
| Auto Scaling group | "Balanced best effort": 켜 둔 영역에 같은 수를 유지하고, 한 영역에서 띄우지 못하면 다른 영역에 띄움. 그 밖에 "Balanced only"(그 영역에 계속 시도), "Reservations then balanced". 어느 것이 기본인지는 못 봄 | [15] |
| 관리형 노드 그룹 | Auto Scaling group 으로 만들어지고 지정한 여러 영역에 걸쳐 돎. AZRebalance 로 노드를 끝낼 때 파드 중단 예산(PDB)을 지키지 않음 | [16] |
| AZRebalance 의 자세한 동작 | 언제 시작하고 어떤 순서로 바꾸는지 못 봄 | — |
| Karpenter | NodePool 은 영역 균형을 **맞추지도 다시 맞추지도 않음**. 파드에 영역 topology spread 를 적으면 지키면서 비용을 줄임 | [10] |
| Karpenter 가 제약이 없을 때 영역을 고르는 법 | 일반 규칙은 못 봄. 볼륨(PVC) 예에서는 맞는 영역 가운데 무작위로 고름 | [10] |
| Cluster Autoscaler | `--balance-similar-node-groups` 를 켜면 종류와 라벨이 같은 그룹의 크기를 맞춤. **늘릴 때만** 맞추고 줄일 때는 안 맞춤. 나누어떨어지지 않으면 1대 차이 | [13] |
| 영역마다 노드 그룹을 나누는 권장 | EBS 볼륨을 쓰는 상태 저장 앱을 여러 영역에서 돌릴 때 | [16] |

## 6. 요금

서울(ap-northeast-2), 리눅스, 온디맨드, USD. 데이터 파일 [17] 의 발행 시각 `2026-12-22T21:49:50Z`.

| 인스턴스 | 시간당 |
|---|---:|
| `t4g.medium` | $0.0416 |
| `c7g.large` | $0.0816 |
| `c7g.xlarge` | $0.1632 |
| `m7g.large` | $0.1003 |
| `m7g.xlarge` | $0.2006 |
| `m7g.2xlarge` | $0.4012 |
| `r7g.large` | $0.1292 |
| `m6i.large` | $0.1180 |
| `m6i.xlarge` | $0.2360 |

- 가용 영역 사이 데이터 전송: 같은 리전 안에서 **방향마다 $0.01/GB**(나가는 쪽과 들어오는 쪽에 각각). 같은 영역 안은 무료 [18]. 리전 공통 문장이며 서울만의 값이 따로 적힌 것은 못 봄.

## 설계에 쓸 요약

maxPods 와 allocatable 은 **계산**한 값(관리형 노드 그룹 · 보조 IP 방식 · AL2023 기본 설정). 메모리는 제품 표의 값에서 뺀 상한이라 실제는 더 작음. DaemonSet 요청량은 빼지 않음.

| 인스턴스 | vCPU | 메모리(GiB) | maxPods | allocatable CPU(m) | allocatable 메모리(Mi) | 시간당(USD) |
|---|---:|---:|---:|---:|---:|---:|
| `t4g.medium` | 2 | 4 | 17 | 1930 | 3554 | 0.0416 |
| `c7g.large` | 2 | 4 | 29 | 1930 | 3422 | 0.0816 |
| `c7g.xlarge` | 4 | 8 | 58 | 3920 | 7199 | 0.1632 |
| `m7g.large` | 2 | 8 | 29 | 1930 | 7518 | 0.1003 |
| `m7g.xlarge` | 4 | 16 | 58 | 3920 | 15391 | 0.2006 |
| `m7g.2xlarge` | 8 | 32 | 58 | 7910 | 31775 | 0.4012 |
| `r7g.large` | 2 | 16 | 29 | 1930 | 15710 | 0.1292 |
| `m6i.large` | 2 | 8 | 29 | 1930 | 7518 | 0.1180 |
| `m6i.xlarge` | 4 | 16 | 58 | 3920 | 15391 | 0.2360 |

## 출처 (모두 2026-12-23 확인)

저장소 파일은 main 브랜치, 파일 목록을 받은 시점의 트리 `e7b9ad15f0bd576d162f62c3a93420872256e30c`.

1. https://docs.aws.amazon.com/eks/latest/userguide/choosing-instance-type.html
2. https://github.com/awslabs/amazon-eks-ami/blob/main/nodeadm/internal/kubelet/eni_max_pods.go
3. https://docs.aws.amazon.com/ec2/latest/instancetypes/gp.html
4. https://docs.aws.amazon.com/ec2/latest/instancetypes/co.html
5. https://docs.aws.amazon.com/ec2/latest/instancetypes/mo.html
6. https://github.com/awslabs/amazon-eks-ami/blob/main/nodeadm/internal/kubelet/instance-info.jsonl
7. https://kubernetes.io/docs/tasks/administer-cluster/reserve-compute-resources/
8. https://github.com/awslabs/amazon-eks-ami/blob/main/nodeadm/internal/kubelet/config.go
9. https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/
10. https://karpenter.sh/docs/concepts/scheduling/
11. https://karpenter.sh/docs/concepts/nodepools/
12. https://karpenter.sh/docs/faq/
13. https://github.com/kubernetes/autoscaler/blob/master/cluster-autoscaler/FAQ.md
14. https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/
15. https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-availability-zone-balanced.html
16. https://docs.aws.amazon.com/eks/latest/userguide/managed-node-groups.html
17. https://b0.p.awsstatic.com/pricing/2.0/meteredUnitMaps/ec2/USD/current/ec2-ondemand-without-sec-sel/Asia%20Pacific%20(Seoul)/Linux/index.json
18. https://aws.amazon.com/ec2/pricing/on-demand/
