// 검사의 문제와 받지 않은 명령의 이유. 같은 문제를 셋이 다르게 말한다:
// 문제 목록 화면(list — 코드를 고칠 사람에게, id 와 함께) · 열지 못한 파일의 알림(file — 파일을 고른 사람에게) · 잇고 놓는 동안의 이유
import { MAX_REGIONS } from '../../sim/regions'
import type { ProblemCode } from '../../sim/validate'
import { wordsOf } from '../language'

type Sentences = Readonly<Record<ProblemCode, string>>
type FileSentences = Omit<Sentences, 'duplicateId' | 'outOfRange'> // 둘은 어디 것인지에 따라 달라 duplicateIdOf · outOfRangeOf 에 있다

const KO_LIST: Sentences = {
  duplicateId: '같은 id 가 앞에 이미 있다',
  unknownElement: '없는 요소를 가리킨다',
  selfConnection: '자기 자신으로 간다',
  pairNotAllowed: '이을 수 없는 짝이다',
  duplicateConnection: '같은 앞·뒤를 잇는 두 번째 연결이다',
  regionTaken: '같은 Route 53 에서 같은 리전으로 가는 두 번째 연결이다',
  cycle: '순환을 이룬다',
  outOfRange: '범위를 벗어났다',
  minAboveMax: '자동 확장의 최소가 최대보다 크다',
  podMinZero: '사용률 기준의 minReplicas가 0이다',
  rolloutStuck: '배포의 maxSurge 와 maxUnavailable 이 둘 다 0이다',
  nodeMinAboveMax: '노드 최소가 노드 최대보다 크다',
  unknownShape: '없는 모양이다',
  unknownDuration: '고를 수 없는 시험 길이다',
  regionCount: `리전의 수가 1~${MAX_REGIONS} 밖이다`,
  duplicateRegion: '같은 리전이 둘이다',
  unknownRegion: '없는 리전을 가리킨다',
}

const EN_LIST: Sentences = {
  duplicateId: 'the id is already used by an earlier one',
  unknownElement: 'points to an element that does not exist',
  selfConnection: 'connects to itself',
  pairNotAllowed: 'these kinds cannot be connected',
  duplicateConnection: 'a second connection between the same two elements',
  regionTaken: 'a second connection from the same Route 53 to the same region',
  cycle: 'creates a cycle',
  outOfRange: 'out of range',
  minAboveMax: 'the autoscaling minimum is above the maximum',
  podMinZero: 'minReplicas is 0 when scaling by utilization',
  rolloutStuck: 'maxSurge and maxUnavailable of a rollout are both 0',
  nodeMinAboveMax: 'min nodes is above max nodes',
  unknownShape: 'unknown load profile',
  unknownDuration: 'unsupported duration',
  regionCount: `the number of regions is outside 1–${MAX_REGIONS}`,
  duplicateRegion: 'the same region appears twice',
  unknownRegion: 'points to a region that does not exist',
}

const KO_FILE: FileSentences = {
  unknownElement: '연결이 가리키는 요소가 없습니다',
  selfConnection: '연결이 자기 자신으로 갑니다',
  pairNotAllowed: '이을 수 없는 짝이 이어져 있습니다',
  duplicateConnection: '같은 두 요소를 잇는 연결이 둘 있습니다',
  regionTaken: 'Route 53 에서 같은 리전으로 가는 연결이 둘 있습니다',
  cycle: '연결이 순환을 이룹니다',
  minAboveMax: '자동 확장의 최소가 최대보다 큽니다',
  podMinZero: '사용률 기준의 minReplicas가 0입니다',
  rolloutStuck: '배포의 maxSurge 와 maxUnavailable 이 둘 다 0입니다',
  nodeMinAboveMax: '노드 최소가 노드 최대보다 큽니다',
  unknownShape: '트래픽의 모양이 일정·서서히·갑자기·계단·몰아서 가운데 하나가 아닙니다',
  unknownDuration: '시험 길이가 5분이나 10분이 아닙니다',
  regionCount: '리전이 하나도 없거나 셋보다 많습니다',
  duplicateRegion: '같은 리전이 둘 있습니다',
  unknownRegion: '요소가 가리키는 리전이 없습니다',
}

const EN_FILE: FileSentences = {
  unknownElement: 'a connection points to an element that does not exist',
  selfConnection: 'a connection points to itself',
  pairNotAllowed: 'it connects kinds that cannot be connected',
  duplicateConnection: 'two connections join the same two elements',
  regionTaken: 'two connections go from Route 53 to the same region',
  cycle: 'the connections form a cycle',
  minAboveMax: 'the autoscaling minimum is above the maximum',
  podMinZero: 'minReplicas is 0 when scaling by utilization',
  rolloutStuck: 'maxSurge and maxUnavailable of a rollout are both 0',
  nodeMinAboveMax: 'min nodes is above max nodes',
  unknownShape: 'the load profile is not one of Constant, Ramp-up, Spike, Step, or Burst',
  unknownDuration: 'the duration is not 5 or 10 minutes',
  regionCount: 'it has no regions or more than three',
  duplicateRegion: 'the same region appears twice',
  unknownRegion: 'an element points to a region that does not exist',
}

// 이름 뒤의 조사는 끝소리를 따른다. 사람이 적은 이름이라 끝 글자를 본다
const SOUNDS_CLOSED = /[lmn013678]$/i // 읽으면 받침으로 끝나는 글자와 숫자(엘 · 엠 · 엔 · 영 · 일 · 삼 · 육 · 칠 · 팔)

function endsClosed(name: string): boolean {
  const last = `${name}`.trimEnd().at(-1) ?? ''
  const syllable = last.charCodeAt(0) - 0xac00
  const isHangul = syllable >= 0 && syllable <= 0xd7a3 - 0xac00
  return isHangul ? syllable % 28 > 0 : SOUNDS_CLOSED.test(last)
}

const withAnd = (name: string): string => `${name}${endsClosed(name) ? '과' : '와'}`
const withTopic = (name: string): string => `${name}${endsClosed(name) ? '은' : '는'}`

const ko = {
  list: KO_LIST,
  targets: { element: '요소', connection: '연결', architecture: '아키텍처' },
  // hasId: 앞이 id 로 끝나면 띄어 적는다("연결 c2 의 to", "아키텍처의 duration")
  field: (subject: string, field: string, hasId: boolean) => `${subject}${hasId ? ' ' : ''}의 ${field}`,
  file: KO_FILE,
  fileFailed: (reason: string) => `파일을 열지 못했습니다 — ${reason}`,
  notOurs: 'bottleneck 파일이 아닙니다',
  newerVersion: '더 새 판에서 만든 파일입니다',
  invalid: (reason: string) => `아키텍처에 문제가 있습니다(${reason})`,
  duplicateIdOf: { element: 'id 가 같은 요소가 있습니다', connection: 'id 가 같은 연결이 있습니다' },
  outOfRangeOf: (owner: string) => `${owner}의 값이 범위를 벗어났습니다`,
  owners: { element: '요소', connection: '연결', architecture: '클러스터', outage: '리전 장애' },
  emptyDns: 'Route 53 에서 나가는 연결이 없습니다',
  // 끌어 잇는 동안 이을 수 없는 블록 위에
  connect: {
    pairNotAllowed: '이 종류로는 이을 수 없습니다',
    duplicateConnection: '이미 이어져 있습니다',
    regionTaken: '이 리전에는 이미 이어져 있습니다',
    cycle: '되돌아오는 길이 생깁니다',
  },
  nothingAfter: (name: string) => `${name} 뒤에는 이어 놓을 수 없습니다`,
  notAfter: (name: string, kind: string) => `${name} 뒤에 ${withTopic(kind)} 이어 놓을 수 없습니다`,
  insertHint: (from: string, to: string) => `놓으면 ${withAnd(from)} ${to} 사이에 끼워집니다`,
  notBetween: (from: string, to: string, kind: string) => `${withAnd(from)} ${to} 사이에 ${withTopic(kind)} 끼울 수 없습니다`,
  returned: '가까이에 맞는 자리가 없어 제자리로 돌아갔습니다',
  taken: 'Route 53 이 그 리전에 이미 이어져 있어 제자리로 돌아갔습니다',
  blocked: '그쪽 가까이에는 맞는 자리가 없습니다',
  misfit: '틀이 겹칩니다',
  tidy: '정리',
}

const en = {
  list: EN_LIST,
  targets: { element: 'Element', connection: 'Connection', architecture: 'Architecture' },
  field: (subject, field) => `${subject}, ${field}`,
  file: EN_FILE,
  fileFailed: (reason) => `Could not open the file — ${reason}`,
  notOurs: 'it is not a bottleneck file',
  newerVersion: 'it was made with a newer version',
  invalid: (reason) => `the architecture has a problem (${reason})`,
  duplicateIdOf: { element: 'two elements share an id', connection: 'two connections share an id' },
  outOfRangeOf: (owner) => `${owner} value is out of range`,
  owners: { element: 'an element', connection: 'a connection', architecture: 'a cluster', outage: 'a region outage' },
  emptyDns: 'Route 53 has no outgoing connections',
  connect: {
    pairNotAllowed: 'These kinds cannot be connected',
    duplicateConnection: 'Already connected',
    regionTaken: 'Already connected to this region',
    cycle: 'This would create a cycle',
  },
  nothingAfter: (name) => `Nothing can be connected after ${name}`,
  notAfter: (name, kind) => `${kind} cannot be connected after ${name}`,
  insertHint: (from, to) => `Drop to insert between ${from} and ${to}`,
  notBetween: (from, to, kind) => `${kind} cannot be inserted between ${from} and ${to}`,
  returned: 'No valid spot nearby, so it moved back',
  taken: 'Route 53 is already connected to that region, so it moved back',
  blocked: 'No valid spot nearby in that direction',
  misfit: 'Some frames overlap',
  tidy: 'Auto layout',
} satisfies typeof ko

export const problemWords = wordsOf({ ko, en })
