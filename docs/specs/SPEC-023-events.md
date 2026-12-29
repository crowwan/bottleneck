---
id: SPEC-023
title: Events — 클러스터에 일어난 일의 기록
status: done
milestone: v0.7
issue: "#409"
prototype: https://claude.ai/artifact/AYwKkuMYGbRjJAwRhVw5Ry
updated: 2026-12-29
---

# SPEC-023 Events — 클러스터에 일어난 일의 기록

## 배경과 목표

지금은 클러스터의 **지금 모습**만 보인다. 파드가 Pending 이면 까닭 한 줄이 곁에 있지만, 언제부터 그랬는지, 그 앞에 무엇이 있었는지는 남지 않는다. 실제로 일할 때는 `kubectl describe` 와 `kubectl get events` 의 Events 를 읽어 차례를 되짚는다: HPA 가 올렸고, 스케줄러가 못 놓았고, Karpenter 가 노드를 불렀고, 노드가 떴고, 놓였다.

이 스펙이 끝나면

- 고른 Deployment · 노드 · 클러스터의 카드에 그것의 **Events** 가 시간순으로 있다.
- 줄의 글자는 쿠버네티스가 실제로 남기는 **reason 과 메시지 그대로**이고, 줄에 올리면 풀이 한 줄이 뜬다.
- 시험 전체에서 언제 무슨 일이 있었는지는 그래프 판의 시각 축에 **표식**으로 보인다.

고른 것(시안 `docs/sian/pods-v1.html`, 2026-12-29): 보는 곳은 고른 것의 카드와 그래프의 표식, 말은 kubectl 의 글자 그대로에 올리면 풀이. 목록의 이름은 쿠버네티스의 말 **Events** 다. 용어집은 "이벤트"를 피할 말로 두고 있고(요청과 헷갈린다), 배포 · 장애처럼 아키텍처에 일어나는 일은 그대로 "사건"이라 부른다.

글자의 근거는 `docs/ideas/pod-lifecycle.md` 4절이다. **Kubernetes 1.38 · Karpenter 1.16 · Cluster Autoscaler 1.37 · KEDA 2.21 의 소스에 적힌 모양**을 따른다. 앞 버전과 다른 글자(예: `ScalingReplicaSet` 은 1.31 까지 `to 8 from 4`)는 알아보기의 글이 말한다.

## 동작 정의

### 남는 줄

계산의 걸음에서 아래 일이 일어나면 줄이 남는다. `%` 자리에는 "이름"의 규칙으로 지은 이름과 그때의 수가 들어간다.

**Deployment 의 것**(Deployment 의 카드에 보인다)

| 일어난 일 | 오브젝트 | type | reason | 메시지 |
|---|---|---|---|---|
| 사용률 기준(HPA)이 replicas 를 올림 | `horizontalpodautoscaler/api` | Normal | `SuccessfulRescale` | `New size: 8; reason: cpu resource utilization (percentage of request) above target` |
| 큐 기준(KEDA)이 1 이상에서 올림 | `horizontalpodautoscaler/keda-hpa-worker` | Normal | `SuccessfulRescale` | `New size: 4; reason: external metric s0-aws-sqs-jobs(&LabelSelector{MatchLabels:map[string]string{scaledobject.keda.sh/name: worker,},MatchExpressions:[]LabelSelectorRequirement{},}) above target` |
| 어느 방식이든 내림(0 으로 가는 것은 빼고) | 위와 같은 HPA | Normal | `SuccessfulRescale` | `New size: 5; reason: All metrics below target` |
| 큐 기준이 0 에서 깨움 | `scaledobject/worker` | Normal | `KEDAScaleTargetActivated` | `Scaled apps/v1.Deployment default/worker from 0 to 1, triggered by s0-aws-sqs-jobs` |
| 큐 기준이 0 으로 재움 | `scaledobject/worker` | Normal | `KEDAScaleTargetDeactivated` | `Deactivated apps/v1.Deployment default/worker from 1 to 0` |
| Deployment 가 파드의 수를 바꿈 | `deployment/api` | Normal | `ScalingReplicaSet` | `Scaled up replica set api-7d9f8c5b6 from 4 to 8` · `Scaled down replica set api-7d9f8c5b6 from 8 to 5` |
| 파드가 노드에 놓임 | `pod/api-7d9f8c5b6-x2kqp` | Normal | `Scheduled` | `Successfully assigned default/api-7d9f8c5b6-x2kqp to ip-10-0-1-11.ap-northeast-2.compute.internal` |
| 파드를 놓을 노드가 없음 | 파드 | **Warning** | `FailedScheduling` | `0/3 nodes are available: 3 Insufficient cpu. preemption: 0/3 nodes are available: 3 No preemption victims found for incoming pod.` |
| Karpenter 가 그 파드 때문에 노드를 부름 | 파드 | Normal | `Nominated` | `Pod should schedule on: nodeclaim/default-8xk2p` |
| Cluster Autoscaler 가 그 파드 때문에 노드를 부름 | 파드 | Normal | `TriggeredScaleUp` | `pod triggered scale-up: [{eks-default-… 3->4 (max: 10)}]` |
| Cluster Autoscaler 가 노드 최대라 못 부름 | 파드 | Normal | `NotTriggerScaleUp` | `pod didn't trigger scale-up: 1 max node group size reached` |
| 컨테이너가 뜸(ContainerCreating 이 끝남) | 파드 | Normal | `Started` | `Container started` |
| 파드를 지움(Terminating 이 됨) | 파드 | Normal | `Killing` | `Stopping container api` |

**노드의 것**(노드의 카드에 보인다)

| 일어난 일 | 오브젝트 | type | reason | 메시지 |
|---|---|---|---|---|
| Karpenter 가 인스턴스를 띄움(노드를 부른 걸음) | `nodeclaim/default-8xk2p` | Normal | `Launched` | `Status condition transitioned, Type: Launched, Status: Unknown -> True, Reason: Launched` |
| 노드가 뜸 | `node/ip-10-0-2-12.…` | Normal | `NodeReady` | `Node ip-10-0-2-12.ap-northeast-2.compute.internal status is now: NodeReady` |
| Karpenter 가 빈 노드를 지움 | 노드 | Normal | `DisruptionTerminating` | `Disrupting Node: Empty` |
| Cluster Autoscaler 가 빈 노드를 지움 | 노드 | Normal | `ScaleDown` | `marked the node as toBeDeleted/unschedulable` |

- **클러스터의 카드**에는 그 클러스터의 모든 줄이 있다(`kubectl get events` 처럼).
- `FailedScheduling` 의 앞 문장: `0/N` 의 N 은 뜬 노드의 수, 까닭은 `<노드 수> <까닭>` 을 글자 차례로 `, ` 로 잇는다. 까닭은 셋이다 — `Insufficient cpu` · `Insufficient memory` · `Too many pods`. 한 노드에 둘이 모자라면 둘 다 센다(자리 재기 `room.ts` 와 같은 판정).
  - 뒤 문장은 `preemption: 0/N nodes are available: N No preemption victims found for incoming pod.` 이고, 빈 노드에도 들어가지 않는 크기("노드보다 큰 파드")면 `N Preemption is not helpful for scheduling.` 이다.
  - 뜬 노드가 하나도 없으면 메시지는 `no nodes available to schedule pods` 하나다: 노드를 거르기 전에 끝나 `0/0 nodes …` 도 `preemption:` 도 붙지 않는다(Kubernetes v1.38.0 `pkg/scheduler/scheduler.go` 의 `ErrNoNodesAvailable`, `schedule_one.go` 의 `handleSchedulingFailure` 가 그대로 이벤트에 적는다).
- `FailedScheduling` 은 파드가 Pending 이 된 걸음에 한 번, 그 뒤로는 **뜬 노드의 수가 바뀌었는데도 못 놓은 걸음**에 다시 남는다(메시지의 수가 달라진다). 걸음마다 남기지 않는다.
- Ready 가 되는 것은 줄이 남지 않는다. 실제 kubelet 에도 "준비됐다"는 이벤트가 없다 — 알아보기의 글이 말한다.
- 리전 장애 동안에는 클러스터가 멈춰 있어 줄이 남지 않는다.
- 롤링 배포의 줄은 SPEC-024 가 더한다(`ScalingReplicaSet` 이 두 ReplicaSet 에 번갈아 남는다).

### 이름

Events 의 글자에 들어가는 이름은 실제의 모양으로 **지어낸 것**이다. 같은 문서를 같은 차례로 돌리면 늘 같은 이름이 나온다.

| 이름 | 규칙 | 예 |
|---|---|---|
| 네임스페이스 | 늘 `default` | |
| Deployment · 컨테이너 · ScaledObject | 요소의 이름에서 영문자와 숫자만 남겨 소문자로, 그 밖의 것이 이어진 곳은 `-` 하나. 남는 것이 없으면 `app`. 같은 클러스터에서 겹치면 뒤의 것에 `-2`, `-3` | "API 서버" → `api`, "API server" → `api-server`, "워커" → `app` |
| HPA | 사용률 기준은 Deployment 의 이름, 큐 기준은 `keda-hpa-<이름>` | |
| ReplicaSet | `<Deployment>-<해시>` — 32비트 해시를 십진수로 적고 숫자마다 쿠버네티스가 쓰는 글자(`bcdfghjklmnpqrstvwxz2456789`)로 바꾼다. 그래서 글자 수는 십진수의 자릿수(대개 9 ~ 10자)이고 나오는 글자는 `456789bcdf` 열 개뿐이다. 요소와 버전에서 정해진다 | `api-7d9f8c5b6` |
| 파드 | `<ReplicaSet>-<5자>` — 같은 글자로, 파드마다 다르다 | `api-7d9f8c5b6-x2kqp` |
| 노드 | `ip-10-0-<영역의 차례>-<10 + 노드 번호>.<리전 코드>.compute.internal`. us-east-1 은 `….ec2.internal`. 노드 번호가 240 을 넘을 때마다 영역마다의 다음 서브넷으로 넘어가 주소가 255 를 넘지 않는다(241 → `ip-10-0-4-11`) | 노드 2 → `ip-10-0-2-12.ap-northeast-2.compute.internal` |
| NodeClaim | `default-<5자>` — 노드마다 다르다 | `default-8xk2p` |
| 노드 그룹 | 리전마다 하나, `eks-default-<UUID 모양>` | |
| SQS 의 지표 | `s0-aws-sqs-<큐 요소의 이름을 위 규칙으로>`. 꺼내 오는 큐가 없으면 Deployment 의 이름 | `s0-aws-sqs-jobs` |

- 파드의 이름은 그 파드의 줄마다 같다: `Scheduled` 의 파드가 나중에 `Killing` 에 다시 나온다.
- 노드의 카드(SPEC-017)에 **이름** 한 줄이 생긴다("노드 2"와 가용 영역의 아래에 `ip-10-0-2-12.…`. 카드보다 길어 끝이 말줄임되고 올리면 전체가 뜬다: 노드를 가르는 앞부분은 늘 보인다). Events 의 노드 이름과 그림의 노드를 잇는 곳이다.
- 요소의 이름을 바꾸면 그 뒤의 줄부터 새 이름이다. 이미 남은 줄은 고치지 않는다.

### 묶기

- **같은 걸음에, 같은 reason 으로, 파드의 이름만 다른 줄**은 한 줄로 묶는다. 오브젝트 곁에 "×4"가 붙고, 메시지는 그 가운데 첫 파드의 것이다. 놓인 노드가 다르면 메시지가 달라 따로 남는다.
- **같은 오브젝트(묶은 것은 그 묶음)에 같은 메시지가 되풀이**되면 새 줄을 쌓지 않고 그 줄의 시각을 마지막 것으로 고치고 되풀이한 수를 적는다: "2:15 (x3 over 75s)". `kubectl describe` 의 모양이다. 뒤의 시간은 처음 남은 때부터 마지막까지이고 kubectl 의 표기를 따른다: 2분까지는 초(`75s`. `60s` 도 `1m` 이 아니다), 10분까지는 분과 초(`2m5s`, 초가 0 이면 `2m`), 3시간까지는 분, 8시간까지는 시간과 분, 그 뒤는 시간(`k8s.io/apimachinery` 의 `pkg/util/duration` 의 `HumanDuration`, v0.35.3 의 소스에서 확인).
- 클러스터마다 가장 새 줄부터 **200줄**까지 남는다. 넘으면 오래된 것부터 버린다.
- 저장하지 않는다. "처음부터"를 누르거나 다른 문서를 열면 비고, 새로 고치면 없다. 멈춤 · 이어 가기에는 그대로다.

### 카드의 Events

- Deployment · 노드 · 클러스터의 카드에 접는 묶음 **"Events"** 가 생긴다. 자리는 설정의 묶음들 뒤, "알아보기" 앞이다(Deployment 와 노드의 카드에서는 "클러스터 설정" 단추의 뒤다: 고치는 것이 아니라서 "설정" 구역에 넣지 않는다). 접힌 채 시작하고, 펼침은 세 카드가 같이 쓴다.
- 접힌 한 줄: 줄의 수와 Warning 의 수 — "12 · Warning 2". Warning 이 없으면 수만, 줄이 없으면 "없음". Warning 의 수는 주의의 색이다.
- 펴면 가장 새 줄이 위다. 한 줄은 두 층이다.

  ```
  1:15  FailedScheduling  pod/api-7d9f8c5b6-m4n7z ×2
        0/1 nodes are available: 1 Insufficient cpu. preemption: 0/1 no…
  ```

  - 위: 시각(분:초, 되풀이했으면 `(x3 over 75s)`) · **reason** · 오브젝트(묶었으면 ×N). 자리가 모자라면 오브젝트가 먼저 말줄임되고 그래도 모자라면 reason 이 줄어든다. 시각과 ×N 은 줄지 않는다.
  - 아래: 메시지. 고정폭 글꼴, 한 줄에서 말줄임된다.
  - Warning 인 줄은 reason 이 무너짐의 색이다. Normal 은 색이 없다.
- 줄에 올리거나 키보드로 가면 **메시지 전체와 풀이 한 줄**이 뜬다. 그 위에는 그 줄의 reason 과 오브젝트가 있다(목록에서는 잘린 것이 많다). 풀이는 지금 언어의 것이고, 그 줄의 값이 들어간다(아래 "풀이").
- 목록은 Tab 한 번에 들어가고 ↑ ↓ 로 줄을 옮긴다(줄마다 탭 멈춤을 두지 않는다). 들어가는 곳은 늘 가장 새 줄이다. 포커스가 있는 줄은 새 줄에 밀려 30줄 밖으로 나가도 남는다.
- 처음에는 새 줄부터 30줄이 보이고, 더 있으면 끝에 "앞의 것 더 보기" 단추가 30줄씩 더한다. 더 볼 것이 없으면 단추가 사라지고 새로 보인 첫 줄이 포커스를 받는다.
- 포커스가 있던 줄이 사라지면("처음부터"로 비거나 200줄 밖으로 밀림) 묶음의 머리가 포커스를 받는다.
- 도는 동안 줄이 생기면 목록이 따라 바뀐다. 카드가 다시 그려지는 것은 줄이 바뀐 걸음뿐이다.
- 줄이 없으면 묶음 안에 "No events" 한 줄이다(kubectl 의 말, 두 언어가 같다).
- Deployment 가 아닌 요소(Lambda · ALB · DB …)의 카드에는 묶음이 없다.

### 풀이

줄에 올리면 뜨는 한 줄. 두 언어로 넣는다.

| reason | 풀이 |
|---|---|
| `SuccessfulRescale` | HPA 가 replicas 를 8 로 올렸다: CPU 사용률이 기준을 넘었다 / …: 큐에 쌓인 것이 파드가 맡을 양을 넘었다 / HPA 가 replicas 를 5 로 내렸다: 모든 지표가 기준 아래다 |
| `KEDAScaleTargetActivated` · `…Deactivated` | KEDA 가 쉬던 Deployment 를 깨웠다(0 → 1) / KEDA 가 Deployment 를 재웠다(→ 0) |
| `ScalingReplicaSet` | Deployment 가 파드를 4 에서 8 로 늘렸다 / 8 에서 5 로 줄였다 |
| `Scheduled` | 스케줄러가 파드를 노드 1 에 놓았다 |
| `FailedScheduling` | 놓을 노드가 없다: 뜬 노드 3대 모두 CPU 가 모자란다. 내보낼 파드도 없다 / …빈 노드에도 들어가지 않는 크기다 / 까닭이 노드마다 다르면: 뜬 노드 3대 가운데 CPU 가 모자란 것 2대, 메모리가 모자란 것 1대 / 뜬 노드가 없으면: 뜬 노드가 하나도 없다 |
| `Nominated` | Karpenter 가 이 파드를 놓을 새 노드를 불렀다 |
| `TriggeredScaleUp` | Cluster Autoscaler 가 이 파드 때문에 노드를 3 에서 4 로 늘린다 |
| `NotTriggerScaleUp` | 노드가 최대라 Cluster Autoscaler 가 더 부르지 못했다 |
| `Started` | 컨테이너가 떴다. 준비 확인을 지나면 요청을 받는다 |
| `Killing` | 컨테이너를 끝낸다. 사라질 때까지 Terminating 이다 |
| `Launched` | Karpenter 가 인스턴스를 띄웠다. 노드로 뜨기까지는 더 걸린다 |
| `NodeReady` | 노드 2 가 떠서 파드를 받을 수 있다 |
| `DisruptionTerminating` | Karpenter 가 빈 노드 2 를 지운다 |
| `ScaleDown` | Cluster Autoscaler 가 빈 노드 2 를 지우려고 표시했다 |

- 숫자 뒤의 조사는 읽는 소리를 따른다("8 로" · "3 으로", "노드 2 가" · "노드 3 이").
- 풀이의 "노드 2"는 화면의 노드 이름이다. 메시지의 `ip-10-0-2-12.…` 가 어느 노드인지 여기서 이어진다.

### 그래프의 표식

- 그래프 판(SPEC-014)의 시각 축에, 줄이 남은 시각마다 작은 세모가 선다. 되풀이한 줄은 남은 시각마다 선다. 화면에서 4px 안에 드는 것은 그 가운데 처음 시각의 하나로 모은다. 다른 그래프의 글자처럼 폭을 재지 않고 축의 비율로 본다: 4px 은 가장 좁은 그래프 판(화면 폭 760)에서의 값이고, 넓은 판에서는 5px 남짓까지다.
- 클러스터가 둘 이상이면(리전마다 하나) 표식의 줄이 클러스터마다 하나씩, 문서의 리전 차례로 위에서 아래로 있다. 같은 시각이어도 다른 클러스터의 것과 모으지 않는다: 누르면 고를 클러스터가 하나여야 한다. 판의 높이는 그대로이고 두 칸이 그만큼(줄마다 8px) 낮아진다.
- Warning 이 든 표식은 무너짐의 색, 나머지는 먹색이다. 늘 보이는 글자는 없다.
- 표식에 올리거나 키보드로 가면 그 시각과 reason 들이 한 줄로 뜬다: "1:15 — SuccessfulRescale · ScalingReplicaSet · Scheduled ×2 · FailedScheduling ×2". ×N 은 카드의 줄처럼 묶인 파드까지 센 수다. 넷을 넘으면 뒤는 "외 3"이고, Warning 의 reason 은 거기 숨기지 않고 넷 안에 넣는다(표식의 색이 다른 까닭이라서). 리전이 둘 이상이면 앞에 리전 이름이 붙는다.
- 표식들은 Tab 한 번에 들어가고 ← → 로 시각의 차례로 옮긴다. 처음 들어가는 곳은 맨 앞의 표식이고, 나갔다 오면 있던 표식이다. 포커스가 있던 표식이 사라지면(처음부터, 축이 밀림) 표식의 무리가 포커스를 받는다.
- 표식을 누르면 그 줄의 클러스터가 골라지고 카드의 Events 가 펴진다. 묶음이 카드의 아래쪽이라 펴기만 하면 줄이 보이지 않아, 묶음의 머리가 카드의 위에 오게 민다. 포커스는 누른 표식에 남는다. 안쪽 화면에 있으면 그 화면의 클러스터 카드에서다: 그동안에는 그 클러스터의 표식만 선다.
- 작은 그래프(조작 조각)와 좁은 화면의 그래프 띠에는 표식이 없다.
- 시험 길이를 넘겨 이어 돌아 축이 밀리면 표식도 같이 밀리고, 축 밖의 것은 그리지 않는다. 버려진 줄(200줄 밖)의 표식도 없다.

### 알아보기

- 새 글 하나(묶음 "쿠버네티스"): **"Events"** — 누가 어느 오브젝트에 남기는지(스케줄러 · kubelet · 컨트롤러 · 오토스케일러), `kubectl describe` 와 `kubectl get events` 에서 보는 법과 `(x3 over 2m)` 의 뜻, 기본 1시간 뒤에 지워진다는 것, 준비됐다는 이벤트는 없다는 것, 버전마다 글자가 다른 곳.
- 여는 곳: 묶음 "Events"의 머리 오른쪽 끝 단추(접혀 있어도 있다).

### 예외와 경계 상황

- 한 걸음에 수백 줄이 생겨도(파드 300 이 한꺼번에 놓임) 묶여서 몇 줄이다. 묶은 뒤에도 200줄을 넘으면 오래된 것부터 버린다.
- 요소를 지우면 그 Deployment 의 줄은 클러스터의 카드에 남는다(일어난 일이다). 지운 요소의 카드는 없다.
- 자동 확장을 끈 Deployment 는 HPA 의 줄이 없다. 설정을 바꿔 클러스터를 처음 상태로 맞추는 것은 줄을 남기지 않는다(파드가 한 번에 맞춰진다).
- 도는 중에 파드 최소 · 최대를 바꿔 지금 수를 그 안으로 맞추는 것은 `ScalingReplicaSet` 만 남는다(확인이 바꾼 것이 아니라 `SuccessfulRescale` 의 까닭이 맞지 않는다). 노드 최대를 낮춰 없앤 노드도 줄이 없고, 거기 있던 파드는 새 이름으로 다시 기다린다.
- 큐 기준이 여럿에서 한 번에 0 으로 재우면 메시지의 앞 수는 그때의 수다(`from 8 to 0`).
- 시험을 시작할 때 이미 있는 파드와 노드는 줄이 없다(0:00 의 `Scheduled` 를 남기지 않는다).
- 좁은 화면(760 미만)에는 카드가 없어 Events 를 볼 곳이 없다. 이번 범위가 아니다.
- 안쪽 화면에서 고른 노드가 사라지면 카드가 닫히는 것은 지금과 같다. 그 노드의 줄은 클러스터의 카드에 남는다.

## 수용 기준

### 남는 줄

- [x] AC-1 사용률 기준이 replicas 를 올리고 내리면 `SuccessfulRescale` 과 `ScalingReplicaSet` 이 표의 메시지로 남는다 (자동)
- [x] AC-2 큐 기준이 0 에서 깨우고 0 으로 재우면 `KEDAScaleTargetActivated` · `KEDAScaleTargetDeactivated` 가, 1 이상에서 올리면 `keda-hpa-` 의 `SuccessfulRescale` 이 남는다 (자동)
- [x] AC-3 파드가 놓이면 `Scheduled`, 못 놓이면 `FailedScheduling`(Warning)이 남고, 메시지의 노드 수와 까닭이 그때의 클러스터와 맞는다. 노드보다 큰 파드는 뒤 문장이 다르다 (자동)
- [x] AC-4 `FailedScheduling` 은 걸음마다 쌓이지 않고, 뜬 노드의 수가 바뀐 뒤에도 못 놓았을 때만 다시 남는다 (자동)
- [x] AC-5 노드를 부르면 방식에 따라 `Nominated` + `Launched` 또는 `TriggeredScaleUp` 이, 노드 최대의 Cluster Autoscaler 는 `NotTriggerScaleUp` 이 남는다 (자동)
- [x] AC-6 노드가 뜨면 `NodeReady`, 빈 노드가 지워지면 방식에 따라 `DisruptionTerminating` 또는 `ScaleDown` 이 남는다 (자동)
- [x] AC-7 컨테이너가 뜨면 `Started`, 파드를 지우면 `Killing` 이 남고, Ready 가 되는 것은 남지 않는다 (자동)
- [x] AC-8 이름이 표의 규칙대로 지어지고, 같은 문서를 두 번 돌리면 줄이 글자까지 같다. 한 파드의 줄들은 이름이 같다 (자동)
- [x] AC-9 같은 걸음의 같은 reason 은 "×N"으로 묶이고, 같은 메시지의 되풀이는 한 줄의 `(xN over …)` 가 된다 (자동)
- [x] AC-10 클러스터마다 200줄까지 남고, "처음부터"에 비며, 저장되지 않는다 (자동)

### 카드

- [x] AC-11 Deployment · 노드 · 클러스터의 카드에 묶음 "Events"가 있고, 접힌 한 줄에 줄의 수와 Warning 의 수가 적힌다 (자동)
- [x] AC-12 Deployment 의 카드에는 그 Deployment 의 줄만, 노드의 카드에는 그 노드의 줄만, 클러스터의 카드에는 모두 있다 (자동)
- [x] AC-13 줄은 새 것이 위이고 시각 · reason · 오브젝트 · 메시지가 보이며, Warning 은 reason 의 색으로 갈린다 (자동)
- [x] AC-14 줄에 올리거나 ↑ ↓ 로 가면 메시지 전체와 지금 언어의 풀이가 뜬다 (자동)
- [x] AC-15 30줄을 넘으면 "앞의 것 더 보기"로 더 본다 (자동)
- [x] AC-16 노드의 카드에 노드의 이름 한 줄이 있고 Events 의 이름과 같다 (자동)
- [x] AC-17 1280×720 에서 Deployment 를 고른 뒤(묶음은 접힌 채)의 글자 조각이 95, 굵은 글씨가 16 을 넘지 않는다 (자동)

### 그래프의 표식

- [x] AC-18 그래프 판의 시각 축에 줄이 남은 시각마다 표식이 서고, Warning 이 든 것은 색이 다르다 (자동)
- [x] AC-19 표식에 올리거나 ← → 로 가면 시각과 reason 들이 뜨고, 누르면 그 클러스터가 골라지며 Events 가 펴진다 (자동)

### 알아보기 · 전체

- [x] AC-20 알아보기에 "Events" 글이 두 언어로 있고 묶음의 머리에서 열린다 (자동)
- [x] AC-21 영어 화면에서 풀이와 묶음의 글자가 영어이고 메시지는 두 언어가 같다 (자동)
- [x] AC-22 "자동 확장하는 API"를 끝까지 돌린 뒤 클러스터의 Events 를 아래에서 위로 읽으면 올림 → 못 놓음 → 노드를 부름 → 노드가 뜸 → 놓임 → 뜸의 차례다 (자동)
- [x] AC-23 노드 30 · 파드 300 을 16배로 돌리며 클러스터의 Events 를 펴 둔 동안 프레임이 16.7ms 를 지킨다 (자동)
- [ ] AC-24 Chrome · Safari · Firefox 에서 Pending 이 생긴 예시를 돌려, 처음 보는 사람에게 "이 파드는 왜 못 놓였나"를 묻는다. Events 의 줄이나 풀이에서 답을 찾으면 통과다 (수동 QA)
- [ ] AC-25 실제 클러스터를 다뤄 본 사람이 줄을 읽고 어색한 글자가 없는지 본다 (수동 QA)

## 범위 밖

- 이미지 받기와 컨테이너 만들기의 줄(`Pulling` · `Pulled` · `Created`) — 이미지 받는 시간을 따로 두지 않는다
- ReplicaSet 의 `SuccessfulCreate` · `SuccessfulDelete`(`ScalingReplicaSet` 과 같은 일을 파드마다 되풀이한다)
- 준비 확인이 실패하는 줄(`Unhealthy`), 계속 죽는 파드의 `BackOff` — SPEC-022 의 범위 밖과 같이 다음 버전
- Karpenter 의 `Registered` · `Initialized` 와 노드 최대일 때의 줄, 노드보다 큰 파드에 오토스케일러가 남기는 줄
- Events 를 찾기 · 거르기, 글자로 내보내기, 시각으로 되감아 그때의 클러스터 보기
- 좁은 화면에서 보기
- 클러스터 밖의 요소(ALB · RDS · SQS · Lambda)에 일어난 일

## 기술 메모

- 줄은 **계산이 낸다**: 클러스터의 걸음(`src/sim/autoscale.ts` 의 `nextAutoscale`)이 그 걸음에 일어난 일을 값으로 돌려준다(종류와 수 · 대상). 글자(메시지 · 이름 · 풀이)는 계산 밖의 순수 함수가 만든다 — 계산은 화면의 말을 모른다. 쌓는 것은 고리를 구독하는 저장소다(그래프의 기록 `src/graph/history.ts` 와 같은 자리). 16배에서는 한 프레임에 걸음이 여럿이고 `SimResult` 는 프레임마다 하나라, 일은 결과에 싣지 않고 고리가 걸음마다 알린다(`subscribeSteps`).
- 파드에 번호가 든다: 지금 `PlacedPod` 에는 그 파드를 가리킬 값이 없다. 클러스터에서 만든 차례의 번호를 주고(자리 없는 파드의 묶음은 첫 번호와 수), 이름의 5자는 요소의 id 와 이 번호에서 구한다. SPEC-024 가 파드에 버전을 더한다.
- 이름의 글자는 작은 해시 하나로 만든다(무작위를 쓰지 않는다 — 결정적이어야 한다).
- ReplicaSet 이름의 글자는 확인했다(Kubernetes v1.38.0): `pkg/controller/controller_utils.go` 의 `ComputeHash` 가 FNV-1a 32비트의 값을 십진수로 적어 `k8s.io/apimachinery/pkg/util/rand` 의 `SafeEncodeString` 에 넘기고, 그것이 글자마다 `코드 % 27` 번째 글자로 바꾼다.
- 풀이는 `src/language/words/events.ts`(두 언어). 메시지는 사전에 넣지 않는다(언어와 무관한 원문).
- 표식은 SPEC-020 의 세로선 부품(`src/graph/OutageMarks`)과 같은 층에 둔다. 탭 멈춤이 표식마다 늘지 않게 무리 하나가 포커스를 받는다.
- 묶음 "Events"의 열쇠는 글자와 뗀다(`GroupKey` 에 더한다).
- 선행: SPEC-022 의 계산(Terminating 이 있어야 `Killing` 이 뜻이 있다). 카드와 표식은 줄을 내는 일 뒤.

## 열린 질문

- 글자를 Kubernetes 1.38 의 것으로 적었다. EKS 의 클러스터는 그보다 앞 버전일 수 있고, `ScalingReplicaSet` · `Started` 의 글자가 다르다(조사 4-1). 버전을 고르는 칸은 두지 않는다 — 초안대로 정함(2026-12-29)
- 한글 이름의 요소는 Events 의 이름이 `app` · `app-2` 가 된다("워커" → `app`). 종류에서 이름을 짓는 것(`worker`)도 생각했지만 종류가 "컴퓨트" 하나라 가를 것이 없다 — 결정: 구현 중
- 표식을 누르면 클러스터를 고르고 Events 를 편다고 적었다. 그 시각의 줄까지 스크롤하지는 않는다 — 결정: 묶음이 보이는 곳까지만 민다(2026-12-29). 높이 720 에서 펴진 목록이 카드의 보이는 곳 밖이라 누른 것이 아무 일도 하지 않은 것처럼 보였다. 그 시각의 줄까지 가는 것은 두지 않는다
