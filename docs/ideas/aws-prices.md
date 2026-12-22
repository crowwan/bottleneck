# AWS 온디맨드 요금과 과금 단위

- 확인한 날짜: 2026-12-22. 통화 USD, 세금 제외. 리전은 따로 적지 않으면 서울(ap-northeast-2)
- "월 환산"은 AWS 값이 아니라 시간당 값 × 730 으로 계산한 것(10번 참고)
- 출처의 "요금 파일"은 AWS Price List Bulk API 의 서울 리전 파일. 주소 앞부분 `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/` 를 `…/` 로 줄여 적음
- 서울 값은 요금 파일에서, 단위의 뜻은 요금 페이지에서 읽음

## 1. Application Load Balancer

| 과금 단위 | 값 | 월 환산 | 리전 | 출처 |
|---|---|---|---|---|
| ALB 1대, 시간당(1시간 미만도 1시간) | $0.0225 | $16.43 | 서울 | …/AWSELB/current/ap-northeast-2/index.json (2026-12-10 발행) |
| LCU-시간당 | $0.008 | LCU 1개를 내내 쓰면 $5.84 | 서울 | 같은 파일 |

LCU 하나의 기준 값 (https://aws.amazon.com/elasticloadbalancing/pricing/)

| 차원 | LCU 1개 |
|---|---|
| 새 연결 | 초당 25개 |
| 활성 연결 | 분당 3,000개(mTLS 를 쓰면 1,500개) |
| 처리 바이트 | 시간당 1GB(EC2·컨테이너·IP 대상), Lambda 대상은 0.4GB. 요청과 응답을 합친 양 |
| 규칙 평가 | 초당 1,000번. 요청 수 × (처리한 규칙 수 − 무료 10개) |

네 차원을 더하지 않고 **가장 큰 하나**로 매긴다. 한 시간 평균으로 계산한다. 인용: "The first 10 processed rules are free."

## 2. EKS

| 과금 단위 | 값 | 월 환산 | 리전 | 출처 |
|---|---|---|---|---|
| 클러스터 1개, 시간당(표준 지원) | $0.10 | $73.00 | 서울 | …/AmazonEKS/current/ap-northeast-2/index.json (2026-12-15 발행), https://aws.amazon.com/eks/pricing/ |
| 참고: 연장 지원 | $0.60(표준 0.10 + 추가 0.50) | $438.00 | 서울 | 같은 곳 |

노드(EC2) 값은 따로 붙는다. 인용: "$0.10 per cluster per hour"

## 3. EC2 온디맨드 (리눅스)

과금 단위는 인스턴스 1대의 실행 시간. 초 단위로 매기고 최소 60초.

| 인스턴스 | vCPU | 메모리 | 시간당 | 월 환산 | 리전 |
|---|---|---|---|---|---|
| t3.medium | 2 | 4 GiB | $0.0520 | $37.96 | 서울 |
| m7g.large (Arm) | 2 | 8 GiB | $0.1003 | $73.22 | 서울 |
| m7g.xlarge (Arm) | 4 | 16 GiB | $0.2006 | $146.44 | 서울 |
| m6i.large (x86) | 2 | 8 GiB | $0.1180 | $86.14 | 서울 |
| m6i.xlarge (x86) | 4 | 16 GiB | $0.2360 | $172.28 | 서울 |

- 출처: 단위는 https://aws.amazon.com/ec2/pricing/on-demand/ . 값은 화면 글에 안 보여, 그 페이지가 가리키는 AWS 도메인의 요금 데이터 파일에서 읽음(2026-12-22 발행): `https://b0.p.awsstatic.com/pricing/2.0/meteredUnitMaps/ec2/USD/current/ec2-ondemand-without-sec-sel/Asia%20Pacific%20(Seoul)/Linux/index.json`
- 이 파일은 공개 API 로 안내된 것이 아니다. EC2 의 Bulk API 파일(약 300MB)은 받지 않아 서로 맞춰 보지 못했다.
- t3 는 기준 성능을 넘겨 계속 쓰면 CPU 크레딧 값이 더 붙을 수 있다(Unlimited 모드, 리눅스 vCPU-시간당 $0.05).
- 인용: "by the hour or second (minimum of 60 seconds)"

## 4. Lambda

| 과금 단위 | 값 | 리전 | 출처 |
|---|---|---|---|
| 요청 100만 건 | $0.20 (x86·Arm 같음) | 서울 | …/AWSLambda/current/ap-northeast-2/index.json (2026-12-10 발행) |
| GB-초, x86 | $0.0000166667 (월 60억 GB-초까지) | 서울 | 같은 파일 |
| GB-초, Arm | $0.0000133334 (월 75억 GB-초까지) | 서울 | 같은 파일 |
| 무료 사용량 | 달마다 요청 100만 건 + 400,000 GB-초 | 모든 리전 합산 항목(Global) | 같은 파일, https://aws.amazon.com/lambda/pricing/ |

- GB-초 = 할당한 메모리(GB) × 실행 시간(초). 계산은 1ms 단위.
- 무료 GB-초가 Arm 에도 똑같이 적용되는지: **확인 못 함**(읽은 페이지에 말이 없음).
- 인용: "one million requests and 400,000 GB-seconds per month"

## 5. SQS (표준 큐)

| 과금 단위 | 값 | 리전 | 출처 |
|---|---|---|---|
| 요청 100만 건 | $0.40 (월 1,000억 건까지) | 서울 | …/AWSQueueService/current/ap-northeast-2/index.json (2026-12-10 발행) |
| 무료 사용량 | 달마다 100만 건 | 모든 리전 합산 항목(Global) | 같은 파일, https://aws.amazon.com/sqs/pricing/ |

"요청 하나"의 뜻 (https://aws.amazon.com/sqs/pricing/)
- 보내기·받기·지우기·보임 시간 바꾸기가 **각각** 요청이다. 메시지 하나를 묶지 않고 처리하면 보통 3건(보내기 + 받기 + 지우기, 여기서 계산한 것).
- 내용 64KB 마다 1건. 1MiB 를 한 번에 보내면 16건.
- 요청 하나에 메시지 1~10개를 묶을 수 있다(합쳐서 최대 1MiB).
- 인용: "Every Amazon SQS action counts as a request."

## 6. ElastiCache (노드 기반)

과금 단위는 노드 1대의 시간(1시간 미만도 1시간).

| 노드 | Redis OSS 시간당 | 월 환산 | Valkey 시간당 | 월 환산 | 리전 |
|---|---|---|---|---|---|
| cache.t4g.medium | $0.0940 | $68.62 | $0.0752 | $54.90 | 서울 |
| cache.m7g.large | $0.1920 | $140.16 | $0.1536 | $112.13 | 서울 |

출처: …/AmazonElastiCache/current/ap-northeast-2/index.json (2026-12-10 발행). 복제본도 노드이므로 대수만큼 곱한다. Redis OSS 옛 버전의 연장 지원 추가 요금은 뺐다.

## 7. RDS (단일 AZ, 온디맨드)

과금 단위는 인스턴스 1대의 시간 + 잡아 둔 스토리지 GB-월. PostgreSQL 과 MySQL 값이 같다.

| 항목 | 값 | 월 환산 | 리전 |
|---|---|---|---|
| db.t4g.medium | 시간당 $0.1020 | $74.46 | 서울 |
| db.m7g.large | 시간당 $0.2344 | $171.11 | 서울 |
| db.m7g.xlarge | 시간당 $0.4688 | $342.22 | 서울 |
| db.m7g.2xlarge | 시간당 $0.9376 | $684.45 | 서울 |
| gp3 스토리지 | GB-월당 $0.131 | 100GB 면 $13.10 | 서울 |

출처: …/AmazonRDS/current/ap-northeast-2/index.json (2026-12-18 발행)

## 8. 데이터 전송 (인터넷으로 나가는 쪽)

| 과금 단위 | 값 | 리전 | 출처 |
|---|---|---|---|
| GB당 | 첫 구간(월 10TB까지) $0.126, 무료는 달마다 100GB(서비스·리전 합산, 중국·GovCloud 제외) | 서울 | …/AWSDataTransfer/current/ap-northeast-2/index.json (2026-12-16 발행), 무료 구간은 https://aws.amazon.com/ec2/pricing/on-demand/ |

## 9. Spot

| 내용 | 출처 |
|---|---|
| 온디맨드보다 최대 90% 싸다. 인용: "up to a 90% discount compared to On-Demand prices" | https://aws.amazon.com/ec2/spot/ |

최대치이지 평균이 아니다. 실제 값은 인스턴스·가용 영역·때에 따라 달라진다.

## 10. 한 달의 시간

| 내용 | 출처 |
|---|---|
| 730시간 (365일 × 24시간 ÷ 12달). 인용: "The Calculator assumes 730 hours in a month" | https://aws.amazon.com/calculator/calculator-assumptions/ |

## 시뮬레이터에 옮길 때 단순하게 넘길 것

1. 데이터 전송, NAT, 가용 영역 사이 전송, EBS·로그·백업은 뺀다. 화면에 "뺀 것"으로 적는다.
2. 한 달은 730시간으로 고정하고, 인스턴스는 내내 켜 둔 것으로 친다.
3. LCU 는 새 연결과 처리 바이트 가운데 큰 쪽만 본다(규칙 10개 이하면 규칙 평가는 0).
4. 구간 할인·예약·Savings Plans 는 뺀다. Spot 은 AWS 문구가 최대치뿐이니 할인율을 사용자가 정하는 가정값으로 둔다.
5. SQS 는 메시지당 요청 3건(64KB 이하, 묶지 않음)으로 친다. 무료 사용량은 뺄지 말지 하나로 정한다.
