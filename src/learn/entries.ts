// "알아보기"의 글 (SPEC-011 "항목"). React·브라우저를 모른다
// 한국어 글은 여기에, 영어 글은 entriesEnglish.ts 에 있다(SPEC-021). 원고는 docs/learn/entries.md 와 entries.en.md 다.
// 글을 고칠 때는 두 원고부터 고치고 코드에 옮긴다(다르면 entries.test.ts 가 실패한다)
import { liveOf } from '../language/languageLive'
import { ENGLISH } from './entriesEnglish'

/** 묶음. 목록에 보이는 차례. 보이는 이름은 language/words/learn.ts */
export const ENTRY_GROUPS = ['elements', 'connections', 'kubernetes', 'networking'] as const

export type EntryGroup = (typeof ENTRY_GROUPS)[number]

export type EntryId =
  | 'user'
  | 'loadBalancer'
  | 'eks'
  | 'lambda'
  | 'queue'
  | 'cache'
  | 'db'
  | 'externalApi'
  | 'route53'
  | 'call'
  | 'enqueue'
  | 'deployment'
  | 'pod'
  | 'node'
  | 'service'
  | 'hpa'
  | 'keda'
  | 'clusterAutoscaler'
  | 'karpenter'
  | 'pending'
  | 'podLifecycle'
  | 'readinessProbe'
  | 'rollingUpdate'
  | 'events'
  | 'region'
  | 'availabilityZone'
  | 'vpc'
  | 'subnet'
  | 'routingPolicy'
  | 'healthCheck'
  | 'failover'

export type LearnEntry = {
  readonly id: EntryId
  readonly group: EntryGroup
  readonly name: string
  /** 곁이름: 이 앱에서 그것이 보이는 곳 */
  readonly sub: string
  /** 한 줄 */
  readonly one: string
  /** 역할 */
  readonly role: string
  /** 언제 쓰나 */
  readonly when: string
  /** 주의할 점 */
  readonly care: string
  /** 이 앱에서는: 실제와 다르게 둔 것 */
  readonly here: string
  /** 이어진 항목 1~4개 */
  readonly related: readonly EntryId[]
  /** 공식 문서. 주소는 DOC_SITES 의 것만 */
  readonly doc: { readonly label: string; readonly url: string }
}

/** 공식 문서로 거는 사이트 */
export const DOC_SITES = ['docs.aws.amazon.com', 'aws.amazon.com', 'kubernetes.io', 'keda.sh', 'karpenter.sh'] as const

/** 한 언어의 글 모두. 적힌 차례가 목록의 차례다. 글의 백틱은 원고 그대로다 */
export type EntryTable = { readonly [Id in EntryId]: LearnEntry & { readonly id: Id } }

const KOREAN: EntryTable = {
  user: {
    id: 'user',
    group: 'elements',
    name: '사용자',
    sub: '트래픽 발생원',
    one: '트래픽이 들어오는 곳',
    role: '시스템 밖에서 들어오는 요청의 양과, 그 양이 시간에 따라 변하는 모양을 정한다. 아키텍처가 버티는지는 요청의 꼭대기 값만이 아니라 거기까지 오르는 빠르기에 달려 있다. 자동 확장은 확인 주기와 파드 · 노드가 뜨는 시간만큼 늦게 따라오므로, 같은 꼭대기라도 서서히 오르면 버티고 갑자기 오르면 그사이를 못 따라간다.',
    when: '부하 테스트를 설계할 때 실제 트래픽의 모양부터 정한다. 꾸준한 부하는 처리 한도를, 서서히 오르는 부하는 무너지기 시작하는 지점을, 갑자기 오르는 부하는 확장이 따라오기까지의 공백을, 몰아서 오는 부하는 대기열과 큐가 버퍼로 버티는지를 본다.',
    care: '실제 사용자는 실패하면 다시 시도하고 느리면 떠난다. 그래서 무너진 뒤의 트래픽은 계획한 모양과 달라지고, 재시도가 겹치면 처음보다 커진다. 부하 테스트는 일부가 아니라 전체 경로를, 운영과 같은 구성에서 돌려야 병목이 드러난다.',
    here: '초당 요청 수(꼭대기)와 모양 다섯(일정 · 서서히 · 갑자기 · 계단 · 몰아서)으로 정해진 양을 그대로 보낸다. 둘은 화면 아래의 조작에서 바꾼다. 응답이 느리거나 실패해도 보내는 양은 바뀌지 않는다. 요청은 모두 같은 크기, 같은 종류로 본다.',
    related: ['loadBalancer', 'call', 'hpa'],
    doc: { label: 'Distributed Load Testing on AWS', url: 'https://docs.aws.amazon.com/solutions/latest/distributed-load-testing-on-aws/solution-overview.html' },
  },
  loadBalancer: {
    id: 'loadBalancer',
    group: 'elements',
    name: '로드 밸런서 · ALB',
    sub: '로드 밸런서',
    one: '요청을 뒤의 서버들에 나눈다',
    role: '클라이언트가 붙는 주소 하나를 두고, 리스너 규칙으로 대상 그룹을 골라 그 안의 대상(인스턴스 · IP 주소 · Lambda 함수)에 요청을 나눈다. ALB 는 HTTP 를 읽는 7계층 로드 밸런서라 경로 · 호스트 · 헤더로 규칙을 쓸 수 있다. 헬스 체크를 통과한 대상에만 보낸다.',
    when: '같은 서버를 여러 대 두고 한 주소로 받을 때. 서버를 늘리고 줄이거나 교체하는 동안 클라이언트가 그 변화를 모르게 할 때. EKS 에서는 Ingress 를 만들면 AWS Load Balancer Controller 가 ALB 를 만들고, target type 이 ip 이면 파드를 대상으로 직접 등록한다.',
    care: '기본 라우팅은 round robin 이라 요청마다 걸리는 시간이 크게 다르면 대상마다 부하가 달라진다(least outstanding requests 로 바꿀 수 있다). 유휴 타임아웃의 기본값은 60초이고, 등록 해제된 대상은 기본 300초 동안 진행 중인 요청을 마저 처리한다. 대상 그룹에 등록된 대상이 없으면 503 을 돌려준다. ALB 자신도 트래픽에 맞춰 용량을 늘리므로, 미리 아는 급증에는 용량을 예약(LCU reservation)해 둔다.',
    here: '초당 한도 하나만 있고 넘는 요청은 바로 거절한다. 실제 ALB 에는 공개된 고정 한도가 없어 이 값은 임의다. 뒤가 여럿이면 연결에 적은 비율대로 나눈다. 헬스 체크, 대상 등록과 해제에 걸리는 시간, 연결 수는 보지 않는다.',
    related: ['user', 'service', 'deployment', 'call'],
    doc: { label: 'Application Load Balancer 란', url: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html' },
  },
  eks: {
    id: 'eks',
    group: 'elements',
    name: 'EKS',
    sub: '클러스터 · 캔버스의 틀',
    one: '쿠버네티스 클러스터를 AWS 가 운영해 준다',
    role: '컨트롤 플레인(워크로드를 스케줄하고 클러스터의 상태를 저장하는 부분)을 AWS 가 운영하고, 사용자는 워크로드와 노드를 맡는다. 노드는 관리형 노드 그룹이나 Karpenter 로 띄운 EC2 인스턴스이고, EKS Auto Mode 를 쓰면 노드까지 AWS 가 관리한다.',
    when: '컨테이너 워크로드가 여럿이고 배포 · 확장 · 네트워킹을 쿠버네티스의 오브젝트로 한곳에서 다루려 할 때. 워크로드들이 노드를 나눠 쓰므로 자원을 빈틈없이 채울 수 있다. 함수 몇 개나 서비스 한두 개라면 Lambda 쪽이 운영할 것이 적다.',
    care: '노드를 나눠 쓰므로 한 워크로드가 자리를 차지하면 다른 워크로드의 파드가 Pending 으로 기다린다. 확장은 두 층이다 — 파드 수(HPA · KEDA)가 먼저 늘고, 자리가 모자라면 노드 수(Cluster Autoscaler · Karpenter)가 뒤따른다. 파드마다 IP 주소를 하나씩 받으므로 노드에 놓일 수 있는 파드 수의 상한(maxPods)은 인스턴스 종류가 지원하는 네트워크 인터페이스와 IP 주소의 수에서 나온다.',
    here: '클러스터는 리전마다 하나이고 그 리전의 모든 Deployment 가 그 노드를 나눠 쓴다. 인스턴스 종류를 클러스터에 하나 골라 노드는 모두 그 종류이고, 노드가 줄 수 있는 CPU · 메모리(allocatable)와 파드 수 상한이 그것으로 정해진다. 가용 영역 셋은 노드를 번호 차례로 나눠 보여 주기만 하고 파드를 놓는 데는 쓰지 않는다. 네임스페이스, 노드 그룹 여럿, 컨트롤 플레인의 한도는 없다.',
    related: ['deployment', 'node', 'karpenter', 'clusterAutoscaler'],
    doc: { label: 'Amazon EKS 란', url: 'https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html' },
  },
  lambda: {
    id: 'lambda',
    group: 'elements',
    name: 'Lambda',
    sub: '컴퓨트 · Lambda',
    one: '요청마다 함수를 실행한다',
    role: '요청이 오면 실행 환경 하나가 그 요청 하나를 처리한다. 같은 순간에 처리 중인 요청의 수가 동시 실행(concurrency)이고, 요청이 늘면 Lambda 가 실행 환경을 더 만든다. 서버와 확장을 직접 다루지 않는다.',
    when: '트래픽이 들쭉날쭉하거나 평소에는 거의 없는 일, 큐나 이벤트에 반응하는 일. 쓰지 않을 때 떠 있는 것이 없다. 한 번의 실행에 시간 한도(1,800초)가 있어 그보다 오래 걸리는 일에는 맞지 않고, 늘 일정하게 높은 부하라면 서버를 띄워 두는 쪽과 비용을 견줘 본다.',
    care: '계정의 동시 실행 한도는 리전마다 기본 1,000 이고 그 리전의 함수들이 나눠 쓴다. 한도에 닿거나 늘어나는 속도(함수마다 10초에 실행 환경 1,000개)를 넘으면 요청이 429 로 스로틀된다. 새 실행 환경은 초기화(cold start)를 거치므로 그 요청은 느리고, provisioned concurrency 로 미리 띄워 둘 수 있다. 동시 실행이 늘면 뒤의 DB 연결도 그만큼 는다.',
    here: '동시 실행 수가 곧 처리 한도의 개수이고(개수 1,000 × 동시 처리 1), 넘치는 요청은 대기열에 쌓였다가 타임아웃이 된다. 스로틀 응답(429), cold start, 늘어나는 속도의 한도는 없다. 자동 확장 설정도 없다 — 한도까지는 늘 준비된 것으로 본다.',
    related: ['queue', 'eks', 'db', 'enqueue'],
    doc: { label: 'Lambda 함수의 동시 실행', url: 'https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html' },
  },
  queue: {
    id: 'queue',
    group: 'elements',
    name: '큐 · SQS',
    sub: '큐',
    one: '보내는 쪽과 처리하는 쪽 사이에 메시지를 쌓아 두는 버퍼',
    role: '보내는 쪽은 메시지를 넣고 바로 돌아가고, 처리하는 쪽(워커)이 자기 속도로 꺼내 간다. 두 쪽의 속도와 장애가 서로에게 바로 번지지 않는다. 꺼낸 메시지는 워커가 처리를 마치고 지울 때까지 큐에 남는다.',
    when: '처리가 오래 걸려 응답을 기다리게 할 수 없는 일(영상 변환, 메일 발송, AI 호출). 순간 트래픽이 처리 한도를 넘는 일. 뒤쪽이 잠깐 죽어도 요청을 잃으면 안 되는 일.',
    care: '넣는 속도가 꺼내는 속도보다 계속 빠르면 대기 시간이 끝없이 는다 — 큐는 넘친 것을 미룰 뿐 처리 한도를 늘리지 않는다. 표준 큐는 at-least-once 라 같은 메시지가 두 번 올 수 있어 처리가 멱등이어야 하고, 순서는 FIFO 큐에서만 지켜진다. 꺼낸 메시지는 visibility timeout(기본 30초) 동안 다른 워커에게 보이지 않다가, 그 안에 지우지 않으면 다시 보인다 — 처리가 그보다 길면 같은 일을 두 번 한다. 거듭 실패하는 메시지는 dead-letter queue 로 빼낸다.',
    here: '쌓인 건수와 대기 시간(쌓인 것 ÷ 꺼내는 속도)만 본다. 꺼낸 일이 실패하면 큐에 그대로 남아 다음 걸음에 다시 꺼낼 수 있다. 중복 전달, visibility timeout, dead-letter queue, 메시지 보존 기간(기본 4일)은 없다.',
    related: ['enqueue', 'lambda', 'keda', 'deployment'],
    doc: { label: 'Amazon SQS 란', url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/welcome.html' },
  },
  cache: {
    id: 'cache',
    group: 'elements',
    name: '캐시 · ElastiCache',
    sub: '캐시',
    one: '자주 읽는 값을 메모리에 둔다',
    role: 'DB 에서 읽은 결과를 메모리에 두고, 같은 읽기에는 DB 까지 가지 않고 답한다. 캐시에 있으면 적중(hit), 없으면 놓침(miss)이고 놓친 읽기만 DB 로 간다. ElastiCache 는 Valkey · Redis OSS · Memcached 엔진을 관리형으로 제공한다.',
    when: '읽기가 쓰기보다 훨씬 많고 같은 값을 여러 번 읽는 일(상품 정보, 프로필, 설정). 값이 조금 오래되어도 되는 일. DB 의 읽기 부하를 덜어 전체 처리 한도를 올리려 할 때 — 적중률이 70% 면 DB 는 읽기의 30% 만 받는다.',
    care: 'lazy loading(놓쳤을 때 DB 에서 읽어 캐시에 쓴다)은 DB 가 바뀌어도 캐시가 그대로라 오래된 값을 준다 — write-through 나 TTL 로 줄인다. 캐시가 비면(재시작, 노드 교체, 한꺼번에 만료) 놓친 읽기가 모두 DB 로 몰려, 캐시가 있다고 보고 잡은 DB 용량이 버티지 못한다. 적중률은 정하는 값이 아니라 키의 분포와 TTL 에서 나오는 결과다.',
    here: '적중률을 값 하나로 고정해 두고, 놓친 것만 DB 로 흐른다. 캐시가 비었다가 차는 과정, TTL, 메모리 한도와 축출(eviction), 쓰기 경로는 없다.',
    related: ['db', 'call', 'deployment'],
    doc: { label: 'ElastiCache 캐싱 전략', url: 'https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html' },
  },
  db: {
    id: 'db',
    group: 'elements',
    name: 'DB · RDS',
    sub: 'DB · RDS 작게 · 보통 · 크게',
    one: '관계형 데이터베이스',
    role: '관리형 관계형 데이터베이스다. 엔진(MySQL · PostgreSQL · MariaDB 등)은 그대로 쓰고 백업 · 패치 · 장애 감지와 복구를 AWS 가 맡는다. Multi-AZ 로 다른 가용 영역에 대기 인스턴스를 두고, 읽기 전용 복제본(read replica)으로 읽기를 나눌 수 있다.',
    when: '트랜잭션과 조인이 필요한 데이터, 일관성이 중요한 데이터. 대부분의 서비스에서 상태가 있는 마지막 층이고, 그래서 앞의 것들을 다 늘린 뒤에 남는 병목이 되기 쉽다.',
    care: '컴퓨트처럼 수십 초 안에 늘릴 수 없다 — 인스턴스 클래스를 바꾸면 다운타임이 따르고, 읽기 복제본은 쓰기를 늘려 주지 않는다. 동시 연결 수에 한도가 있고(max_connections 의 기본값은 인스턴스의 메모리에서 계산된다), 앞의 파드나 Lambda 가 늘면 연결도 같이 늘어 DB 가 먼저 막힌다. 연결 풀이나 RDS Proxy 로 연결을 나눠 쓴다.',
    here: '동시 처리 수와 한 건에 걸리는 시간으로 처리 한도가 정해진다(작게 8 · 보통 16 · 크게 32 는 임의의 값이다). 읽기와 쓰기를 가르지 않고, 복제본 · 장애 조치 · 연결 수 한도 · 락은 없다. 자동으로 늘지 않는다.',
    related: ['cache', 'call', 'lambda', 'deployment'],
    doc: { label: 'Amazon RDS 란', url: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html' },
  },
  externalApi: {
    id: 'externalApi',
    group: 'elements',
    name: '외부 API',
    sub: '외부 API · 외부 AI API',
    one: '밖의 서비스 호출과 그 한도',
    role: '내가 운영하지 않는 서비스(결제, 메일, AI 모델)를 HTTP 로 부르는 자리다. 공급자가 정한 한도(분당 요청 수 등)가 있고, 넘으면 처리하지 않고 429 Too Many Requests 로 거절한다. 한도는 흔히 token bucket 으로 구현된다 — 정해진 속도로 토큰이 차고 요청 하나가 토큰 하나를 쓴다.',
    when: '직접 만들기 어려운 기능을 사 올 때. 아키텍처에서는 내가 늘릴 수 없는 고정된 처리 한도로 다룬다 — 파드를 늘려도 이 한도는 그대로다. 한도보다 많은 일이 몰릴 수 있으면 앞에 큐를 두고 워커 수로 호출 속도를 한도 아래로 맞춘다.',
    care: '응답이 느린 API 를 동기로 부르면 그 시간만큼 부르는 쪽의 동시 처리 자리가 묶인다 — 타임아웃을 두고, 오래 걸리는 것은 큐 뒤로 보낸다. 거절된 요청을 바로 다시 보내면 한도를 더 넘길 뿐이므로, 재시도는 간격을 늘려 가며(exponential backoff) 한다.',
    here: '분당 한도와 한 건에 걸리는 시간만 있다. 한도는 고르게 나눈 속도(분당 한도 ÷ 60)로 매 순간 적용되고 넘는 것은 바로 거절한다. 버스트 허용, 하루 한도, 비용, 공급자 쪽의 장애는 없다.',
    related: ['call', 'queue', 'enqueue', 'lambda'],
    doc: { label: 'API Gateway 요청 스로틀링', url: 'https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html' },
  },
  route53: {
    id: 'route53',
    group: 'elements',
    name: 'Route 53',
    sub: '나누는 곳',
    one: '이름을 풀어 사용자를 리전으로 보낸다',
    role: 'Route 53 은 AWS 의 DNS 서비스다. 도메인 이름에 대한 질의에 IP 주소로 답한다. 별칭(alias) 레코드는 로드 밸런서 같은 AWS 자원을 가리키고, Route 53 은 그 자원의 IP 주소로 답한다. 같은 이름에 레코드를 여럿 두면 라우팅 정책에 따라 그 가운데 하나를 골라 답한다. 요청은 Route 53 을 지나가지 않는다 — 클라이언트는 받은 답의 주소로 바로 붙는다.',
    when: '같은 서비스를 여러 리전에 두고 사용자를 어느 리전으로 보낼지 정할 때 쓴다. 지연이 낮은 리전으로 보내거나, 비율로 나누거나, 한 리전이 죽었을 때 다른 리전으로 넘길 수 있다. 리전이 하나여도 도메인 이름을 로드 밸런서에 잇는 데 쓴다.',
    care: 'DNS 의 답은 리졸버와 클라이언트가 TTL 동안 캐시한다. 답을 바꿔도 이미 받아 간 쪽은 TTL 이 끝날 때까지 옛 주소로 붙고, TTL 을 지키지 않는 리졸버도 있다. ELB 를 가리키는 별칭 레코드의 TTL 은 60초로 정해져 있어 바꿀 수 없다.',
    here: '사용자와 리전 사이에 놓는 블록이고 틀 밖에 있다. 한도도 걸리는 시간도 없고 실패하지 않으며, 계산은 사용자가 고른 리전의 요소를 바로 부른 것으로 친다. 레코드는 리전마다 하나이고 정책은 지연 기반 · 가중치 · 장애 조치 셋이다. 질의의 비용과 한도, 리졸버마다 캐시가 다르게 끝나는 것은 세지 않는다.',
    related: ['routingPolicy', 'healthCheck', 'failover', 'region'],
    doc: { label: 'What is Amazon Route 53?', url: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/Welcome.html' },
  },
  call: {
    id: 'call',
    group: 'connections',
    name: '호출',
    sub: '연결 · 실선',
    one: '응답을 기다리는 요청',
    role: '부르는 쪽이 요청을 보내고 응답이 올 때까지 기다리는 동기 연결이다. 기다리는 동안 부르는 쪽의 동시 처리 자리 하나가 묶여 있다. 그래서 뒤가 느려지면 앞의 한 건이 길어지고, 앞의 처리 한도가 같이 준다.',
    when: '응답이 있어야 다음을 할 수 있는 일 — 조회, 결제 승인, 인증. 결과를 바로 돌려줄 필요가 없는 일은 넣기와 꺼내기로 바꿔 뒤의 속도에서 떼어 낸다.',
    care: '타임아웃이 없으면 뒤의 장애가 앞의 자리를 모두 묶어 장애가 거슬러 번진다. 재시도는 일시적인 실패에는 듣지만 과부하일 때는 부하를 더한다 — 재시도 r 번이면 최악에 (r+1)배이고, 호출이 여러 층이면 층마다 곱해진다. 재시도는 횟수를 정해 두고 exponential backoff 로 간격을 늘리며, 여러 번 해도 결과가 같은(멱등) 연산에만 쓴다.',
    here: '연결마다 비율 · 타임아웃(기본 3초) · 재시도(기본 0번)를 둔다. 재시도는 기다림 없이 바로 다시 보낸 것으로 계산해, 뒤의 실패 비율이 f 이면 흐르는 양이 1 + f + … + f^r 배가 된다. backoff, jitter, circuit breaker 는 없다. 같은 리전 안의 네트워크 지연은 0 이고, 리전을 건너는 호출에만 리전 사이의 왕복 지연이 응답 시간에 더해진다.',
    related: ['enqueue', 'externalApi', 'loadBalancer', 'service'],
    doc: { label: '재시도와 백오프 패턴 — AWS Prescriptive Guidance', url: 'https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/retry-backoff.html' },
  },
  enqueue: {
    id: 'enqueue',
    group: 'connections',
    name: '넣기와 꺼내기',
    sub: '연결 · 점선',
    one: '큐를 사이에 두고 기다리지 않는 길',
    role: '보내는 쪽은 큐에 메시지를 넣고(send) 처리 결과를 기다리지 않는다. 처리하는 쪽은 큐에서 받아(receive) 일하고, 끝나면 지운다(delete). 두 쪽이 같은 시각에 살아 있을 필요가 없고, 뒤가 느려도 앞의 응답 시간은 그대로다.',
    when: '사용자가 결과를 바로 볼 필요가 없는 일(알림, 변환, 집계, 느린 외부 API 호출). 들어오는 양의 꼭대기를 펴서 뒤가 평균 속도로만 처리하면 되게 할 때. 결과가 필요하면 나중에 조회하거나 따로 알려 주는 길을 만들어야 한다.',
    care: '실패가 부른 쪽으로 돌아오지 않으므로 큐에 쌓인 건수와 가장 오래된 메시지의 나이를 따로 지켜봐야 한다. 지우기 전에 워커가 죽으면 visibility timeout 뒤에 메시지가 다시 보여 같은 일이 두 번 실행될 수 있다 — 처리는 멱등이어야 한다. 받을 때는 long polling(최대 20초)으로 빈 응답을 줄인다.',
    here: '넣기는 앞 요소가 처리한 양 × 비율만큼 큐에 쌓고, 꺼내기는 워커가 호출로 받은 일을 먼저 한 뒤 남는 한도만큼 꺼낸다. 타임아웃과 재시도는 이 연결에 쓰이지 않는다. 넣기 자체의 실패와 지연, 한 번에 받는 묶음의 크기, 폴링 주기는 없다.',
    related: ['queue', 'call', 'keda', 'lambda'],
    doc: { label: 'SQS visibility timeout', url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html' },
  },
  deployment: {
    id: 'deployment',
    group: 'kubernetes',
    name: 'Deployment',
    sub: 'EKS 컴퓨트',
    one: '같은 파드를 몇 개 띄워 둘지 선언하는 오브젝트',
    role: 'replicas 를 적어 두면 컨트롤러가 ReplicaSet 을 통해 실제 파드 수를 그 수에 맞춘다. 파드가 죽으면 새로 만들고, 수를 바꾸면 만들거나 없앤다. 파드 템플릿(이미지 등)을 바꾸면 새 ReplicaSet 으로 조금씩 옮기는 롤링 업데이트를 한다.',
    when: '상태를 파드 안에 두지 않는 서버 — API 서버, 큐에서 꺼내 일하는 워커. 파드마다 고유한 이름과 디스크가 필요하면 StatefulSet, 노드마다 하나씩이면 DaemonSet 이다.',
    care: '파드는 요청한 CPU · 메모리(requests)만큼의 자리가 노드에 있어야 놓인다. 자리가 없으면 Pending 으로 기다리고 노드가 늘어야 풀린다. 놓인 뒤에도 이미지를 받고 준비(readiness)가 끝나야 트래픽을 받으므로, replicas 를 올린 시각과 처리 한도가 오르는 시각 사이에 틈이 있다. 롤링 업데이트 동안에는 기본값으로 원하는 수의 25% 까지 모자라거나(maxUnavailable) 더 뜰(maxSurge) 수 있다.',
    here: '파드 하나의 처리 한도는 파드당 동시 처리 수 ÷ 한 건에 걸리는 시간이고, 요청량(requests.cpu · requests.memory)은 노드에서 차지하는 자리만 정한다 — CPU 요청을 늘려도 처리 한도는 그대로다. limits 는 없다. 파드가 뜨고 준비되고 끝나는 시간은 값 셋이다(파드의 한살이). 새 버전으로 바꾸는 것은 묶음 "배포"에서 건다(롤링 배포). 파드의 죽음과 재시작, 한 번 준비된 파드의 readiness 실패는 없다.',
    related: ['pod', 'service', 'hpa', 'pending'],
    doc: { label: 'Kubernetes — Deployments', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/' },
  },
  pod: {
    id: 'pod',
    group: 'kubernetes',
    name: 'Pod',
    sub: '클러스터 칸의 작은 네모',
    one: '컨테이너가 도는 가장 작은 단위',
    role: '쿠버네티스가 만들고 관리하는 가장 작은 배포 단위다. 컨테이너 하나 이상이 네트워크와 스토리지를 함께 쓰고, 늘 같은 노드에 같이 놓인다. 파드마다 자기 IP 주소를 받는다.',
    when: '파드를 직접 만드는 일은 드물다 — Deployment 같은 워크로드 오브젝트가 템플릿으로 찍어 낸다. 한 파드에 컨테이너를 여럿 두는 것은 서로 떼어 놓을 수 없을 때(프록시, 로그 수집 같은 사이드카)이고, 따로 확장해야 하는 것은 다른 파드로 둔다.',
    care: '파드는 언제든 사라질 수 있는 것으로 다룬다 — 노드가 줄거나 교체되면 다른 노드에 새 파드(새 IP 주소)로 다시 만들어진다. 그래서 상태를 파드 안에 두지 않고, 주소는 Service 로 받는다. phase 가 Running 이어도 컨테이너가 준비(Ready)되어야 트래픽을 받는다. requests 는 놓일 자리를 정하는 값이고 실제 사용량과 다르다.',
    here: '파드의 상태는 다섯이다 — Pending(놓일 자리 없음), ContainerCreating(놓였고 뜨는 중), Running 0/1(떴지만 준비 전), Running 1/1(준비됨, 처리 한도에 들어감), Terminating(지워지는 중). 한 Deployment 의 파드는 요청량이 모두 같다. 죽음과 재시작, 축출(eviction), 컨테이너 여럿은 없다.',
    related: ['deployment', 'node', 'pending', 'podLifecycle'],
    doc: { label: 'Kubernetes — Pods', url: 'https://kubernetes.io/docs/concepts/workloads/pods/' },
  },
  node: {
    id: 'node',
    group: 'kubernetes',
    name: 'Node',
    sub: '클러스터 칸의 상자',
    one: '파드가 놓이는 서버(EKS 에서는 EC2 인스턴스)',
    role: '파드를 실제로 실행하는 머신이다(가상 머신이거나 물리 머신). 노드의 kubelet 이 자기에게 배정된 파드의 컨테이너를 띄우고 상태를 컨트롤 플레인에 알린다. 노드마다 파드에 내줄 수 있는 CPU · 메모리의 양이 있고, 스케줄러는 놓인 파드들의 requests 합이 그 양을 넘지 않게 한다.',
    when: '노드의 수와 크기는 비용과 여유 사이의 선택이다. 큰 노드 몇 대는 빈틈없이 채우기 쉽지만 한 대가 빠질 때 잃는 것이 크고, 작은 노드 여러 대는 그 반대다. 평소에 빈자리를 얼마나 두느냐가 갑작스러운 확장의 빠르기를 정한다 — 빈자리가 있으면 파드가 바로 놓이고, 없으면 노드가 뜨기를 기다린다.',
    care: '노드가 뜨는 것(인스턴스 시작, 클러스터 합류, 이미지 받기)은 파드가 뜨는 것보다 오래 걸려 파드 확장보다 한 박자 늦다. 실제 사용량이 낮아도 requests 합이 차면 스케줄러는 더 놓지 않는다. CPU · 메모리가 남아도 파드 수가 maxPods 에 닿으면 더 놓이지 않는다. EKS 의 기본 계산은 네트워크 인터페이스 수 × (인터페이스당 IPv4 주소 수 − 1) + 2 이다.',
    here: '노드는 모두 클러스터에서 고른 인스턴스 종류다. 놓인 파드의 요청량 합이 줄 수 있는 CPU · 메모리를 넘지 않고 파드 수가 상한 안일 때만 더 놓인다. 줄 수 있는 양은 그 종류의 vCPU · 메모리에서 kubelet 의 몫(kube-reserved)과 eviction 기준 100Mi 를 뺀 계산값이다. 커널이 잡는 메모리와 DaemonSet(aws-node · kube-proxy 등)의 요청량은 빼지 않아 실제 노드보다 조금 넉넉하다. 노드의 장애와 교체는 없다.',
    related: ['pod', 'pending', 'karpenter', 'clusterAutoscaler'],
    doc: { label: 'Kubernetes — Nodes', url: 'https://kubernetes.io/docs/concepts/architecture/nodes/' },
  },
  service: {
    id: 'service',
    group: 'kubernetes',
    name: 'Service',
    sub: '연결의 이름표 "Service N/M"',
    one: '파드들 앞의 고정 주소',
    role: '레이블 셀렉터로 고른 파드 묶음 앞에 변하지 않는 가상 IP(ClusterIP)와 DNS 이름을 둔다. 파드가 바뀔 때마다 컨트롤 플레인이 EndpointSlice 를 고쳐 지금의 파드 IP 주소 목록을 유지하고, 요청은 그 가운데 ready 인 엔드포인트로 간다.',
    when: '파드를 부르는 쪽이 있으면 늘 쓴다 — 파드의 IP 주소는 다시 만들어질 때마다 바뀌어 직접 부를 수 없다. 클러스터 밖에서 받으려면 type LoadBalancer 나 Ingress 로 로드 밸런서를 앞에 둔다. 큐에서 꺼내기만 하는 워커는 불리는 일이 없어 Service 가 필요 없다.',
    care: '엔드포인트의 ready 는 "요청을 받을 수 있고(serving) 내려가는 중(terminating)이 아니다"라는 뜻이다. 파드가 지워질 때는 엔드포인트가 terminating 이 되어 대상에서 빠지고, 컨테이너는 종료 유예 시간(기본 30초) 안에 끝난다 — 그 안에 진행 중인 요청을 마치게 한다. Service 는 요청을 나눌 뿐 파드마다 얼마나 바쁜지는 보지 않는다.',
    here: 'Deployment 로 들어오는 호출의 끝에 "Service N/M"(준비된 파드 수 / replicas)으로만 보인다. 들어온 양은 준비된(Running 1/1) 파드에 고르게 나뉘고, Terminating 인 파드는 받지 않으며 수에도 들지 않는다. ClusterIP · DNS · 포트, Service 의 종류, 파드마다 다른 부하는 없다.',
    related: ['deployment', 'pod', 'loadBalancer', 'call'],
    doc: { label: 'Kubernetes — Service', url: 'https://kubernetes.io/docs/concepts/services-networking/service/' },
  },
  hpa: {
    id: 'hpa',
    group: 'kubernetes',
    name: 'HPA',
    sub: '파드 확장 · 사용률 기준',
    one: '지표를 보고 Deployment 의 replicas 를 바꾸는 컨트롤러',
    role: '주기(기본 15초)마다 지표를 읽어 원하는 수 = ceil(지금 수 × 지금 값 ÷ 목표 값)을 구하고 replicas 를 고친다. 그 비율이 1 에서 10% 안이면 그대로 둔다(tolerance). 지표는 CPU 사용률 같은 resource 지표 말고도 커스텀 지표와 외부 지표를 쓸 수 있다.',
    when: '부하가 CPU 사용률이나 요청 수에 비례하는 서버. 트래픽이 시간에 따라 오르내리고, 파드가 수십 초 안에 뜨는 서비스. 큐에 쌓인 일의 양으로 늘려야 하는 워커에는 KEDA 가 맞다.',
    care: '늘린 파드는 놓이고 뜨는 시간이 지나야 일한다 — 그사이는 못 따라간다. 늘릴 때는 기본으로 15초마다 지금 수의 100% 와 4개 가운데 큰 쪽까지만 늘린다. 줄일 때는 지난 300초 동안의 권고 가운데 가장 큰 값을 따라 천천히 준다(stabilization window). CPU 같은 resource 지표는 도는 파드가 있어야 잴 수 있어 0개까지 줄이지 못한다 — minReplicas 0 은 object · external 지표에서만 된다(Kubernetes v1.37 부터 베타).',
    here: '지표는 사용률(들어오는 양 ÷ 처리 한도) 하나이고, 확인할 때 앞 걸음의 값만 본다(주기 동안의 평균을 내지 않는다). 원하는 수는 준비된(Running 1/1) 파드 수로 계산하고, 뜨는 중 · 준비 전이거나 Pending 인 파드는 이미 만든 것으로 센다. Terminating 인 파드는 세지 않는다. minReplicas 는 1 이상이어야 한다.',
    related: ['deployment', 'keda', 'pending', 'karpenter'],
    doc: { label: 'Kubernetes — Horizontal Pod Autoscaling', url: 'https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/' },
  },
  keda: {
    id: 'keda',
    group: 'kubernetes',
    name: 'KEDA',
    sub: '파드 확장 · 큐에 쌓인 것 기준',
    one: '큐 길이 같은 이벤트로 파드를 0개까지 줄이고 늘린다',
    role: '큐에 쌓인 메시지 수 같은 바깥의 지표를 읽어 워크로드를 확장하는 컴포넌트다. HPA 를 대신하지 않고 같이 일한다 — 0개와 1개 사이는 KEDA 오퍼레이터가 정하고, 1개부터는 KEDA 가 내준 외부 지표로 HPA 가 계산한다. ScaledObject 에 대상과 트리거(SQS · Kafka 등)를 적는다.',
    when: '큐에서 꺼내 일하는 워커 — 사용률보다 쌓인 일의 양이 필요한 파드 수를 직접 말해 준다. 일이 없을 때 0개로 줄여 두고 싶은 워크로드. 요청을 바로 받아야 하는 API 서버는 0개에서 깨어나는 동안 응답할 파드가 없으므로 0개까지 줄이는 데 맞지 않는다.',
    care: '0개에서는 pollingInterval(기본 30초)마다 지표를 보므로, 첫 메시지는 그 주기에 파드와 노드가 뜨는 시간을 더한 만큼 기다린다. 마지막으로 일이 있던 때부터 cooldownPeriod(기본 300초)가 지나야 0개로 줄인다. maxReplicaCount(기본 100)를 뒤의 한도(DB 연결 수, 외부 API 한도)에 맞춰 두지 않으면 워커가 늘어 뒤를 무너뜨린다. CPU · 메모리 트리거로는 0개까지 줄일 수 없다.',
    here: '지표는 이 Deployment 가 꺼내 오는 큐와 자기 대기열에 쌓인 건수에 처리 중인 건수를 더한 것 하나다. 원하는 수는 올림(그 건수 ÷ 파드 하나가 맡을 건수)이고, 0개에서 깨우는 주기와 1개부터의 확인 주기를 따로 둔다. 트리거 여럿, 지표 조회의 실패, ScaledJob 은 없다.',
    related: ['hpa', 'queue', 'enqueue', 'deployment'],
    doc: { label: 'KEDA — Concepts', url: 'https://keda.sh/docs/latest/concepts/' },
  },
  clusterAutoscaler: {
    id: 'clusterAutoscaler',
    group: 'kubernetes',
    name: 'Cluster Autoscaler',
    sub: '노드 확장 · Cluster Autoscaler',
    one: '노드 그룹의 노드 수를 늘리고 줄인다',
    role: '주기(기본 10초)마다 스케줄러가 놓지 못한 파드를 찾고, 노드 그룹마다 "노드를 더하면 이 파드가 놓이는가"를 모의로 계산해 되는 그룹의 원하는 수를 올린다. AWS 에서 노드 그룹은 EC2 Auto Scaling group 이고, 인스턴스를 실제로 띄우는 것은 그 그룹이다. CPU 사용률은 보지 않는다 — 보는 것은 놓이지 못한 파드와 requests 다.',
    when: '노드의 크기와 종류를 노드 그룹으로 미리 정해 두고 그 틀 안에서 수만 조절하려 할 때. 관리형 노드 그룹과 함께 쓴다. 워크로드마다 필요한 인스턴스가 제각각이면 노드 그룹이 늘어나 다루기 어려워지고, 그때는 Karpenter 가 맞다.',
    care: '한 노드 그룹의 노드는 스케줄링에 같은 조건(레이블, taint, 자원)이어야 한다 — 모의 계산을 그룹의 첫 인스턴스 종류로 하기 때문이다. 줄일 때는 requests 합이 노드 용량의 50% 아래인 노드를, 10분 동안 계속 필요 없을 때 지운다. 노드를 더한 뒤 10분 동안은 줄이기를 검토하지 않는다.',
    here: 'Pending 파드가 생기면 "부르기까지"(기본 10초) 뒤에 필요한 만큼 노드를 부르고, "노드가 뜨는 시간"(어림한 값 180초) 뒤에 쓸 수 있다. 빈 노드는 "빈 노드를 지우기까지"(기본 600초) 뒤에 지운다. 노드 그룹은 하나이고, 파드를 옮겨 노드를 비우는 일과 사용률 임계값은 없다 — 비어야만 지운다.',
    related: ['karpenter', 'node', 'pending', 'eks'],
    doc: { label: 'EKS 모범 사례 — Cluster Autoscaler', url: 'https://docs.aws.amazon.com/eks/latest/best-practices/cas.html' },
  },
  karpenter: {
    id: 'karpenter',
    group: 'kubernetes',
    name: 'Karpenter',
    sub: '노드 확장 · Karpenter',
    one: 'Pending 파드를 보고 맞는 노드를 바로 띄운다',
    role: '스케줄러가 unschedulable 로 표시한 파드를 지켜보다가, 그 파드들의 requests 와 스케줄링 제약(nodeSelector · affinity · toleration · topology spread)을 모아 그것을 담을 노드를 직접 만든다. 노드 그룹을 거치지 않고, NodePool 에 적힌 범위(인스턴스 종류, 영역, 스팟 · 온디맨드) 안에서 고른다. 필요 없어진 노드는 비우고 지운다.',
    when: '워크로드의 크기와 요구가 다양해 노드 그룹을 일일이 만들기 어려울 때. 파드에 맞는 크기의 인스턴스를 그때그때 고르게 하고 싶을 때. 파드를 더 싼 구성으로 모아(consolidation) 비용을 줄이려 할 때.',
    care: '대기 파드를 묶어서 한 번에 계산한다 — 새 대기 파드가 1초 동안 없으면 묶음을 닫고, 계속 와도 10초에서 닫는다. consolidation 은 기본으로 켜져 있고(WhenEmptyOrUnderutilized) 돌고 있는 파드를 다른 노드로 옮기므로, 중단되면 안 되는 파드는 PodDisruptionBudget 이나 `karpenter.sh/do-not-disrupt` 로 막는다. NodePool 의 limits 에 닿으면 노드를 더 만들지 않아 파드가 Pending 으로 남는다.',
    here: 'Pending 파드가 생기면 "부르기까지"(기본 1초) 뒤에 노드를 부르고 "노드가 뜨는 시간"(어림한 값 60초) 뒤에 쓸 수 있다. 노드는 클러스터에서 고른 인스턴스 종류 하나라, 파드에 맞춰 인스턴스를 고르는 일이 없다. 빈 노드만 지우고(기본 0초 뒤), 파드를 옮겨 모으는 consolidation 과 스팟 중단은 없다 — 노드 최대가 limits 의 자리를 대신한다.',
    related: ['clusterAutoscaler', 'pending', 'node', 'eks'],
    doc: { label: 'Karpenter — Concepts', url: 'https://karpenter.sh/docs/concepts/' },
  },
  pending: {
    id: 'pending',
    group: 'kubernetes',
    name: 'Pending',
    sub: '클러스터 칸의 주황 점선',
    one: '만들어졌지만 놓일 노드가 없는 파드',
    role: '파드가 API 에는 만들어졌지만 아직 돌지 못하는 상태다. 스케줄러는 파드마다 조건에 맞는 노드를 거르고(filtering) 점수를 매겨(scoring) 하나에 배정하는데, 맞는 노드가 하나도 없으면 파드는 배정되지 않은 채 남는다. 가장 흔한 까닭은 어느 노드에도 requests 만큼의 자리가 없는 것이다.',
    when: '고르는 것이 아니라 읽는 신호다. Pending 이 잠깐 생겼다 풀리는 것은 노드 확장이 일하고 있다는 뜻이다 — Cluster Autoscaler 와 Karpenter 는 바로 이 파드를 보고 노드를 늘린다. 풀리지 않고 남으면 노드가 최대에 닿았거나 조건(nodeSelector, taint, 영역)에 맞는 노드를 만들 수 없는 것이다.',
    care: 'Pending 인 파드는 처리 한도에 들어가지 않으므로 replicas 가 올랐어도 버티는 힘은 그대로다. 까닭은 `kubectl describe pod` 에 나오는 스케줄러의 메시지에 적혀 있다. Kubernetes 의 phase 로는 노드에 놓인 뒤 이미지를 받는 동안도 Pending 이어서, 놓이지 못한 것인지 뜨는 중인지는 PodScheduled 조건으로 가른다.',
    here: 'Pending 은 놓일 노드가 없다는 뜻 하나로만 쓰고, 놓인 뒤 뜨는 동안은 ContainerCreating 으로 따로 부른다(그 뒤의 상태는 파드의 한살이). 까닭도 자리 부족 하나다 — 어느 노드에 놓아도 CPU · 메모리의 요청량 합이 줄 수 있는 양을 넘거나 파드 수 상한에 닿고, 새 노드가 아직 뜨는 중이거나 노드 최대에 닿았을 때 생긴다. 다른 Deployment 가 자리를 차지해서 생기는 것도 이 경우다. 요청량이 빈 노드의 줄 수 있는 양보다 큰 파드는 노드를 부르지 않고 계속 Pending 으로 남는다.',
    related: ['pod', 'node', 'karpenter', 'clusterAutoscaler'],
    doc: { label: 'Kubernetes — Scheduler', url: 'https://kubernetes.io/docs/concepts/scheduling-eviction/kube-scheduler/' },
  },
  podLifecycle: {
    id: 'podLifecycle',
    group: 'kubernetes',
    name: '파드의 한살이',
    sub: 'Pod lifecycle',
    one: '파드가 만들어져 요청을 받고 지워지기까지 거치는 상태',
    role: '파드가 만들어지면 스케줄러가 노드를 정하고, 그 노드의 kubelet 이 이미지를 받아 컨테이너를 띄우고, 준비 확인을 지나면 Service 의 요청을 받는다. 지워질 때는 바로 사라지지 않고 TERM 신호를 받아 하던 일을 마친 뒤 끝난다. `kubectl get pods` 의 STATUS 는 이 과정의 어디인지를 보이는 글자이고, READY 는 준비된 컨테이너의 수다.',
    when: '고르는 것이 아니라 읽는 것이다. 파드를 늘렸는데 버티는 힘이 바로 오르지 않거나 줄였는데 노드가 비지 않을 때, 파드가 어느 상태에 머물러 있는지를 보면 까닭이 갈린다 — `Pending` 이면 놓일 노드가 없고, `ContainerCreating` 이면 이미지를 받거나 컨테이너를 띄우는 중이며, `0/1 Running` 이면 준비 확인을 기다리고, `Terminating` 이면 끝나는 중이다.',
    care: 'STATUS 의 글자는 phase 가 아니다. phase 는 `Pending` · `Running` · `Succeeded` · `Failed` · `Unknown` 다섯뿐이고, `ContainerCreating` 인 파드의 phase 는 아직 `Pending` 이며 `Terminating` 은 지우는 시각(`deletionTimestamp`)이 적힌 파드에 붙는 글자다. `Running` 은 컨테이너가 돈다는 뜻일 뿐 준비됐다는 뜻이 아니다. 지워지는 파드는 `terminationGracePeriodSeconds`(기본 30초) 안에 끝나지 않으면 강제로 꺼지고, 끝날 때까지 노드의 자리를 차지한다.',
    here: '상태는 다섯이다 — `Pending`(놓일 노드가 없음) · `ContainerCreating`("파드가 뜨는 시간" 동안) · `Running 0/1`("준비까지" 동안) · `Running 1/1`(요청을 받음) · `Terminating`("끝나는 시간" 동안). 요청은 `Running 1/1` 인 파드만 받고, `Terminating` 인 파드는 replicas 에 들지 않지만 노드의 자리는 차지한다. 이미지를 받는 시간은 "파드가 뜨는 시간"에 들어 있고, 계속 죽는 파드(`CrashLoopBackOff`)와 초기화 컨테이너는 없다.',
    related: ['pod', 'pending', 'readinessProbe', 'service'],
    doc: { label: 'Kubernetes — Pod Lifecycle', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/' },
  },
  readinessProbe: {
    id: 'readinessProbe',
    group: 'kubernetes',
    name: '준비 확인',
    sub: 'readinessProbe',
    one: '컨테이너가 요청을 받을 준비가 됐는지를 kubelet 이 주기적으로 묻는다',
    role: 'kubelet 은 readinessProbe 에 적힌 방법(HTTP 요청, TCP 연결, 명령 실행)으로 컨테이너를 주기적으로 확인한다. 성공하면 파드가 Ready 가 되어 Service 의 엔드포인트에 ready 로 실리고, 실패가 이어지면 Ready 가 아니게 되어 요청이 가지 않는다. 컨테이너를 다시 띄우지는 않는다 — 요청을 보낼지 말지만 정한다.',
    when: '컨테이너가 뜬 뒤 요청을 받기까지 시간이 걸리는 앱이면 붙인다. 롤링 업데이트는 새 파드가 Ready 가 되어야 옛 파드를 지우므로, 준비 확인이 있어야 아직 받지 못하는 파드로 갈아 끼우는 일이 없다. 기본값은 `periodSeconds` 10초 · `timeoutSeconds` 1초 · `failureThreshold` 3 · `successThreshold` 1 이고 `initialDelaySeconds` 는 0초다.',
    care: 'readinessProbe 가 없으면 컨테이너가 돌기 시작한 때 바로 Ready 로 친다 — 앱이 아직 받지 못해도 요청이 간다. 있으면 처음 확인이 성공하기 전에는 Ready 가 아니다. livenessProbe 와는 하는 일이 다르다: liveness 가 실패하면 컨테이너를 다시 띄우고, readiness 가 실패하면 요청만 끊는다.',
    here: '값 하나 "준비까지"로 뭉쳤다 — 컨테이너가 뜬 뒤 처음 확인이 성공할 때까지의 시간이다. 그동안 파드는 `Running 0/1` 이고 요청을 받지 않는다. 0초면 준비 확인이 없는 것이다. 한 번 Ready 가 된 파드가 다시 Ready 가 아니게 되는 일, 확인의 주기와 임계값, livenessProbe 와 startupProbe 는 없다.',
    related: ['podLifecycle', 'service', 'deployment', 'rollingUpdate'],
    doc: { label: 'Kubernetes — Liveness, Readiness, and Startup Probes', url: 'https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/' },
  },
  rollingUpdate: {
    id: 'rollingUpdate',
    group: 'kubernetes',
    name: '롤링 배포',
    sub: 'RollingUpdate',
    one: '새 버전의 파드를 조금씩 띄우고 옛 파드를 조금씩 지워 끊김 없이 바꾼다',
    role: 'Deployment 의 파드 템플릿이 바뀌면 컨트롤러가 새 ReplicaSet 을 만들고, 새 것을 늘리고 옛 것을 줄이기를 되풀이한다. 폭은 두 값이 정한다 — `maxSurge` 는 replicas 보다 더 띄울 수 있는 파드의 수, `maxUnavailable` 은 준비되지 않아도 되는 파드의 수다. 둘 다 기본값이 25% 이고, 비율일 때 `maxSurge` 는 올림, `maxUnavailable` 은 내림한다.',
    when: 'Deployment 의 기본 전략이라 따로 고르지 않아도 이렇게 배포된다. 배포 동안 받는 힘이 줄면 안 되면 `maxUnavailable` 을 0 으로 두고 `maxSurge` 만큼의 자리를 노드에 남긴다. 자리가 빠듯해 더 띄울 수 없으면 `maxSurge` 를 0 으로 두고 `maxUnavailable` 만큼 줄어드는 것을 받아들인다. replicas 8 에 기본값이면 파드는 10 까지 늘고 준비된 파드는 6 아래로 내려가지 않는다.',
    care: '컨트롤러는 새 파드가 Ready 가 되어야 옛 파드를 더 지운다. 준비 확인이 없으면 컨테이너가 뜨자마자 Ready 라, 아직 받지 못하는 파드로 갈아 끼운다. 끝나는 중(Terminating)인 파드는 수에 들지 않아, 배포 중에 노드에 떠 있는 파드는 replicas + maxSurge 를 넘을 수 있다. 새 파드가 끝내 준비되지 않으면 배포는 멈춘 채 남고, `progressDeadlineSeconds`(기본 600초)가 지나도 조건만 바뀔 뿐 저절로 되돌리지 않는다.',
    here: 'Deployment 의 카드에서 시작 시각을 적어 두거나 "지금 배포"로 건다. 새 버전의 파드는 옛 것과 값이 같아 늘 준비된다 — 실패하는 배포와 되돌리기는 없다. `maxSurge` · `maxUnavailable` 은 비율로만 적는다. 배포 중에 자동 확장이 replicas 를 바꾸면 늘어난 몫은 새 버전으로 만들고 줄어든 몫은 옛 버전에서 뺀다(실제는 두 ReplicaSet 에 비율대로 나눈다).',
    related: ['deployment', 'readinessProbe', 'podLifecycle', 'events'],
    doc: { label: 'Kubernetes — Deployments', url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#rolling-update-deployment' },
  },
  events: {
    id: 'events',
    group: 'kubernetes',
    name: 'Events',
    sub: 'kubectl describe 의 Events',
    one: '클러스터의 컴포넌트가 오브젝트에 남기는, 일어난 일의 기록',
    role: '스케줄러 · kubelet · 컨트롤러 · 오토스케일러는 무슨 일을 했거나 하지 못했을 때 그 오브젝트에 이벤트를 남긴다. 이벤트에는 종류(`Normal` · `Warning`), 까닭의 이름(reason), 메시지가 적힌다. `kubectl describe` 의 맨 아래 Events 와 `kubectl get events` 가 이것을 보여 준다.',
    when: '지금 상태만으로 까닭을 알 수 없을 때 차례를 되짚는 데 쓴다. 파드가 Pending 이면 스케줄러의 `FailedScheduling` 메시지에 어느 자원이 몇 노드에서 모자랐는지가 있다. 파드 수가 바뀐 까닭은 HPA 의 `SuccessfulRescale` 과 Deployment 의 `ScalingReplicaSet` 에, 노드가 생기고 사라진 까닭은 Karpenter 나 Cluster Autoscaler 가 남긴 줄에 있다.',
    care: '이벤트는 오래 남지 않는다 — kube-apiserver 의 `--event-ttl` 기본값이 1시간이다. 같은 이벤트가 되풀이되면 새로 쌓지 않고 횟수와 마지막 시각만 고쳐, `kubectl describe` 에 `(x3 over 2m)` 처럼 보인다. 일어난 일이 모두 남는 것도 아니다: 파드가 Ready 가 됐다는 이벤트는 없다. 메시지의 글자는 버전마다 조금씩 다르다 — `ScalingReplicaSet` 은 1.32 에서 `to 8 from 4` 가 `from 4 to 8` 로 바뀌었다.',
    here: '고른 Deployment · 노드 · 클러스터의 카드에 그것의 Events 가 있고, 글자는 Kubernetes 1.38 · Karpenter 1.16 · Cluster Autoscaler 1.37 · KEDA 2.21 의 소스에 적힌 모양이다. 그래프 판의 시각 축에는 줄이 남은 시각마다 표식이 서고, 누르면 그 클러스터의 Events 가 펴진다. 파드 · 노드 · ReplicaSet 의 이름은 실제의 모양으로 지어낸 것이다. 같은 걸음에 생긴 같은 줄은 "×N"으로 묶고, 클러스터마다 200줄까지 남으며 저장하지 않는다. 이미지를 받는 줄(`Pulling` · `Pulled` · `Created`)과 ReplicaSet 의 줄은 남기지 않는다.',
    related: ['podLifecycle', 'pending', 'hpa', 'karpenter'],
    doc: { label: 'Kubernetes — Debug Running Pods', url: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/' },
  },
  region: {
    id: 'region',
    group: 'networking',
    name: '리전',
    sub: '가장 바깥의 틀',
    one: 'AWS 가 데이터 센터를 묶어 둔 지리적 구역',
    role: '리전은 지리적으로 떨어진 구역이고, 리전마다 가용 영역이 셋 이상 있다. 리전끼리는 격리되어 있어 대부분의 리소스는 만든 리전에만 있고 다른 리전으로 저절로 복제되지 않는다. 한도(service quota)도 대개 리전마다 따로 센다.',
    when: '리전은 사용자와의 거리(지연 시간), 데이터를 두어야 하는 곳(규제), 쓰려는 서비스와 인스턴스 종류가 그 리전에 있는지, 요금으로 고른다. 리전 하나가 통째로 멈춰도 서비스가 살아야 하거나 사용자가 여러 대륙에 있으면 리전 여럿에 둔다.',
    care: '리전을 여럿 쓰면 데이터를 리전 사이에 복제하는 방법과 그 지연, 트래픽을 어느 리전으로 보낼지를 직접 설계해야 하고, 리전 사이를 오가는 데이터에는 전송 요금이 붙는다. 같은 서비스라도 요금이 리전마다 다르다.',
    here: '리전은 하나에서 셋까지 두고 코드는 서울 · 도쿄 · 버지니아 · 프랑크푸르트 넷에서 고른다. 리전을 건너는 호출과 먼 리전으로 가는 사용자의 요청에는 왕복 지연이 더해진다 — 값은 공개 측정의 중앙값이라 실제로는 바뀌고, 리전과 리전 사이의 값을 사용자와 리전 사이의 값으로 대신 쓴다. 사용자와 외부 API 는 리전 밖에, SQS 처럼 VPC 에 들지 않는 서비스는 리전 틀 안 · VPC 틀 밖에 그린다. 요금은 모든 리전에 서울의 온디맨드 값을 쓰고, 데이터의 복제와 리전 사이의 전송 요금은 없다.',
    related: ['availabilityZone', 'vpc', 'queue'],
    doc: { label: 'AWS Regions', url: 'https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-regions.html' },
  },
  availabilityZone: {
    id: 'availabilityZone',
    group: 'networking',
    name: '가용 영역',
    sub: 'VPC 이름표 옆의 2a · 2b · 2c',
    one: '리전 안에서 따로 떨어진 데이터 센터 묶음',
    role: '가용 영역(Availability Zone)은 리전 안에서 서로 떨어져 있는 데이터 센터 묶음이고, 한 영역의 장애가 다른 영역으로 번지지 않게 전원과 네트워크를 따로 둔다. 영역의 코드는 리전 코드에 글자를 붙인 것이다(ap-northeast-2a). 영역마다 실제 위치를 가리키는 AZ ID 가 따로 있다(서울은 apne2-az1 ~ apne2-az4).',
    when: '영역 하나가 멈춰도 서비스가 살게 하려면 같은 것을 둘 이상의 영역에 둔다. ALB 는 서로 다른 영역의 서브넷을 둘 이상 골라야 만들 수 있고, RDS 의 Multi-AZ 는 다른 영역에 대기 인스턴스를 둔다. EKS 에서는 노드를 여러 영역에 두고 파드를 영역에 고르게 퍼뜨린다(topology spread constraints).',
    care: '영역 하나를 잃어도 남은 영역이 트래픽을 다 받을 수 있어야 한다 — 영역 셋에 고르게 두었다면 평소에 3분의 1 을 비워 둔다. 영역 사이를 오가는 트래픽에는 전송 요금이 붙는다. 2025년 11월 전에 만든 계정은 오래된 리전에서 영역의 코드가 가리키는 실제 위치가 계정마다 다를 수 있어, 계정 사이에서 같은 영역을 가리킬 때는 AZ ID 를 쓴다.',
    here: '리전마다 영역 셋만 쓴다(서울은 넷 가운데 2a · 2b · 2c). 노드를 번호 차례로 돌아가며 나눠 보여 주기만 하고, 클러스터 틀 아래의 띠가 영역마다 노드가 몇인지다. 파드를 영역에 맞춰 놓지 않고, ALB · RDS · 캐시는 영역을 나누지 않는다. 영역 하나가 멈추는 일과 영역 사이의 전송 요금은 없다.',
    related: ['region', 'subnet', 'node'],
    doc: { label: 'AWS Availability Zones', url: 'https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-availability-zones.html' },
  },
  vpc: {
    id: 'vpc',
    group: 'networking',
    name: 'VPC',
    sub: '실선의 틀',
    one: '내 계정만 쓰는 격리된 가상 네트워크',
    role: 'VPC(Virtual Private Cloud)는 리전 하나에 만드는, 논리적으로 격리된 가상 네트워크다. IP 주소 범위(IPv4 CIDR 블록, /16 에서 /28 사이)를 정해 만들고, 그 안을 서브넷으로 나눈다. 라우팅 테이블 · 게이트웨이 · 보안 그룹으로 무엇이 어디와 통신할 수 있는지를 정한다.',
    when: 'EC2 인스턴스, EKS 의 노드와 파드, RDS, ElastiCache 처럼 네트워크 인터페이스를 갖는 리소스는 VPC 안에 놓인다. 환경(운영 · 개발)이나 시스템을 네트워크로 갈라야 할 때 VPC 를 나눈다. SQS 같은 서비스는 VPC 밖에 있고, VPC 안에서 인터넷을 거치지 않고 부르려면 VPC 엔드포인트를 둔다.',
    care: '주소 범위는 처음에 넉넉히 잡는다 — 처음 만든 블록은 크기를 늘리거나 줄일 수 없고(블록을 더할 수는 있다), 다른 VPC 나 사내 망과 잇게 되면 범위가 겹치지 않아야 한다. EKS 는 파드마다 VPC 의 IP 주소를 쓰므로 주소가 서버 수보다 훨씬 빨리 준다. 리전마다 VPC 는 기본 5개까지다(늘릴 수 있다).',
    here: 'VPC 는 리전마다 하나이고 틀로만 그린다. 로드 밸런서 · 컴퓨트 · 캐시 · DB 가 그 안에, SQS 는 밖에 놓인다. 주소 범위와 주소가 모자라는 일, 보안 그룹, 라우팅, NAT 게이트웨이와 VPC 엔드포인트는 없다 — 이어 놓은 요소끼리는 늘 통신이 된다.',
    related: ['subnet', 'region', 'eks'],
    doc: { label: 'Amazon VPC 란', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html' },
  },
  subnet: {
    id: 'subnet',
    group: 'networking',
    name: '서브넷',
    sub: '틀 안의 옅은 면',
    one: 'VPC 의 주소 범위를 나눈 조각, 바깥과 닿는 정도가 여기서 갈린다',
    role: '서브넷은 VPC 의 IP 주소 범위 가운데 한 구간이고, 가용 영역 하나 안에만 있다(영역에 걸칠 수 없다). 서브넷에 붙은 라우팅 테이블이 그 안의 리소스가 어디로 나갈 수 있는지를 정한다. 인터넷 게이트웨이로 바로 가는 경로가 있으면 퍼블릭 서브넷, 없으면 프라이빗 서브넷이고, VPC 밖으로 가는 경로가 아예 없으면 격리된(isolated) 서브넷이다.',
    when: '바깥에서 들어오는 것을 받는 것(인터넷용 로드 밸런서)만 퍼블릭에 두고 애플리케이션 서버는 프라이빗에 둔다. 데이터베이스와 캐시는 애플리케이션 서브넷에서 오는 것만 받게 따로 가르는 구성이 흔하다. 영역 하나가 멈추는 것에 대비해 층마다 서브넷을 영역 둘 이상에 만든다.',
    care: '프라이빗 서브넷의 리소스가 인터넷으로 나가려면 NAT 장치(NAT 게이트웨이)가 있어야 한다. 서브넷의 CIDR 블록마다 앞의 주소 넷과 마지막 하나, 다섯 개는 쓸 수 없다. EKS 에서는 노드와 파드가 서브넷의 주소를 쓰므로 서브넷이 작으면 노드에 자리가 있어도 파드가 뜨지 못한다.',
    here: '서브넷은 셋(퍼블릭 · 프라이빗 · 데이터)이고 요소의 제품이 놓일 곳을 정한다 — ALB 는 퍼블릭, EKS · Lambda 는 프라이빗, ElastiCache · RDS 는 데이터. 실제 Lambda 는 VPC 에 붙이지 않고 쓰는 일이 더 흔한데, 여기서는 DB 와 캐시를 부르는 함수로 보고 프라이빗에 둔다. 서브넷을 영역마다 나누지 않고 층마다 하나로 그리며, 주소가 모자라는 일과 서브넷 사이를 막는 규칙은 없다.',
    related: ['vpc', 'availabilityZone', 'loadBalancer', 'db'],
    doc: { label: 'VPC 의 서브넷', url: 'https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html' },
  },
  routingPolicy: {
    id: 'routingPolicy',
    group: 'networking',
    name: '라우팅 정책',
    sub: 'Route 53 이 고르는 법',
    one: '같은 이름의 레코드 가운데 무엇으로 답할지 정한다',
    role: '지연 기반(latency)은 AWS 가 모아 둔 지연 데이터로 사용자에게 지연이 가장 낮은 리전의 레코드로 답한다. 가중치(weighted)는 레코드마다 적은 가중치를 전체 합으로 나눈 비율만큼 답한다. 장애 조치(failover)는 primary 가 건강하면 primary 로만 답하고, 건강하지 않으면 secondary 로 답한다.',
    when: '사용자가 여러 대륙에 있고 응답 시간을 줄이려면 지연 기반을 쓴다. 새 리전이나 새 버전에 트래픽을 조금씩 옮기거나 리전의 크기가 다르면 가중치를 쓴다. 한 리전만 평소에 받고 다른 리전은 대기시키는 구성(active-passive)에는 장애 조치를 쓴다.',
    care: '지연 기반은 지리적으로 가까운 리전이 아니라 지연이 낮은 리전을 고르고, 지연은 시간이 지나면 바뀌므로 같은 사용자의 답이 달라질 수 있다. 가중치 0 은 보내지 않는다는 뜻이지만, 0 보다 큰 레코드가 모두 건강하지 않으면 0 인 레코드로 답한다. 건강하지 않은 리전을 저절로 빼는 것은 레코드에 상태 확인을 붙였거나, 별칭 레코드에 Evaluate Target Health 를 켰을 때만 된다.',
    here: 'Route 53 의 카드에서 셋 가운데 하나를 고른다. 지연 기반은 사용자의 위치와 리전 사이의 지연 표에서 가장 낮은 리전을 고르고, 표의 값은 바뀌지 않는다. 가중치는 0~255 의 정수이고 모두 0 이면 고르게 나눈다. 지리 기반 같은 다른 정책과, 정책을 겹쳐 쓰는 것은 없다.',
    related: ['route53', 'region', 'healthCheck', 'failover'],
    doc: { label: 'Choosing a routing policy', url: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html' },
  },
  healthCheck: {
    id: 'healthCheck',
    group: 'networking',
    name: '상태 확인',
    sub: 'Route 53 health check',
    one: '엔드포인트가 답하는지를 주기적으로 물어 건강함을 판정한다',
    role: 'Route 53 의 상태 확인은 여러 곳의 확인 지점에서 엔드포인트에 일정한 간격으로 요청을 보낸다. 연속으로 실패한 횟수가 실패 임계값에 이르면 건강하지 않다고 판정하고, 같은 횟수만큼 연속으로 성공하면 다시 건강하다고 판정한다. 레코드에 상태 확인을 붙이면 Route 53 은 건강하지 않은 레코드를 빼고 답한다.',
    when: '리전이나 엔드포인트가 죽었을 때 트래픽이 저절로 다른 곳으로 가게 하려면 레코드마다 붙인다. 간격은 기본 30초이고 10초로 줄일 수 있으며, 실패 임계값은 기본 3번이고 1~10번에서 고른다. 판정까지 걸리는 시간은 간격 × 임계값이라 기본값이면 90초다.',
    care: '상태 확인이 없는 레코드는 늘 건강한 것으로 친다 — 죽은 리전으로도 계속 답한다. ELB 를 가리키는 별칭 레코드는 Evaluate Target Health 를 켜면 상태 확인을 따로 만들지 않아도 ELB 의 상태를 따른다. 지연 기반과 가중치에서 모든 레코드가 건강하지 않으면 Route 53 은 모두 건강한 것으로 치고 평소대로 답하므로, 트래픽이 끊기지 않고 가서 실패한다. 임계값을 낮추면 빨리 알아채지만 잠깐의 오류에도 리전이 빠졌다 들어왔다 한다.',
    here: 'Route 53 의 카드에서 켜고 끄며 모든 리전에 같은 값이 쓰인다. 리전에 건 장애가 시작하고 간격 × 임계값 뒤에 건강하지 않다고 판정되고, 장애가 끝나면 같은 시간 뒤에 건강하다고 판정된다. 확인 지점 여럿의 합산, 응답을 기다리는 한도, ELB 쪽의 상태를 따르는 Evaluate Target Health 는 보지 않는다.',
    related: ['route53', 'routingPolicy', 'failover'],
    doc: { label: 'How Amazon Route 53 determines whether a health check is healthy', url: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html' },
  },
  failover: {
    id: 'failover',
    group: 'networking',
    name: '넘어가기',
    sub: '페일오버',
    one: '죽은 리전으로 가던 트래픽이 남은 리전으로 옮겨 간다',
    role: 'DNS 로 넘어가는 과정은 두 단계다. 상태 확인이 리전을 건강하지 않다고 판정해 Route 53 이 답을 바꾸고, 그 뒤 리졸버와 클라이언트의 캐시가 TTL 만큼 지나 새 답을 받아 간다. AWS 블로그에 나오는 식은 넘어가는 시간 = TTL + 간격 × 임계값이고, 상태 확인의 기본값(30초 × 3번)과 ELB 별칭의 TTL 60초면 150초다.',
    when: '리전 하나가 멈춰도 서비스가 살아야 할 때 리전을 둘 이상 두고 넘어가게 한다. 얼마나 빨리 넘어가야 하는지에서 간격과 임계값을 정하고, 넘어온 트래픽을 남은 리전이 받아 낼 수 있는지를 같이 본다.',
    care: '판정 전에는 죽은 리전으로 간 요청이 모두 실패하고, 판정 뒤에도 캐시가 끝나지 않은 클라이언트는 계속 죽은 리전으로 간다. 남은 리전은 평소보다 많은 트래픽을 한꺼번에 받으므로 미리 여유를 두지 않으면 자동 확장이 따라올 때까지 넘친다. 넘어간 사용자는 더 먼 리전에 붙어 응답 시간이 길어지고, 데이터를 리전 사이에 복제해 두지 않았으면 넘어가도 쓸 수 없다.',
    here: '판정부터 TTL 60초 동안 죽은 리전의 몫이 고르게 줄며 옮겨 간다고 친다(캐시가 끝나는 때가 고르게 퍼졌다는 어림). 되돌아올 때도 같은 식이다. 장애 동안 그 리전으로 간 요청은 바로 실패하고, 데이터의 복제와 쓰기 리전, TTL 을 지키지 않는 리졸버는 없다.',
    related: ['healthCheck', 'routingPolicy', 'region', 'route53'],
    doc: { label: 'Configuring DNS failover', url: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-configuring.html' },
  },
}

type EntrySection = { readonly group: EntryGroup; readonly entries: readonly LearnEntry[] }

function sectionsOf(table: EntryTable): readonly EntrySection[] {
  return ENTRY_GROUPS.map((group) => ({ group, entries: Object.values(table).filter((entry) => entry.group === group) }))
}

// 아래 셋은 읽을 때마다 지금 언어의 글을 본다. 꺼낸 글자를 모듈의 상수로 굳히지 않는다

/** id 로 항목 찾기 */
export const ENTRY_BY_ID: EntryTable = liveOf({ ko: KOREAN, en: ENGLISH })

/** 항목 모두, 목록의 차례 */
export const ENTRIES: readonly LearnEntry[] = liveOf<readonly LearnEntry[]>({ ko: Object.values(KOREAN), en: Object.values(ENGLISH) })

/** 묶음마다의 항목, 목록의 차례 */
export const ENTRY_SECTIONS: readonly EntrySection[] = liveOf({ ko: sectionsOf(KOREAN), en: sectionsOf(ENGLISH) })
