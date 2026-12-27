# 여러 리전: Route 53 라우팅과 넘어가는 시간

- 확인한 날짜: 2026-12-26 (모든 항목 같음). 문서에 없어 어림한 값은 "어림"이라고 적고 8번에 모음
- 출처 주소의 앞부분 `https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/` 를 `…/` 로 줄여 적음
- 읽은 페이지는 열두 장(AWS 열한 장, 공개 측정 한 장). 페이지를 열지 않고 검색 결과로만 본 것은 그렇게 적음

## 1. 라우팅 정책 셋

| 정책 | 무엇을 보고 | 어디로 | 출처 |
|---|---|---|---|
| 지연 기반 | AWS 가 일정 기간 모은, 사용자와 AWS 리전 사이의 지연 데이터 | 레코드를 둔 리전 가운데 지연이 가장 낮은 리전 | …/routing-policy-latency.html |
| 가중치 | 레코드마다 적은 가중치 | 가중치 ÷ 전체 합의 비율만큼. 1 과 255 면 1/256 과 255/256 | …/routing-policy-weighted.html |
| 장애 조치 | primary 가 건강한지 | 건강하면 primary, 아니면 secondary | …/routing-policy-failover.html, …/health-checks-how-route-53-chooses-records.html |

- 지연 기반은 "가까운 리전"이 아니다. 런던 사용자를 오리건과 싱가포르 가운데 지연이 낮은 쪽으로 보내는 예가 문서에 있다. 지연은 바뀌므로 이번 주와 다음 주의 답이 다를 수 있다. 인용: "from the AWS Region with the lowest latency"
- 가중치 0 은 "보내지 않는다"이지만 완전히 빠지는 것은 아니다. 0 보다 큰 레코드가 모두 건강하지 않으면 0 인 레코드로 답한다. 아주 빼려면 레코드를 지운다. 인용: "A record that has a weight of 0 might still receive traffic."
- 장애 조치는 평소에 primary 만 답한다. secondary 는 평소에 트래픽을 받지 않는다. 인용: "Route 53 returns only the primary record in response to a DNS query."

## 2. 상태 확인이 붙었을 때

출처: …/health-checks-how-route-53-chooses-records.html

| 경우 | 동작 |
|---|---|
| 셋 모두 | 정책대로 하나를 고르고, 건강하지 않으면 같은 기준으로 건강한 것이 나올 때까지 다시 고른다 |
| 지연 기반 | 건강하지 않은 리전을 빼고, 남은 리전 가운데 지연이 가장 낮은 곳(위 규칙을 풀어 쓴 것) |
| 가중치 | 건강하지 않은 레코드를 빼고, 남은 가중치의 비율로 나눔(위 규칙을 풀어 쓴 것) |
| 장애 조치 | primary 가 건강하지 않고 secondary 가 건강하면 secondary. **둘 다 건강하지 않으면 primary** |
| 지연 기반·가중치에서 모두 건강하지 않음 | 모두 건강한 것으로 치고 정책대로 답한다 |
| 상태 확인이 없는 레코드 | 늘 건강한 것으로 친다. 죽은 리전으로도 계속 보낸다 |

- secondary 의 상태 확인은 선택이다. 없으면 primary 가 죽었을 때 secondary 의 상태와 상관없이 secondary 로 답한다.
- 상태 확인은 DNS 질의가 올 때 하는 것이 아니라 따로 주기적으로 돈다.
- 인용: "If no record is healthy, all records are healthy"

## 3. 상태 확인의 간격과 임계값

| 항목 | 값 | 출처 |
|---|---|---|
| 요청 간격 | 기본 30초, 빠른 확인 10초(추가 요금). 만든 뒤에는 못 바꾼다 | …/health-checks-creating-values.html, 기본값은 5번의 블로그 |
| 실패 임계값 | 기본 3번, 1~10번. 연속으로 실패한 횟수 | https://aws.amazon.com/route53/faqs/ |
| 되돌아올 때 | 같은 임계값만큼 연속으로 성공하면 건강함으로 바뀌고, 트래픽이 저절로 돌아온다 | 같은 곳 |
| 응답 한도(HTTP·HTTPS) | 연결 4초, 그 뒤 2초 안에 2xx 나 3xx | …/dns-failover-determining-health-of-endpoints.html |
| 여러 확인 지점의 합산 | 건강하다고 보는 확인 지점이 18% 이하면 건강하지 않음 | 같은 곳 |

판정까지의 시간 = 간격 × 임계값. 기본값이면 30 × 3 = 90초, 빠른 확인이면 10 × 3 = 30초.
인용: "You can change this threshold to any value between 1 and 10 observations."

## 4. 별칭 레코드와 TTL

| 항목 | 값 | 출처 |
|---|---|---|
| Evaluate Target Health = Yes | 별칭이 가리키는 자원(예: ELB)의 상태를 보고 레코드의 건강을 정한다 | …/health-checks-how-route-53-chooses-records.html |
| Evaluate Target Health = No, 상태 확인도 없음 | 자원이 죽어도 건강한 것으로 친다 | 같은 곳 |
| AWS 자원을 가리키는 별칭의 TTL | 직접 정하지 못하고, 그 자원의 기본 TTL 을 쓴다 | …/resource-record-sets-choosing-alias-non-alias.html |
| ELB 별칭의 TTL | **60초 고정** | https://aws.amazon.com/route53/faqs/ |
| 일반 레코드의 TTL | 기본값이 없어 꼭 정해야 한다. 장애 조치를 쓰면 60초 이하를 권한다 | 같은 곳 |

인용: "We recommend a TTL of 60 seconds or less when using DNS Failover"

## 5. 넘어가는 데 걸리는 시간

AWS 블로그에 식이 그대로 있다. 인용: "Failover = TTL + (Interval * Threshold)"
출처: https://aws.amazon.com/blogs/aws/route-53-health-check-improvements-faster-interval-and-configurable-failover/ (2014-02-18 글. 오래됐지만 간격 30/10초, 임계값 3번(1~10)은 지금 문서·FAQ 와 같다)

| 설정 | 판정 | TTL | 합 |
|---|---|---|---|
| 기본(30초 × 3) | 90초 | 60초 | **150초** |
| 빠른 확인(10초 × 3) | 30초 | 60초 | **90초** |
| 블로그의 예(10초 × 5) | 50초 | 60초 | 110초 |
| 가장 짧게(10초 × 1) | 10초 | 60초 | 70초 |

블로그의 예만 AWS 가 계산한 것이고, 나머지는 같은 식에 넣은 것. TTL 을 지키지 않는 리졸버와 클라이언트가 있으면 더 길어진다.

## 6. Global Accelerator 와의 차이 (다음 버전 후보)

| 항목 | Route 53 | Global Accelerator | 출처 |
|---|---|---|---|
| 나누는 방법 | DNS 답을 바꾼다 | 고정 IP 는 그대로 두고 뒤의 엔드포인트를 바꾼다 | https://aws.amazon.com/global-accelerator/faqs/ (검색 결과로만 봄) |
| 상태 확인 간격 | 30초 또는 10초 | 30초(기본) 또는 10초 | https://docs.aws.amazon.com/global-accelerator/latest/api/API_CreateEndpointGroup.html |
| 임계값 | 기본 3, 1~10 | 기본 3, 1~10 | 같은 곳 |
| DNS 캐시 | TTL 만큼 기다린다 | 클라이언트의 IP 캐시에 기대지 않는다 | 위 FAQ (검색 결과로만 봄) |

- 위 간격과 임계값은 EC2 와 Elastic IP 엔드포인트에만 쓰인다. ALB·NLB 를 붙이면 로드밸런서 쪽 상태 확인을 따른다 (https://docs.aws.amazon.com/global-accelerator/latest/dg/about-endpoint-groups-health-check-options.html).
- 넘어가는 시간: AWS 블로그의 소개 글에 "30초 안"이라는 말이 있다(검색 결과로만 봄). 개발자 가이드에서 보장하는 숫자는 찾지 못했다.
- 인용: "The default value is 30." (상태 확인 간격, API 문서)

## 7. 사용자 위치와 리전 사이의 지연

AWS 가 낸 고정된 숫자 표는 **찾지 못했다**(본 범위는 8번). 공개 측정으로 어림한다.

출처: https://www.cloudping.co/ (AWS 가 아닌 개인이 운영. 2026-12-26 에 본 최근 1일의 중앙값 P50). **측정값이라 날마다 바뀐다.** 인용: "All times are in milliseconds."

| 리전 쌍 | 두 방향의 측정값(ms) | 어림(ms) |
|---|---|---|
| 서울 ↔ 도쿄 | 33.81 / 33.82 | 34 |
| 서울 ↔ 버지니아 | 177.46 / 176.63 | 177 |
| 서울 ↔ 프랑크푸르트 | 227.36 / 229.00 | 228 |
| 도쿄 ↔ 버지니아 | 149.31 / 149.86 | 150 |
| 도쿄 ↔ 프랑크푸르트 | 230.16 / 229.37 | 230 |
| 버지니아 ↔ 프랑크푸르트 | 92.80 / 89.99 | 91 |
| 같은 리전 안 | 1.61 ~ 2.11 | 2 |

이 값은 **리전과 리전 사이**이고 사용자의 인터넷 구간은 들어 있지 않다. 같은 리전 근처의 사용자는 10ms 로 두기를 권한다(어림, 고를 수 있게 5~20ms).

## 스펙에 쓸 기본값

| 값 | 기본 | 고를 수 있는 범위 | 출처 |
|---|---|---|---|
| 라우팅 정책 | 지연 기반(이 앱의 선택, AWS 기본값 아님) | 지연 기반 · 가중치 · 장애 조치 | 1번 |
| 가중치 | 리전마다 같은 값(이 앱의 선택) | 0 ~ 255 (문서의 예가 255. 최댓값이라는 문장은 확인 못 함) | 1번 |
| 상태 확인 간격 | 30초 | 30초 · 10초 | 3번 |
| 실패 임계값 | 3번 | 1 ~ 10번 | 3번 |
| TTL | 60초 | ELB 별칭은 60초 고정. 일반 레코드로 치면 바꿀 수 있고 60초 이하 권장 | 4번 |
| 판정 시간 | 90초 | 10 ~ 300초(간격 × 임계값) | 3번, 계산 |
| 넘어가는 시간 | 150초 | TTL 60초면 70 ~ 360초 | 5번, 계산 |
| 되돌아오는 시간 | 150초 | 넘어가는 시간과 같은 식 | 3번, 어림 |
| 모두 건강하지 않을 때 | 지연 기반·가중치는 모두 건강한 것으로 치고, 장애 조치는 primary | 바꾸지 못함 | 2번 |
| 같은 리전 근처 사용자의 왕복 지연 | 10ms | 5 ~ 20ms | 7번, 어림 |
| 리전 사이의 왕복 지연 | 7번 표의 어림 열 | 바꾸지 못함(또는 직접 입력) | 7번, 공개 측정 |

## 8. 못 찾은 것 · 풀어 쓴 것

- **AWS 공식 지연 표**: 못 찾음. 검색 한 번의 결과와 위 지연 기반 페이지까지만 봤다. 검색 결과에 Network Manager 의 Infrastructure Performance(리전 사이 지연을 보는 기능) 문서가 나왔지만 열지 않았다. "없다"고 단정하지는 않는다.
- **사용자의 지연 10ms**: 근거 문서 없음. 리전 안 측정값 약 2ms 에 인터넷 구간을 얹은 어림.
- **사용자 위치 = 리전 위치**로 친 것: 서울 사용자와 버지니아 리전의 지연을 서울 리전과 버지니아 리전의 측정값으로 대신했다. 실제로는 더 길다.
- **ELB 별칭의 판정 시간**: Evaluate Target Health 만 쓰면 Route 53 의 간격과 임계값이 아니라 ELB 쪽 상태를 본다. 그때 몇 초 걸리는지는 읽은 페이지에 없었다. 90초는 엔드포인트 상태 확인을 붙인 것으로 친 값이다.
- **되돌아오는 시간**: 임계값이 양쪽에 같다는 것은 문서에 있고, 거기에 TTL 을 더한 것은 어림이다.
- **임계값의 기본과 범위**: 개발자 가이드의 값 페이지에는 숫자가 없어 FAQ 와 블로그에서 읽었다.
- **Global Accelerator 의 넘어가는 시간과 DNS 캐시 문장**: 열두 장을 지키려고 페이지를 열지 않았다. 스펙에 쓰기 전에 FAQ 를 한 번 열어 확인한다.

## 계산에 넣을 때 주의할 점

1. 판정 전에는 죽은 리전 몫이 모두 실패한다. 판정 뒤에는 TTL 동안 조금씩 옮겨 간다(캐시가 끝나는 때가 고르게 퍼졌다고 치면 직선으로 줄어듦, 어림). 150초는 마지막 사용자까지의 시간이다.
2. 넘어간 뒤에는 남은 리전이 트래픽을 다 받으므로, 거기서 새 병목이 생기는지를 같이 계산해야 한다.
3. 상태 확인을 끈 리전은 죽어도 빠지지 않고, 모두 죽으면 트래픽이 0 이 되는 것이 아니라 계속 보내지고 실패한다.
