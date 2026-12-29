# 알아보기 글 — 공식 문서와 견준 기록

SPEC-011 AC-7. 글의 사실과 수를 공식 문서와 견준 날과 본 곳을 적는다. 릴리스 전에 한 번 더 본다(주소가 살아 있는지는 AC-31).

- 견주는 법: 문서를 받아 글에 쓴 문장이 있는지 찾았다. 수는 문서의 기본값과 같은지 봤다.
- **문서에서 본 것**은 그 문서에 문장이 있는 것이다. **풀어 쓴 것**은 문서의 사실에서 끌어낸 설명이거나 널리 알려진 설계 지식으로, 문서에 같은 문장이 없다. 사람이 한 번 더 읽어야 하는 곳이다.
- "이 앱에서는" 칸은 문서가 아니라 스펙(SPEC-001 · 006 · 008 · 010)과 `src/sim/products.ts` · `src/sim/methods.ts` 와 견줬다.

## 1차 — 2026-12-23 (원고를 쓰면서)

| 항목 | 본 곳 | 문서에서 본 것 | 풀어 쓴 것 · 못 본 것 |
|---|---|---|---|
| 사용자 | Distributed Load Testing on AWS(개요), Well-Architected PERF05-BP04 | 부하 테스트로 릴리스 전에 병목을 찾는다. 일부만 시험하거나 운영과 다른 구성에서 시험하는 것은 안티 패턴 | 모양마다 무엇을 보는지, 실패한 사용자의 재시도는 풀어 쓴 것. PERF05-BP04 가 있는 Performance Efficiency Pillar 문서는 "historical reference" 로 표시되어 있어 링크로는 쓰지 않았다 |
| 로드 밸런서 · ALB | ALB 소개, 대상 그룹 속성, 로드 밸런서 속성, 문제 해결, LCU reservation, EKS 의 ALB Ingress | 7계층 · 리스너 규칙 · 대상 그룹 · 헬스 체크. 대상은 인스턴스 · IP · Lambda. 라우팅 기본 round_robin(least_outstanding_requests 가능). idle timeout 기본 60초, deregistration delay 기본 300초. 등록된 대상이 없으면 503. 자동으로 용량을 늘리고 급증에는 LCU reservation. Ingress 를 만들면 ALB 가 생기고 target-type ip 는 파드를 대상으로 등록 | "걸리는 시간이 다르면 부하가 달라진다"는 풀어 쓴 것 |
| EKS | EKS 란, 인스턴스 종류 고르기 | 컨트롤 플레인을 AWS 가 운영. Auto Mode 는 노드까지. 파드마다 IP 주소를 받아 인스턴스 종류의 IP 주소 수가 파드 수를 정하는 요인 | 확장이 두 층이라는 설명, Lambda 와의 견줌은 풀어 쓴 것 |
| Lambda | 동시 실행, 확장 동작, 할당량, 실행 환경 수명 | 계정 동시 실행 기본 1,000(리전의 함수 전체). 함수마다 10초에 실행 환경 1,000개. 넘으면 429. cold start 와 provisioned concurrency. **함수 타임아웃 1,800초(30분)** | 타임아웃은 문서에 1,800초로 적혀 있다(전에는 900초였다 — 릴리스 전에 다시 본다). "DB 연결이 는다"와 비용 견줌은 풀어 쓴 것 |
| 큐 · SQS | SQS 란, 표준 큐, FIFO 큐, visibility timeout, dead-letter queue, short · long polling | at-least-once, 표준 큐의 순서는 best-effort, FIFO 는 순서 보장. visibility timeout 기본 30초(최대 12시간). maxReceiveCount 를 넘으면 DLQ. 보존 기간 기본 4일. long polling 최대 20초 | "큐는 처리 한도를 늘리지 않는다"는 풀어 쓴 것 |
| 캐시 · ElastiCache | ElastiCache 란, 캐싱 전략 | Valkey · Memcached · Redis OSS. lazy loading · write-through · TTL, lazy loading 의 오래된 값(stale) | 캐시가 비었을 때 DB 로 몰리는 것, "적중률은 결과"는 풀어 쓴 것 |
| DB · RDS | RDS 란, 할당량과 제약, DB 인스턴스 설정, RDS Proxy | 엔진 목록, 백업 · 패치 · 장애 감지를 AWS 가. Multi-AZ 대기 인스턴스, read replica. max_connections 기본값은 DBInstanceClassMemory 에서 계산. 인스턴스 클래스 변경은 다운타임. RDS Proxy 는 연결을 풀로 나눠 쓴다 | "마지막에 남는 병목", "복제본은 쓰기를 늘리지 않는다"는 풀어 쓴 것 |
| 외부 API | API Gateway 요청 스로틀링, 재시도와 백오프 패턴 | token bucket(속도로 토큰이 차고 요청 하나가 토큰 하나), 넘으면 429 Too Many Requests. 재시도는 exponential backoff | 문서는 API 를 내주는 쪽의 설명이다. 부르는 쪽에서 본 설계(큐로 속도 맞추기)는 풀어 쓴 것 |
| 호출 | 재시도와 백오프 패턴(Prescriptive Guidance) | 일시적 오류에 재시도, 잦은 재시도는 과부하를 부른다, exponential backoff, 멱등이어야 한다 | (r+1)배와 층마다 곱해지는 것은 풀어 쓴 것. Amazon Builders' Library 의 글은 주소가 builder.aws.com 으로 옮겨 가 링크로 쓰지 않았다 |
| 넣기와 꺼내기 | SQS visibility timeout, short · long polling | 받은 메시지는 지울 때까지 큐에 남고, 지우지 않으면 timeout 뒤에 다시 보인다. long polling 최대 20초 | "가장 오래된 메시지의 나이를 본다", "꼭대기를 편다"는 풀어 쓴 것 |
| Deployment | Deployments, 컨테이너의 자원 관리 | ReplicaSet, 롤링 업데이트의 maxUnavailable · maxSurge 기본 25%. 스케줄러는 requests 합이 노드 용량을 넘지 않게 한다 | StatefulSet · DaemonSet 과의 견줌은 이 문서에서 보지 않았다 |
| Pod | Pods, Pod Lifecycle | 가장 작은 배포 단위, 네트워크 · 스토리지를 함께 쓴다, 늘 같이 놓인다, 직접 만드는 일은 드물다, 일회용으로 다룬다. phase Pending · Running 의 뜻 | 사이드카의 예는 풀어 쓴 것 |
| Node | Nodes, 컨테이너의 자원 관리, EKS 인스턴스 종류 고르기 | 가상 · 물리 머신, kubelet. 사용량이 낮아도 requests 합이 차면 스케줄러가 놓지 않는다. IP 주소 수와 파드 수 | 큰 노드 · 작은 노드의 견줌, 뜨는 시간은 풀어 쓴 것(문서에 기본값이 없다) |
| Service | Service, EndpointSlices, Pod Lifecycle | 셀렉터, ClusterIP, EndpointSlice. 조건 serving · terminating · ready 의 뜻. 종료 유예 시간 기본 30초. type LoadBalancer | "얼마나 바쁜지는 보지 않는다", 워커에는 필요 없다는 것은 풀어 쓴 것 |
| HPA | Horizontal Pod Autoscaling | 주기 15초, 원하는 수의 식, tolerance 0.1, 늘릴 때 15초마다 100% 또는 4개 가운데 큰 쪽, 줄일 때 stabilization window 300초. **minReplicas 0 은 object · external 지표에서만(v1.37 부터 베타, 기본 켬)**, resource 지표로는 안 된다 | 시안의 초안은 "0에서는 깨우지 못한다"였다. 문서가 바뀌어 고쳐 썼다 |
| KEDA | Concepts, ScaledObject 명세(둘 다 2.21), `docs/ideas/autoscale-defaults.md`(2026-12-22 조사) | HPA 와 같이 일한다. 0 ↔ 1 은 오퍼레이터, 1 ↔ N 은 HPA. pollingInterval 30초, cooldownPeriod 300초(0 으로 줄일 때만), maxReplicaCount 100. CPU · 메모리 트리거로는 0 까지 못 줄인다 | "API 서버에는 맞지 않는다", maxReplicaCount 를 뒤의 한도에 맞추라는 것은 풀어 쓴 것 |
| Cluster Autoscaler | EKS 모범 사례 — Cluster Autoscaler | scan-interval 10초, 놓지 못한 파드를 찾아 노드 그룹마다 모의 스케줄링, ASG 의 원하는 수를 고친다. 한 그룹의 노드는 스케줄링 조건이 같아야 하고 첫 인스턴스 종류로 모의 계산. scale-down-utilization-threshold 0.5, scale-down-unneeded-time 10분, scale-down-delay-after-add 10분 | 공식 저장소(GitHub)의 FAQ 는 정해 둔 사이트가 아니라 AWS 문서를 링크로 썼다 |
| Karpenter | Docs 첫 장, Concepts, Settings, Disruption | unschedulable 파드를 지켜보고 제약을 모아 노드를 만든다. NodePool 과 limits. batch idle 1초 · max 10초. consolidationPolicy 기본 WhenEmptyOrUnderutilized, consolidateAfter 기본 0초. PDB 와 `karpenter.sh/do-not-disrupt` | "노드 그룹을 거치지 않는다"는 풀어 쓴 것 |
| Pending | Scheduler, Pod Lifecycle, 파드 디버깅 | filtering · scoring, 맞는 노드가 없으면 배정되지 않은 채 남는다. phase Pending 은 스케줄을 기다리는 시간과 이미지를 받는 시간을 모두 포함한다. PodScheduled 조건. `kubectl describe` 의 스케줄러 메시지 | **ContainerCreating 이라는 말은 본 문서들에 없다**(kubectl 이 보여 주는 말로 알려져 있다). 글에서는 "이 앱이 그렇게 부른다"로만 적었다 |

## 2차 — 2026-12-23 (SPEC-012 #272, 요청량 · 인스턴스 종류)

고친 문장만 다시 견줬다. 조사 `docs/ideas/node-sizing.md` 와 그 출처의 문서를 같은 날 다시 열어 봤다. "이 앱에서는"의 앱 쪽 동작은 SPEC-012 와 `src/sim/instances.ts` · `src/sim/room.ts` 와 견줬다.

| 항목 · 칸 | 본 곳 | 문서에서 본 것 | 풀어 쓴 것 · 못 본 것 |
|---|---|---|---|
| EKS · 주의할 점 | EKS 인스턴스 종류 고르기("How maxPods is determined") | 파드마다 IP 주소를 받는다. 다른 값을 정하지 않으면 AMI 가 maxPods 를 인스턴스 종류의 네트워크 인터페이스 수와 IP 주소 수로 계산한다 | 관리형 노드 그룹의 위 끝(110 · 250), 직접 정한 maxPods, prefix delegation 은 글에 적지 않았다 |
| EKS · 이 앱에서는 | Reserve Compute Resources | allocatable 은 노드에서 파드가 쓸 수 있는 양이다 | 가용 영역은 그림만이라는 것은 SPEC-012 |
| Deployment · 이 앱에서는 | 컨테이너의 자원 관리 | 스케줄러는 자원 종류마다 놓인 파드의 requests 합으로 자리를 잰다 | 요청량을 늘려도 처리 한도가 그대로인 것, limits 가 없는 것은 이 앱의 단순화(SPEC-012 "요청량") |
| Pod · 이 앱에서는 | — | — | 앱의 동작만(요청량은 Deployment 마다 하나) |
| Node · 주의할 점 | EKS 인스턴스 종류 고르기 | 기본 계산 (ENI 수 × (ENI 당 IP 수 − 1)) + 2. `+ 2` 는 파드 IP 를 쓰지 않는 VPC CNI 와 kube-proxy 의 몫 | "CPU · 메모리가 남아도 더 놓이지 않는다"는 상한의 뜻을 풀어 쓴 것 |
| Node · 이 앱에서는 | Reserve Compute Resources, amazon-eks-ami 의 `nodeadm/internal/kubelet/config.go`(main) | allocatable = capacity − kubeReserved − systemReserved − eviction 기준. 메모리의 capacity 는 물리 메모리가 아니라 `/proc/meminfo` 의 MemTotal. AMI 의 eviction 기준 `memory.available: 100Mi`, 메모리 예약 `11 × maxPods + 255` Mi | system-reserved 는 읽은 코드에서 양을 정하지 않아 0 으로 봤다(조사 2절). `aws-node` · `kube-proxy` 의 기본 요청량은 문서에서 못 봤다. "조금 넉넉하다"는 뺀 것에서 끌어낸 말 |
| Karpenter · 이 앱에서는 | — | — | 앱의 동작만(인스턴스 종류는 클러스터에 하나) |
| Pending · 이 앱에서는 | Scheduler, 컨테이너의 자원 관리 | filtering 의 `PodFitsResources` 가 노드에 파드의 requests 만큼 남았는지 본다. 맞는 노드가 없으면 배정되지 않은 채 남는다 | 빈 노드보다 큰 파드가 노드를 부르지 않는 것은 SPEC-012 "자리를 재는 법" |

## 3차 — 2026-12-24 (SPEC-016 의 글 넷: 리전 · 가용 영역 · VPC · 서브넷)

| 항목 | 본 곳 | 문서에서 본 것 | 풀어 쓴 것 · 못 본 것 |
|---|---|---|---|
| 리전 | AWS Regions, AWS Availability Zones | 리전마다 가용 영역이 셋 이상. 서울(ap-northeast-2)의 영역은 넷 | "지리적으로 떨어진 구역", 리전끼리의 격리, 저절로 복제되지 않는다는 것, 한도가 리전마다라는 것은 **본 문서 둘에 문장이 없다**(널리 알려진 사실이지만 릴리스 전에 다른 문서에서 한 번 더 본다). 고르는 기준과 리전 여럿의 설계, 전송 요금은 풀어 쓴 것 |
| 가용 영역 | AWS Availability Zones, ALB(로드 밸런서), RDS 란 | 코드는 리전 코드 + 글자. AZ ID 는 같은 실제 위치를 가리킨다(서울 apne2-az1 ~ az4). 코드와 위치의 짝이 계정마다 다른 것은 **2025년 11월 전에 만든 계정의 오래된 리전**뿐이다. ALB 는 서로 다른 영역의 서브넷 둘 이상(Outpost 는 예외). RDS Multi-AZ 의 대기 인스턴스는 1차에서 봄 | "데이터 센터 묶음 · 전원과 네트워크를 따로"는 본 문서에 문장이 없다. 3분의 1 을 비운다는 셈, 영역 사이의 전송 요금, topology spread constraints 는 풀어 쓴 것(쿠버네티스 문서에서 보지 않았다) |
| VPC | Amazon VPC 란, VPC CIDR 블록, VPC 할당량 | 논리적으로 격리된 가상 네트워크. IPv4 CIDR 은 /16 ~ /28. 처음 만든 블록은 떼어 낼 수 없고 있는 블록의 크기를 늘리거나 줄일 수 없다, 보조 블록을 더할 수 있다. 리전마다 VPC 기본 5(늘릴 수 있음) | "리전의 모든 영역에 걸친다"는 문장을 못 찾아 글에서 뺐다. VPC 를 나누는 때, VPC 엔드포인트, 주소가 빨리 준다는 것은 풀어 쓴 것 |
| 서브넷 | VPC 의 서브넷, 서브넷 크기, EKS 네트워크 요구 사항 | 서브넷은 영역 하나 안에만 있고 걸칠 수 없다. 인터넷 게이트웨이로 바로 가는 경로가 있으면 퍼블릭, 없으면 프라이빗, VPC 밖으로 가는 경로가 없으면 isolated. 프라이빗의 리소스가 인터넷으로 나가려면 NAT 장치. 블록마다 앞의 넷과 마지막 하나는 쓸 수 없다(BYOIP 범위는 예외). EKS 의 서브넷에는 노드와 쿠버네티스 리소스를 놓을 주소가 넉넉해야 한다 | "만든 뒤에 크기를 바꿀 수 없다"는 서브넷에 대한 문장을 못 찾아 글에서 뺐다. 층을 가르는 구성, "파드가 뜨지 못한다"는 풀어 쓴 것. "이 앱에서는"의 Lambda(VPC 에 붙이지 않는 일이 더 흔하다)는 문서가 아니라 SPEC-016 의 결정이다 |

## 4차 — 2026-12-27 (SPEC-019 의 글 둘: Route 53 · 라우팅 정책, 리전의 "이 앱에서는")

사실은 조사 `docs/ideas/multi-region.md`(2026-12-26)에서 왔고, 문장은 같은 문서를 다시 열어 견줬다. "이 앱에서는"은 SPEC-018 · 019 와 `src/sim/regions.ts` · `src/sim/routes.ts` 와 견줬다.

| 항목 | 본 곳 | 문서에서 본 것 | 풀어 쓴 것 · 못 본 것 |
|---|---|---|---|
| 리전 · 이 앱에서는 | 조사 7절(공개 측정) | 리전 사이의 값은 AWS 가 아닌 곳의 측정 중앙값이다 | 나머지는 앱의 동작만 |
| Route 53 | What is Amazon Route 53?, How internet traffic is routed, 별칭 레코드 고르기, FAQ | DNS 서비스이고 도메인 이름과 IP 주소를 잇는다. 이름 서버는 값(IP 주소)을 리졸버에 돌려준다("returns the IP address to the DNS resolver"). 별칭 레코드는 ELB 같은 AWS 자원을 가리키고, 질의에는 그 자원의 값으로 답한다. 리졸버는 TTL 동안 답을 캐시하고 Route 53 이 어쩔 수 없다("outside the control"). 별칭이 AWS 자원을 가리키면 TTL 을 정할 수 없다, ELB 는 "fixed TTL of 60 seconds" | "요청은 지나가지 않는다"는 답을 돌려준다는 설명을 풀어 쓴 것. 클라이언트도 캐시한다는 것과 TTL 을 지키지 않는 리졸버가 있다는 것은 본 문서에 문장이 없다(조사 5절의 단서) |
| 라우팅 정책 | Choosing a routing policy, Latency-based · Weighted · Failover routing, Active-active and active-passive failover, 상태 확인과 레코드 고르기(조사 2절) | 지연 기반은 레코드를 둔 리전 가운데 지연이 가장 낮은 곳("the lowest latency"), 데이터는 사용자와 AWS 데이터 센터 사이를 일정 기간 모은 것이라 바뀐다. 가중치는 레코드의 가중치 ÷ 전체 합(1 과 255 의 예). 0 은 보내지 않는 것이지만 "might still receive traffic" — 0 보다 큰 레코드가 모두 건강하지 않을 때다. 장애 조치는 active-passive 에 쓴다. 상태 확인이 없는 레코드는 늘 건강한 것으로 친다 | 지연 기반이 "지리적으로 가까운 곳이 아니다"는 런던의 예를 풀어 쓴 것. 가중치를 언제 쓰는지(새 버전, 크기가 다른 리전)는 비율로 나눈다는 설명을 풀어 쓴 것. 가중치의 최댓값이 255 라는 문장은 못 봤다(문서의 예가 255) |

## 5차 — 2026-12-27 (SPEC-020 의 글 둘: 상태 확인 · 넘어가기)

사실은 조사 `docs/ideas/multi-region.md`(2026-12-26)에서 왔다. "이 앱에서는"은 SPEC-020 과 `src/sim/failover.ts` · `src/sim/outage.ts` 와 견줬다.

| 항목 | 본 곳 | 문서에서 본 것 | 풀어 쓴 것 · 못 본 것 |
|---|---|---|---|
| 상태 확인 | How Route 53 determines whether a health check is healthy, How Route 53 chooses records when health checking is configured, Values that you specify when you create health checks, Route 53 FAQ | 간격 30초 · 빠른 확인 10초, 실패 임계값 1~10. 상태 확인이 없는 레코드는 늘 건강한 것으로 친다. 모두 건강하지 않으면 모두 건강한 것으로 친다. 같은 임계값만큼 성공하면 건강함으로 돌아온다 | 임계값의 기본 3번은 개발자 가이드가 아니라 FAQ 에서 읽었다. "임계값을 낮추면 빠졌다 들어왔다 한다"는 풀어 쓴 것 |
| 넘어가기 | Configuring DNS failover, AWS 블로그 "Route 53 Health Check Improvements"(2014-02-18) | 식 "Failover = TTL + (Interval * Threshold)"는 블로그에 있다. 개발자 가이드에는 같은 식이 없다 | 150초는 식에 기본값을 넣은 것. 남은 리전의 여유, 데이터의 복제는 풀어 쓴 것. 판정 뒤 TTL 동안 고르게 준다는 것은 이 앱의 어림 |

## 6차 — 2026-12-29 (SPEC-022 의 글 둘: 파드의 한살이 · 준비 확인, Pod · Deployment · Service · HPA · Pending 의 "이 앱에서는")

사실은 조사 `docs/ideas/pod-lifecycle.md`(2026-12-29, Kubernetes v1.38 의 소스와 문서) 1 · 2절에서 왔다. "이 앱에서는"은 SPEC-022 와 `src/sim/cluster.ts` 와 견줬다.

| 항목 | 본 곳 | 문서에서 본 것 | 풀어 쓴 것 · 못 본 것 |
|---|---|---|---|
| 파드의 한살이 | Pod Lifecycle, kubectl 의 `printPod`(STATUS 열을 만드는 곳) | phase 는 다섯(`Pending` · `Running` · `Succeeded` · `Failed` · `Unknown`). STATUS 는 phase 가 아니라 컨테이너 상태의 reason 과 `deletionTimestamp` 로 만드는 글자다. `terminationGracePeriodSeconds` 의 기본은 30초 | "어느 상태에 머물러 있는지를 보면 까닭이 갈린다"는 풀어 쓴 것. 실제 클러스터의 출력으로 확인한 것은 아니다 |
| 준비 확인 | Liveness, Readiness, and Startup Probes, Configure Liveness, Readiness and Startup Probes, API 의 기본값(`SetDefaults_Probe`) | 기본값 `periodSeconds` 10 · `timeoutSeconds` 1 · `failureThreshold` 3 · `successThreshold` 1 · `initialDelaySeconds` 0. readinessProbe 가 없으면 컨테이너가 돌 때 Ready 로 친다. readiness 실패는 컨테이너를 다시 띄우지 않는다 | "롤링 업데이트는 새 파드가 Ready 가 되어야 옛 파드를 지운다"는 Deployment 문서의 내용을 줄인 것 |

## 7차 — 2026-12-29 (SPEC-023 의 글 하나: Events)

사실은 조사 `docs/ideas/pod-lifecycle.md` 4절(Kubernetes v1.38 · Karpenter v1.16 · Cluster Autoscaler 1.37 · KEDA 2.21 의 소스)에서 왔다. "이 앱에서는"은 SPEC-023 과 `src/events` · `src/graph/EventMarks` 와 견줬다. 공식 문서를 이 차례에 새로 열어 보지는 않았다.

## 8차 — 2026-12-29 (SPEC-024 의 글 하나: 롤링 배포, Deployment 의 "이 앱에서는")

사실은 조사 `docs/ideas/pod-lifecycle.md` 3절(Kubernetes v1.38 의 Deployment 컨트롤러의 소스)에서 왔다. "이 앱에서는"은 SPEC-024 와 `src/sim/rollout.ts` 와 견줬다. Deployment 의 "이 앱에서는"에 있던 "롤링 업데이트는 없다"는 배포가 생겨 틀린 말이 되어 고쳤다. 공식 문서를 이 차례에 새로 열어 보지는 않았다.

## 본 문서의 주소

글마다의 링크는 원고에 있다. 그 밖에 견준 문서:

- https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html
- https://docs.aws.amazon.com/elasticloadbalancing/latest/application/application-load-balancers.html
- https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html
- https://docs.aws.amazon.com/elasticloadbalancing/latest/application/capacity-unit-reservation.html
- https://docs.aws.amazon.com/eks/latest/userguide/alb-ingress.html
- https://docs.aws.amazon.com/eks/latest/userguide/choosing-instance-type.html
- https://docs.aws.amazon.com/lambda/latest/dg/scaling-behavior.html
- https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html
- https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html
- https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html
- https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-fifo-queues.html
- https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html
- https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-short-and-long-polling.html
- https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/WhatIs.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Limits.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ModifyInstance.Settings.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html
- https://docs.aws.amazon.com/wellarchitected/latest/performance-efficiency-pillar/perf_process_culture_load_test.html
- https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/
- https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/
- https://kubernetes.io/docs/tasks/administer-cluster/reserve-compute-resources/
- https://github.com/awslabs/amazon-eks-ami/blob/main/nodeadm/internal/kubelet/config.go
- https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/
- https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/
- https://keda.sh/docs/latest/reference/scaledobject-spec/
- https://karpenter.sh/docs/
- https://karpenter.sh/docs/reference/settings/
- https://karpenter.sh/docs/concepts/disruption/
- https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/welcome-dns-service.html
- https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-choosing-alias-non-alias.html
- https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-latency.html
- https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-weighted.html
- https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-failover.html
- https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-types.html
- https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html
- https://aws.amazon.com/route53/faqs/
- https://aws.amazon.com/blogs/aws/route-53-health-check-improvements-faster-interval-and-configurable-failover/

## 영어 원고 — 2026-12-28 (SPEC-021)

영어 원고 `entries.en.md` 의 27개를 영어 공식 문서와 견줬다. 본 것은 **용어의 이름과 수**이고(문장의 매끄러움은 보지 않았다), "In this app" 칸은 한국어 원고를 옮긴 것이라 견주지 않았다. 받은 문서는 40쪽(항목의 `Docs` 27쪽 + 더 본 13쪽), 주소는 모두 열렸다.

- 한국어 원고와 같은지는 따로 봤다: 항목 27개의 id · 칸의 차례 · 이어진 항목 · 문서 주소 · 백틱의 수가 같고 영어 원고에 한글이 없다.
- **용어의 이름과 수가 어긋난 곳은 없었다.** Lambda 의 함수 타임아웃은 1,800초(30분)가 맞다 — "up to a maximum value of 1,800 seconds (30 minutes)"(configuration-timeout), 할당량 문서의 Function timeout 도 같다.

고친 것(두 원고 같이):

| 항목 | 고친 것 | 근거 |
|---|---|---|
| Route 53 | "IP 주소나 별칭 레코드로 답한다" → 답은 IP 주소이고 별칭 레코드는 자원을 가리키는 설정이다 | "Route 53 responds with one or more IP addresses for the load balancer."(별칭과 별칭이 아닌 레코드 고르기) |
| 라우팅 정책 · 상태 확인 | "상태 확인을 붙였을 때만 빠진다"에 별칭 레코드의 Evaluate Target Health 를 더함 | FAQ: ELB 를 가리키는 별칭에는 상태 확인을 따로 만들지 않는다 |
| 넘어가기 | "AWS 가 적은 식" → "AWS 블로그에 나오는 식"(링크한 개발자 가이드에는 식이 없다) | `docs/ideas/multi-region.md` 의 출처 |
| 큐 · 넣기와 꺼내기(영어만) | sender · processor → producer · consumer | SQS 문서의 역할 이름 |
| 호출 · VPC · 가용 영역(이 앱에서는) | 리전 사이의 지연 · 리전마다 VPC 하나 · 리전마다 영역 셋 — v0.5 에 맞춤 | SPEC-018 |

그대로 둔 것(다음에 볼 때 참고):

- Lambda: 문서가 보통의 함수를 "Event Function"이라 부르고 Web Functions · Managed Instances 를 따로 둔다. 글의 "환경 하나가 요청 하나"와 1,800초는 Event Function 의 것이다. 동시 실행 기본 1,000 은 맞지만 새 계정은 더 낮게 시작할 수 있다.
- 캐시: 링크한 쪽의 제목이 "Caching strategies for Memcached"다(내용은 Valkey · Redis OSS 에도 맞는다).
- 이번에 문서를 열지 않은 수: VPC 의 CIDR 범위(/16 ~ /28)와 리전마다 기본 5개, 서브넷에서 쓸 수 없는 주소 5개, Lambda 의 429 와 ALB 의 503(VPC · 서브넷은 2차 기록에 본 것으로 적혀 있다).
