// 종류 · 상태 · 방식 · 정책의 이름(GLOSSARY)과 요소 블록의 글자. 이름은 src/element/kinds.ts 를 거쳐 읽는다
import { wordsOf } from '../language'

const ko = {
  kinds: {
    source: '발생원',
    loadBalancer: '로드 밸런서',
    compute: '컴퓨트',
    queue: '큐',
    cache: '캐시',
    db: 'DB',
    externalApi: '외부 API',
    dns: '나누는 곳',
  },
  // 요소의 상태: 괜찮음 · 아슬아슬 · 무너짐(원인) · 따라 무너짐
  states: { ok: '괜찮음', warn: '아슬아슬', down: '무너짐', follow: '따라 무너짐' },
  outage: '리전 장애',
  modes: { call: '호출', enqueue: '넣기', dequeue: '꺼내기' },
  policies: { latency: '지연 기반', weighted: '가중치', failover: '장애 조치' },
  // 상태 이름 대신 붙는 배지(blocks.ts "상태와 배지")
  badges: {
    firstDown: '먼저 무너짐',
    scalingUp: '늘리는 중',
    resting: '쉬는 중',
    queuing: '쌓이는 중',
    backlogged: '밀려 있음',
    backlog: '밀림',
    unconnected: '연결 없음',
  },
  stalled: '막힘', // 큐에서 빠져나가는 것이 없음(끝없이 기다린다)
  // 블록의 읽히는 이름
  waiting: (usage: string) => `대기 ${usage}`,
  utilization: (usage: string) => `사용률 ${usage}`,
  noUtilization: '사용률 없음',
  picked: '고름',
  before: (usage: string) => `바꾸기 전 ${usage}`,
}

const en = {
  kinds: {
    source: 'Traffic source',
    loadBalancer: 'Load balancer',
    compute: 'Compute',
    queue: 'Queue',
    cache: 'Cache',
    db: 'Database',
    externalApi: 'External API',
    dns: 'DNS',
  },
  states: { ok: 'Healthy', warn: 'Near capacity', down: 'Overloaded', follow: 'Cascading failure' },
  outage: 'Region outage',
  modes: { call: 'Call', enqueue: 'Enqueue', dequeue: 'Dequeue' },
  policies: { latency: 'Latency', weighted: 'Weighted', failover: 'Failover' },
  badges: {
    firstDown: 'Bottleneck',
    scalingUp: 'Scaling up',
    resting: 'Scaled to zero',
    queuing: 'Queuing',
    backlogged: 'Backlogged',
    backlog: 'Backlog',
    unconnected: 'Not connected',
  },
  stalled: 'Stalled',
  waiting: (usage) => `Wait ${usage}`,
  utilization: (usage) => `Utilization ${usage}`,
  noUtilization: 'No utilization',
  picked: 'selected',
  before: (usage) => `Before the change ${usage}`,
} satisfies typeof ko

export const elementWords = wordsOf({ ko, en })
