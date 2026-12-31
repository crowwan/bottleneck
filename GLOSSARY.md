# bottleneck

인프라 요소를 놓고 가상 트래픽을 흘려 먼저 무너지는 곳을 보는 실험장의 말.

## Language

- **아키텍처**: 사용자가 놓은 **요소**와 그 사이 **연결**의 묶음. 시뮬레이션이 도는 단위
- **요소**: 아키텍처에 놓인 블록 하나. 어떤 **종류**의 어떤 **제품**인지와 그 설정값을 갖는다. _피할 말_: 노드(EKS 노드와 헷갈림), 컴포넌트
- **종류**: 요소의 동작 방식(큐, 로드 밸런서, 컴퓨트 등). 동작은 종류가 정한다. _피할 말_: 타입, 카테고리
- **제품**: 한 종류의 실제 이름(SQS, Kafka). 종류의 동작에 기본 설정값과 한도만 더한다. _피할 말_: 서비스(우리 서비스와 헷갈림)
- **사건**: 트래픽이 아닌, 어느 순간 아키텍처에 일어나는 일(배포, 장애, 갑자기 몰림). _피할 말_: 이벤트(요청과 헷갈리고, 클러스터의 **Events** 와도 다르다)
- **문제 신호**: 요소가 버티지 못한다는 표시. 응답 시간 증가, 오류, 포화 셋
- **연결**: 두 요소를 잇는 선. 방식은 끝이 큐인지로 정해진다. 큐에 닿지 않으면 **호출**(실선), 큐에 닿으면 **넣기**·**꺼내기**(점선)
- **호출**: 앞 요소가 뒤 요소의 답을 기다리는 연결
- **리전**: AWS 의 지리적 구역 하나와 거기 드는 요소들(SPEC-018). 코드와 클러스터의 설정을 갖는다. 사용자와 외부 API 는 어느 리전에도 속하지 않는다
- **위치**: 사용자(발생원)가 있는 곳. 리전 하나의 곁으로 친다. _피할 말_: 자리(캔버스의 x · y 와 헷갈림)
- **지연**: 두 곳 사이의 왕복 시간. 리전을 건너는 호출의 응답 시간에 더해진다. 대기열에서 기다린 시간과 다르다
- **나누는 곳**: 사용자를 리전에 나누는 종류(SPEC-019). 제품은 Route 53 하나다. 이름만 풀어 주고 요청은 지나가지 않아 한도도 시간도 실패도 없다. _피할 말_: 라우터, 로드 밸런서(요청을 받아 넘기는 것)
- **정책**: Route 53 이 사용자를 나누는 법. **지연 기반** · **가중치** · **장애 조치** 셋(SPEC-019). _피할 말_: 확장 방식을 부르는 말로 쓰지 않는다
- **몫**: 한 사용자의 요청 가운데 한 리전으로 가는 비율(0~1). 정책이 정한다
- **주 · 예비**: 장애 조치에서 평소에 모두 받는 리전 하나와 나머지(SPEC-019)
- **리전 장애**: 리전 하나가 정한 시각부터 정한 동안(또는 끝까지) 멈추는 것(SPEC-020). 그리로 가는 호출은 모두 바로 실패한다. 요소의 무너짐과 다르다. 짧게 "장애". 정책의 이름 "장애 조치"와 헷갈리지 않게 쓴다
- **상태 확인**: Route 53 이 리전마다 정한 간격으로 살아 있는지 보는 것(SPEC-020). 이어서 임계값만큼 실패하면 건강하지 않다고 **판정**한다. _피할 말_: 헬스 체크
- **넘어가기**: 판정 뒤 TTL 동안 그 리전의 몫이 건강한 리전으로 옮겨 가는 것(SPEC-020). _피할 말_: 페일오버(알아보기 글의 제목에만 같이 적는다)
- **넣기**: 앞 요소가 큐에 넣고 바로 끝나는 연결. 꺼내 가는 쪽이 자기 속도로 처리한다
- **꺼내기**: 큐에서 뒤 요소로 가는 연결. 뒤 요소가 자기 처리 한도만큼만 가져간다
- **처리 한도**: 요소가 초당 처리할 수 있는 양. _피할 말_: 용량, 캐파
- **대기열**: 처리 한도를 넘어 요소 안에서 기다리는 요청. 큐 요소에 쌓인 것은 "쌓인 것"이라고 부른다
- **처리 중인 건수**: 컴퓨트가 지금 붙들고 있는 요청 수. 초당 처리한 양 × 한 건에 걸리는 시간. 대기열과 쌓인 것에는 들지 않는다(SPEC-008 의 큐 기준이 쓴다)
- **사용률**: 들어오는 양 ÷ 처리 한도
- **상태**: 요소의 괜찮음 · **아슬아슬**(사용률 70% 이상) · **무너짐**(사용률 100% 이상이거나 거절·타임아웃이 있음)
- **원인**과 **따라 무너짐**: 무너진 요소 가운데 자기가 기대는 요소가 멀쩡하면 원인, 기대는 요소가 먼저 무너졌으면 따라 무너짐
- **먼저 무너진 곳**: 원인 가운데 가장 먼저 무너진 요소
- **걸음**: 계산이 한 번에 나아가는 시간(0.05초)
- **밀림**: 큐에서 꺼내기만 하는 요소가 가득 차 큐에 일이 쌓이는 것. 잃는 요청이 없어 무너짐이 아니다(아슬아슬). 큐 대기 시간이 기다려도 되는 시간을 넘으면 무너짐이 된다
- **문서**: 캔버스에 열려 있는 것 하나. 이름 + 아키텍처. 이 브라우저에 하나가 저절로 저장된다(SPEC-004). _피할 말_: 프로젝트, 파일(내보낸 것만 파일)
- **고친 것**: 연 뒤에 한 번이라도 고친 문서(놓기·옮기기·잇기·지우기·설정·트래픽·이름). 되돌리기로 처음 값에 돌아가도 고친 것이다
- **방금 것**: 다른 것을 열기 직전에 고치던 문서 하나. 이름 메뉴에서 되살린다. 하나뿐이다
- **예시**: 이름 메뉴에서 바로 여는 미리 만든 아키텍처 열(API 서버 + DB, 캐시를 둔 API, 큐로 나눈 비동기 작업, 자동 확장하는 API, 쉬다가 깨어나는 워커, 노드를 나눠 쓰는 API 와 워커, 메모리가 먼저 차는 워커, 두 리전에 나눈 서비스, 리전 하나가 죽는 서비스, 배포하는 동안의 서비스). **기준 예시**는 SPEC-001 의 것("큐로 나눈 비동기 작업")이고 처음 방문에 열린다
- **이름 메뉴**: 위 줄의 아키텍처 이름 단추를 누르면 열리는 메뉴. 이름 칸, 방금 것, 예시, 파일
- **알림 한 줄**: 캔버스 아래 가운데에 뜨는 한 줄(열림, 열지 못함, 저장 실패). 하나만 보이고 4초 뒤 사라진다(열지 못했다는 알림과 단추 달린 알림은 닫을 때까지). _피할 말_: 토스트
- **모양**: 발생원이 보내는 양이 시간에 따라 바뀌는 꼴. **일정** · **서서히** · **갑자기** · **계단** · **몰아서** 다섯(SPEC-005). _피할 말_: 패턴, 프로필
- **꼭대기**: 모양에서 가장 높은 양. 조작 줄의 슬라이더·숫자 칸의 값이다. "일정"은 늘 꼭대기를 보낸다. _피할 말_: 피크, 최대(파드 최대·노드 최대와 헷갈림)
- **바닥**: 모양에서 가장 낮은 양. 꼭대기의 25%, "몰아서"만 0
- **시험 길이**: 모양 하나가 처음부터 끝까지 가는 시간(5분 또는 10분). 아키텍처에 하나다
- **그 시각의 양**: 꼭대기 × 그 시각의 모양 값. 발생원이 실제로 보내는 초당 양이고 블록의 "초당 N" 이다
- **부하 테스트**: 모양 하나를 처음부터 시험 길이까지 돌리는 것. 끝나면 저절로 멈춘다("일정"만 있으면 끝이 없다)
- **끝 값**: 시험 길이를 지난 뒤 발생원이 보내는 양. 모양은 바닥, "일정"은 꼭대기다. **끝 값으로 이어 가기**는 끝나서 멈춘 자리에서 끝 값을 보내며 더 도는 것
- **그래프 띠**: 캔버스 바로 아래, 캔버스와 같은 폭의 시간 그래프와 그 머리 줄(접는 단추·범례). _피할 말_: 차트, 타임라인
- **올 모양**: 그래프에서 지금부터 시험 길이까지 앞으로 올 트래픽(점선)
- **못 따라간 동안**: 들어오는 양이 처리 한도를 넘은 동안(그래프의 빨간 면). 밀린 대기열을 비우는 동안은 들지 않아, 블록의 무너짐보다 먼저 끝난다
- **파드**: Deployment 의 replicas 하나(SPEC-006). 상태는 다섯이다(SPEC-022): **Pending**(놓일 노드가 없다) → **ContainerCreating**(노드에 놓여 컨테이너를 띄우는 중) → **Running 0/1**(떴지만 준비 전) → **Running 1/1**(준비됨. 요청을 받고 처리 한도에 드는 것은 이것뿐) → **Terminating**. 말은 `src/display/k8sWords.ts`
- **파드의 한살이**: 파드가 만들어져 사라질 때까지. Deployment 의 값 셋이 정한다(SPEC-022): **파드가 뜨는 시간**(놓인 뒤 컨테이너가 뜰 때까지) · **준비까지**(뜬 뒤 준비 확인 readinessProbe 를 지날 때까지) · **끝나는 시간**(지워진 뒤 사라질 때까지)
- **준비됨**(Ready): 준비 확인을 지나 Service 가 요청을 보내는 것. 떴지만 아직이면 **준비 전**이다. _피할 말_: 뜸(컨테이너가 뜬 것과 헷갈림)
- **Terminating**: 지워지는 중인 파드. 요청을 받지 않고 replicas 에도 들지 않지만 끝날 때까지 노드의 자리를 차지한다
- **배포**(롤링 배포): Deployment 의 파드를 새 버전으로 차례로 바꾸는 것(SPEC-024). 적어 둔 시각에 한 번 하거나 "지금 배포"로 건다. **진행 중**인 배포는 옛 버전의 파드가 0 이고 새 버전의 파드가 모두 Ready 인 때 끝난다. _피할 말_: 릴리스(앱의 버전을 내는 것), 업데이트
- **버전**: 배포마다 하나씩 느는 파드의 갈래. 버전마다 ReplicaSet 이 하나다(쿠버네티스의 revision). 배포 중에만 **옛 버전**과 **새 버전**이 같이 있다. _피할 말_: 리비전
- **replicas**(N): Deployment 에 있어야 할 파드의 수. 배포 중에는 떠 있는 파드의 수와 다르다: `maxSurge` 만큼 많고 `maxUnavailable` 만큼 덜 준비될 수 있다
- **Events**: 클러스터의 컨트롤러 · 스케줄러 · kubelet · 오토스케일러가 남기는 줄의 목록(SPEC-023). 쿠버네티스의 말 그대로 적고, 줄 하나는 "Events 의 줄"이라 부른다. **사건**(배포 · 장애)은 아키텍처에 일어나는 일이고 Events 는 그때 클러스터에 남는 기록이다. 그래프의 시각 축에서 그것이 남은 시각을 가리키는 세모는 **표식**이라 부른다. _피할 말_: 이벤트, 로그
- **노드**: 파드가 놓이는 자리의 묶음. **클러스터**의 것이고 모든 EKS 컴퓨트의 파드가 같이 쓴다(Lambda 는 없다, SPEC-010). **뜬 것**이면 파드를 놓을 수 있고 **뜨는 중**이면 놓을 수 없다. 요소를 노드라고 부르지 않는다
- **클러스터**: 노드와 그 설정을 가진 것. 아키텍처에 하나이고, 제품이 EKS 인 컴퓨트가 모두 속한다(SPEC-010)
- **층**: 지금 있는 곳(SPEC-017). **바깥**은 구성도(캔버스), **안**은 클러스터 안을 입체로 그린 화면이다. 계산은 하나이고 보는 곳만 바뀐다. _피할 말_: 모드, 페이지
- **Deployment**: 클러스터에 속한 워크로드. 제품이 EKS 인 컴퓨트 하나
- **요청량**: 파드 하나가 노드에서 차지하는 자리(`requests.cpu` · `requests.memory`, 단위 m · Mi). 자리만 정하고 처리 한도에는 들지 않는다(SPEC-012). _피할 말_: 사용량
- **인스턴스 종류**: 노드 한 대의 크기(`m7g.large` 식). 클러스터에 하나이고 노드는 모두 같은 종류다(SPEC-012). _피할 말_: 노드 크기, 노드당 파드 수(SPEC-012 전의 설정)
- **줄 수 있는 양**: 노드의 크기에서 kubelet 과 시스템의 몫을 뺀, 파드에 줄 수 있는 CPU 와 메모리(allocatable). 놓인 파드의 요청량 합이 이것을 넘지 못한다
- **파드 수 상한**: 노드 하나에 놓일 수 있는 파드의 수(maxPods). 인스턴스 종류가 정한다. _피할 말_: 파드 최대(자동 확장의 값과 헷갈림)
- **Pending**: 파드가 만들어졌지만 놓일 노드가 없는 상태. 처리 한도에 들지 않는다. _피할 말_: 대기(대기열과 헷갈림), 자리 없음(SPEC-010 전의 말)
- **빈자리**: 뜬 노드에서 파드가 놓이지 않은 자리
- **확장 방식**: 파드나 노드를 늘리고 줄이는 규칙의 묶음(SPEC-008). 파드는 **사용률 기준**(HPA)과 **큐에 쌓인 것 기준**(KEDA, 줄여서 큐 기준), 노드는 **Karpenter** 와 **Cluster Autoscaler**. 고르면 그 방식의 기본값이 채워진다. _피할 말_: 전략, 정책
- **쉬는 중**: 파드가 0개이고 들어오는 것도 대기열도 없는 상태의 배지(SPEC-008). 문제가 아니다. _피할 말_: 대기, 꺼짐(자동 확장을 끈 것과 헷갈림)
- **앞 시험**: 처음부터 다시 돌리기 바로 전의 그래프 기록 하나(SPEC-008). 그래프에 성긴 점선으로 겹쳐 보인다. _피할 말_: 이전 실행, 기록
- **끼워 넣기**: 연결 A → B 를 A → 요소 → B 로 바꾸는 것(SPEC-015). 앞쪽 연결이 있던 연결의 값을 물려받는다. _피할 말_: 삽입, 이어 놓기(요소 뒤에 놓는 것)
- **바꾼 흔적**: 구조나 설정을 바꾼 뒤 6초 동안 남는 전의 굵기 · 이름표 · 막대의 눈금(SPEC-015). 점선이 전의 것이다. _피할 말_: 앞 시험(그래프의 지난 시험, SPEC-008), 기록
- **고르는 네모**: Shift 를 누른 채 빈 곳에서 끄는 동안 그려지는 네모(SPEC-009). 걸친 요소가 고른 것에 더해진다. _피할 말_: 선택 상자, 드래그 영역
- **본 버전**: 이 브라우저에서 "새로운 기능"을 마지막으로 본 버전("0.1", SPEC-007). 지금 버전보다 옛것이면 새 버전 알림이 뜬다. _피할 말_: 설치한 버전
- **글 묶음**: 버전 하나에 들어간 기능의 글(SPEC-007). _피할 말_: 릴리스 노트(개발용 변경 기록 CHANGELOG 와 헷갈림)

## 영어의 말 (SPEC-021)

영어 화면의 말은 이 표가 기준이다. **실제로 쓰는 개발 용어를 쓰고, 자리에 맞추려고 줄이거나 지어내지 않는다**(넘치는 이름은 말줄임한다). 쿠버네티스와 AWS 의 말(Deployment · Pod · Pending · HPA · Route 53 · ALB · 제품 이름 · 인스턴스 종류)은 두 언어에서 같다. 표에 없는 말이 필요하면 여기에 먼저 더한다.

| 한국어 | 영어 | 메모 |
|---|---|---|
| 아키텍처 · 요소 · 종류 · 제품 | Architecture · Element · Kind · Product | |
| 발생원 | Traffic source | 종류의 이름. 예시의 블록 이름은 Users |
| 로드 밸런서 · 컴퓨트 · 큐 · 캐시 · DB · 외부 API | Load balancer · Compute · Queue · Cache · Database · External API | 종류. 좁은 자리의 "DB"는 그대로 DB |
| 나누는 곳 | DNS | Route 53 의 종류 |
| 연결 · 호출 · 넣기 · 꺼내기 | Connection · Call · Enqueue · Dequeue | |
| 비율 · 타임아웃 · 재시도 | Ratio · Timeout · Retries | 연결의 값 |
| 모두 버팀 | All healthy | 요약의 답 |
| 먼저 무너진 곳 · 먼저 무너짐 | Bottleneck | 2026-12-28 정함 |
| 원인 · 따라 무너짐 | Root cause · Cascading failure | |
| 괜찮음 · 아슬아슬 · 무너짐 | Healthy · Near capacity · Overloaded | 상태 셋 |
| 문제 신호 | Failure signal | |
| 처리 한도 | Capacity | |
| 사용률 · 응답 시간 · 오류율 | Utilization · Response time · Error rate | |
| 대기열 · 쌓인 것 | Request queue · Backlog | 요소 "큐(Queue)"와 가른다 |
| 밀림 · 밀려 있음 · 쌓이는 중 | Backlog · Backlogged · Queuing | |
| 대기 시간 · 기다려도 되는 시간 | Wait time · Max wait time | 큐 |
| 동시 처리 수 · 처리 중인 건수 | Concurrency · In-flight requests | |
| 자기 일 시간 · 한 건에 걸리는 시간 | Service time · Time per request | 뒤 요소를 기다린 시간까지가 "한 건" |
| 적중률 | Hit rate | |
| 초당 한도 · 분당 한도 | Rate limit (per second) · Rate limit (per minute) | |
| 거절 · 실패한 요청 | Rejected · Failed requests | |
| 리전 · 위치 · 가용 영역 | Region · Location · Availability Zone | 좁은 자리는 AZ |
| 퍼블릭 · 프라이빗 · 데이터 서브넷 | Public · Private · Data subnet | |
| 지연(리전 사이) | Latency | 응답 시간과 가른다 |
| 정책: 지연 기반 · 가중치 · 장애 조치 | Routing policy: Latency · Weighted · Failover | Route 53 의 이름 그대로 |
| 몫 · 주 · 예비 | Share · Primary · Secondary | |
| 리전 장애 · 장애 | Region outage · Outage | |
| 상태 확인 · 간격 · 임계값 | Health check · Interval · Failure threshold | |
| 판정 · 건강하지 않음 · 확인 중 | Marked unhealthy · Unhealthy · Checking | 다시 건강해지는 판정은 Marked healthy |
| 넘어가기 · 다 넘어감 | Failover · Failover complete | |
| 부하 테스트 · 모양 | Load test · Load profile | |
| 일정 · 서서히 · 갑자기 · 계단 · 몰아서 | Constant · Ramp-up · Spike · Step · Burst | 모양 다섯 |
| 꼭대기 · 바닥 · 시험 길이 | Peak · Baseline · Duration | |
| 끝 값 · 끝 값으로 이어 가기 | Final rate · Continue at final rate | |
| 그래프 · 올 모양 · 앞 시험 | Graph · Upcoming load · Previous run | |
| 못 따라간 동안 | Scaling lag | |
| 클러스터 · 노드 · 파드 | Cluster · Node · Pod | |
| 뜬 것 · 뜨는 중 | Ready · Starting | 노드 |
| 요청량 · 줄 수 있는 양 · 빈자리 | Requests · Allocatable · Free capacity | |
| 인스턴스 종류 · 파드 수 상한 | Instance type · Max pods per node | |
| 확장 방식 · 파드 확장 · 노드 확장 | Scaling method · Pod scaling · Node scaling | |
| 사용률 기준 · 큐에 쌓인 것 기준 | By utilization · By queue backlog | HPA · KEDA |
| 파드 최소 · 최대, 노드 최소 · 최대 | Min replicas · Max replicas, Min nodes · Max nodes | |
| 목표 사용률 · 파드 하나가 맡을 건수 | Target utilization · Target per pod | |
| 확인 주기 · 깨우는 주기 | Check interval · Wake interval | |
| 한 번에 늘리기: 하나씩 · 두 배까지 | Scale-up step: One at a time · Up to double | |
| 줄이기까지 · 부르기까지 · 빈 노드를 지우기까지 | Scale-down delay · Provisioning delay · Empty-node delay | |
| 파드가 뜨는 시간 · 노드가 뜨는 시간 | Pod startup time · Node startup time | |
| 파드의 한살이 · 준비까지 · 끝나는 시간 | Pod lifecycle · Readiness delay · Termination time | 카드의 묶음과 칸 |
| 준비 전 | Not ready | 수 앞에 붙는 `Running 0/1` 의 말(SPEC-022). `Ready` · `Running 0/1` · `Running 1/1` · `Terminating` 은 두 언어가 같다 |
| 준비 확인 · 받기까지 · 끝나는 데 | Readiness probe · Ready in · terminates in | 뒤의 둘은 접힌 한 줄 |
| 앞의 것 더 보기 | Show older events | Events 의 목록(SPEC-023). `Events` · `Warning` · `No events` 와 reason · 오브젝트 · 메시지는 두 언어가 같다 |
| 올렸다 · 내렸다 · 깨웠다 · 재웠다 | raised · lowered · woke · scaled to zero | Events 의 풀이. HPA 와 KEDA 가 replicas 를 바꾼 것 |
| 모자란다 · 파드 수가 상한에 닿았다 | short of · at max pods per node | Events 의 풀이. 파드를 못 놓은 까닭 |
| 배포하는 동안의 서비스 | Service during a rollout | 예시 열째의 이름(SPEC-024) |
| 롤링 배포 | Rolling update | 알아보기의 글. 쿠버네티스 문서의 이름이다 |
| 배포 · 지금 배포 · 배포 중 | Rollout · Roll out now · Rolling out | 카드의 묶음과 스위치, 단추. `maxSurge` · `maxUnavailable` 은 두 언어가 같다(SPEC-024) |
| 시작 · 시작을 바꾸면 처음부터 다시 돕니다 | Start · Changing the start restarts the test | 배포의 칸과 한 줄 |
| 옛 버전 · 새 버전 | Old version · New version | 배포 중의 파드. 범례와 "새 버전 3/8" |
| 아직 배포하지 않았습니다 · 배포에 1분 35초 | No rollout yet · Rollout took 1 min 35 s | 묶음 "배포"의 맨 위 |
| 배포 동안 실패한 요청 약 N건 | About N requests failed during the rollout | 리전 장애의 것과 같은 꼴 |
| 쉬는 중 · 늘리는 중 | Scaled to zero · Scaling up | 배지 |
| 층: 바깥 · 안, 들어가기 | Diagram · Inside the cluster, Enter cluster | |
| 문서 · 예시 · 방금 것 · 빈 캔버스 | Document · Examples · Previous document · Blank canvas | |
| 내보내기 · 불러오기 | Export · Import | 파일 |
| 끼워 넣기 · 바꾼 흔적 · 고르는 네모 | Insert · Change highlight · Selection box | |
| 전체 보기 · 정리 | Zoom to fit · Auto layout | |
| 되돌리기 · 다시 하기 · 복제 · 지우기 | Undo · Redo · Duplicate · Delete | |
| 멈춤 · 이어 가기 · 처음부터 · 빠르기 | Pause · Resume · Restart · Speed | |
| 트래픽 · 비용 · 시간당 · 한 달 | Traffic · Cost · per hour · per month | |
| 알아보기 · 새로운 기능 · 단축키 | Learn · What's new · Keyboard shortcuts | |
| 역할 · 언제 쓰나 · 주의할 점 · 이 앱에서는 | What it does · When to use it · Watch out for · In this app | 알아보기의 칸 |
| 연결 없음 · 막힘 | Not connected · Stalled | 배지, 빠져나가는 것이 없는 큐 |
| 없음 · 고름 | None · selected | 요약, 읽히는 이름 |
| 요소 놓기 · 이어 놓을 종류 | Add elements · Element to add next | 놓기 조각, ＋ 의 종류 판 |
| 서울 · 도쿄 · 버지니아 · 프랑크푸르트 | Seoul · Tokyo · N. Virginia · Frankfurt | AWS 의 이름 그대로 |
| 한국 · 일본 · 미국 동부 · 유럽 중부 | Korea · Japan · US East · Central Europe | 사용자의 위치 |
| 들어오는 양 · 보내는 양 · 지나가는 양 | Incoming · Outgoing · Throughput | 올리면 뜨는 정보, 그래프 |
| 꺼내 가는 양 · 못 받음 | Dequeued · dropped | 큐의 정보, 넘치는 길("100 dropped") |
| 합쳐 초당 3,000 · 한도 400 | 3,000 req/s total · Capacity 400 | 넘침의 이름표 |
| 가는 곳 · 리전마다 가는 양 · 주로 | Routed to · Traffic by region · Make primary | 사용자의 정보, Route 53 의 카드 |
| 리전 사이 177ms | Cross-region latency 177 ms | 연결의 정보와 카드 |
| 모두 실패 · 건강하지 않다고 판정해 보내지 않는다 | All requests fail · Marked unhealthy — no requests are routed here | 멈춘 리전의 요소와 길 |
| 판정 · 다시 건강함 · 다 돌아옴 | Marked unhealthy · Marked healthy · Failback complete | 그래프의 장애 세로선 |
| Events 의 시각 · 외 3 | Events timeline · +3 more | 그래프의 Events 표식(SPEC-023)의 읽히는 이름과 뜨는 한 줄 |
| 끝까지 · 바꾸면 처음부터 다시 돕니다 | Until the end · Changes restart the test | 리전의 카드의 장애 절 |
| 리전 복제 · 리전 지우기 · 리전은 셋까지 둡니다 | Duplicate region · Delete region · Up to three regions | 리전의 단추 |
| 노드 3 · 파드 4 · 3개 · 뜨는 중 1개 | Nodes 3 · Pods 4 · Ready 3 · Starting 1 | 클러스터 틀의 머리, 접힌 묶음 "노드" |
| 파드 최대 · 노드 최대 · 노드보다 큰 파드 | Max replicas · Max nodes · Pod too large for a node | 걸린 까닭 |
| 노드를 기다림 · 노드가 없습니다 | Waiting for a node · No nodes | 클러스터의 안쪽 화면 |
| 흐름으로 · 클러스터 안으로 들어가기 | Back to diagram · Enter cluster | 안쪽 화면을 오가는 단추 |
| 이어 놓기 | Add next element | 고른 블록의 ＋ |
| 처리 · 개수 · 하나당 동시 처리 수 | Processing · Instances · Concurrency per instance | 카드의 묶음과 칸 |
| 켬 · 끔 · 번 · 건 | On · Off · times · requests | 스위치, 칸의 단위 |
| 모양 · 길이 · 지난 시간 | Load profile · Duration · Elapsed time | 조작 조각 |
| 문서 · 요약 · 놓기 · 조작 · 고른 것 · 내용 · 지금 · 설정 | Document · Summary · Palette · Controls · Selection · Content · Current values · Settings | 조각과 카드의 읽히는 이름 |
| 이름 메뉴 · 방금 것 되살리기 · 이름 없는 아키텍처 | Document menu · Restore previous document · Untitled architecture | 이름 메뉴, 새 문서 |
| 비용 내역 · 합 | Cost breakdown · Total | 비용 |
| RDS 작게 · 보통 · 크게 | RDS small · medium · large | 제품 |
| 한국 사용자 · 미국 사용자 | Users in Korea · Users in the US | 예시의 요소 |
| 고치기 · 보기 · 끌기 · 누르기 | Edit · View · Drag · Click | 단축키 창 |
| 틀이 겹칩니다 | Some frames overlap | 알림 |
| 항목 · 이어진 항목 · 공식 문서 · 더 보기 | Articles · Related · Docs · More | 알아보기 |
| 새로 · 닫기 · 내용 | New · Close · Content | "새로운 기능"의 표시, 창의 틀 |
| 사건 | Incident | 아직 화면에 없다(v0.8) |
