// @vitest-environment node
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { inLanguage, setLanguage, type Language } from '../language/language'
import { learnWords } from '../language/words/learn'
import { parseLearnDraft, readLearnDraft } from '../test/learnDraft'
import { DOC_SITES, ENTRIES, ENTRY_BY_ID, ENTRY_SECTIONS, type LearnEntry } from './entries'

// docs/specs/SPEC-011-learn.md "항목" 의 표를 옮겨 적었다
const SPEC_TABLE = [
  ['요소', '사용자', '트래픽이 들어오는 곳'],
  ['요소', '로드 밸런서 · ALB', '요청을 뒤의 서버들에 나눈다'],
  ['요소', 'EKS', '쿠버네티스 클러스터를 AWS 가 운영해 준다'],
  ['요소', 'Lambda', '요청마다 함수를 실행한다'],
  ['요소', '큐 · SQS', '보내는 쪽과 처리하는 쪽 사이에 메시지를 쌓아 두는 버퍼'],
  ['요소', '캐시 · ElastiCache', '자주 읽는 값을 메모리에 둔다'],
  ['요소', 'DB · RDS', '관계형 데이터베이스'],
  ['요소', '외부 API', '밖의 서비스 호출과 그 한도'],
  ['요소', 'Route 53', '이름을 풀어 사용자를 리전으로 보낸다'],
  ['연결', '호출', '응답을 기다리는 요청'],
  ['연결', '넣기와 꺼내기', '큐를 사이에 두고 기다리지 않는 길'],
  ['쿠버네티스', 'Deployment', '같은 파드를 몇 개 띄워 둘지 선언하는 오브젝트'],
  ['쿠버네티스', 'Pod', '컨테이너가 도는 가장 작은 단위'],
  ['쿠버네티스', 'Node', '파드가 놓이는 서버(EKS 에서는 EC2 인스턴스)'],
  ['쿠버네티스', 'Service', '파드들 앞의 고정 주소'],
  ['쿠버네티스', 'HPA', '지표를 보고 Deployment 의 replicas 를 바꾸는 컨트롤러'],
  ['쿠버네티스', 'KEDA', '큐 길이 같은 이벤트로 파드를 0개까지 줄이고 늘린다'],
  ['쿠버네티스', 'Cluster Autoscaler', '노드 그룹의 노드 수를 늘리고 줄인다'],
  ['쿠버네티스', 'Karpenter', 'Pending 파드를 보고 맞는 노드를 바로 띄운다'],
  ['쿠버네티스', 'Pending', '만들어졌지만 놓일 노드가 없는 파드'],
  ['쿠버네티스', '파드의 한살이', '파드가 만들어져 요청을 받고 지워지기까지 거치는 상태'],
  ['쿠버네티스', '준비 확인', '컨테이너가 요청을 받을 준비가 됐는지를 kubelet 이 주기적으로 묻는다'],
  ['쿠버네티스', '롤링 배포', '새 버전의 파드를 조금씩 띄우고 옛 파드를 조금씩 지워 끊김 없이 바꾼다'],
  ['쿠버네티스', 'Events', '클러스터의 컴포넌트가 오브젝트에 남기는, 일어난 일의 기록'],
  ['네트워크', '리전', 'AWS 가 데이터 센터를 묶어 둔 지리적 구역'],
  ['네트워크', '가용 영역', '리전 안에서 따로 떨어진 데이터 센터 묶음'],
  ['네트워크', 'VPC', '내 계정만 쓰는 격리된 가상 네트워크'],
  ['네트워크', '서브넷', 'VPC 의 주소 범위를 나눈 조각, 바깥과 닿는 정도가 여기서 갈린다'],
  ['네트워크', '라우팅 정책', '같은 이름의 레코드 가운데 무엇으로 답할지 정한다'],
  ['네트워크', '상태 확인', '엔드포인트가 답하는지를 주기적으로 물어 건강함을 판정한다'],
  ['네트워크', '넘어가기', '죽은 리전으로 가던 트래픽이 남은 리전으로 옮겨 간다'],
]

describe('SPEC-011 요소 알아보기 — 항목', () => {
  it('AC-1 SPEC-016 AC-8 SPEC-019 AC-15 SPEC-020 AC-18 SPEC-022 AC-18 SPEC-023 AC-20 SPEC-024 AC-22 항목이 31개이고 "항목"의 표와 묶음 · 이름 · 한 줄 · 차례가 같다', () => {
    expect(ENTRIES).toHaveLength(31)
    expect(ENTRIES.map(({ group, name, one }) => [learnWords().groups[group], name, one])).toEqual(SPEC_TABLE)
  })

  it('AC-1 묶음별 목록은 요소 · 연결 · 쿠버네티스 · 네트워크 차례이고, 이어 붙이면 항목 모두다', () => {
    expect(ENTRY_SECTIONS.map(({ group }) => learnWords().groups[group])).toEqual(['요소', '연결', '쿠버네티스', '네트워크'])
    expect(ENTRY_SECTIONS.flatMap(({ entries }) => entries)).toEqual(ENTRIES)
  })

  it.each(ENTRIES)('AC-2 $name: 모든 칸이 비어 있지 않고 이어진 항목이 1~4개다', ({ sub, role, when, care, here, related, doc }) => {
    for (const text of [sub, role, when, care, here, doc.label, doc.url]) expect(text.trim()).not.toBe('')
    expect(related.length).toBeGreaterThanOrEqual(1)
    expect(related.length).toBeLessThanOrEqual(4)
  })

  it.each(ENTRIES)('AC-3 $name: 이어진 항목은 있는 항목이고, 자기 자신이 아니며, 겹치지 않는다', ({ id, related }) => {
    for (const other of related) expect(ENTRY_BY_ID).toHaveProperty(other)
    expect(related).not.toContain(id)
    expect(new Set(related).size).toBe(related.length)
  })

  it.each(ENTRIES)('AC-4 $name: 공식 문서의 주소는 https 이고 정해 둔 사이트의 것이다', ({ doc }) => {
    const { protocol, hostname } = new URL(doc.url)
    expect(protocol).toBe('https:')
    expect(DOC_SITES).toContain(hostname)
  })
})

describe('SPEC-011 요소 알아보기 — 원고와 같은지', () => {
  const draft = readLearnDraft('ko')

  it('AC-6 코드의 글이 원고(docs/learn/entries.md)와 모든 칸, 차례까지 같다', () => {
    expect(ENTRIES, '글을 고칠 때는 원고부터 고치고 src/learn/entries.ts 에 옮긴다').toEqual(parseLearnDraft(draft, 'ko'))
  })

  // 원고를 읽는 쪽이 어긋난 원고를 조용히 넘기면 위의 테스트가 늘 붙는다
  it.each([
    ['칸이 빠지면', draft.replace(/^- 주의할 점: .*\n/m, '')],
    ['칸의 차례가 바뀌면', draft.replace(/^(- 곁이름: .*)\n(- 한 줄: .*)$/m, '$2\n$1')],
    ['칸이 두 줄로 나뉘면', draft.replace(/^(- 역할: \S+) /m, '$1\n')],
    ['공식 문서가 링크가 아니면', draft.replace(/^- 공식 문서: .*$/m, '- 공식 문서: https://aws.amazon.com')],
  ])('AC-6 원고의 %s 읽지 못한다', (_, broken) => {
    expect(broken).not.toBe(draft)
    expect(() => parseLearnDraft(broken, 'ko')).toThrow()
  })

  it('AC-6 원고에 항목이 늘거나 이어진 항목의 이름이 틀리면 코드와 다르다', () => {
    const lastItem = draft.slice(draft.lastIndexOf('\n## '))
    expect(parseLearnDraft(draft + lastItem, 'ko')).toHaveLength(ENTRIES.length + 1)
    expect(parseLearnDraft(draft.replace('- 이어진 항목: 로드 밸런서 · ALB', '- 이어진 항목: 없는 항목'), 'ko')[0].related[0]).toBe('없는 항목')
  })
})

describe('SPEC-012 노드의 크기 — 알아보기의 글', () => {
  it.each([
    ['eks', ['인스턴스 종류', '가용 영역', '파드 수 상한']],
    ['deployment', ['requests.cpu', 'requests.memory', 'limits 는 없다']],
    ['node', ['인스턴스 종류', '요청량 합', 'DaemonSet', '커널']],
    ['pending', ['요청량 합', '파드 수 상한', '빈 노드의 줄 수 있는 양보다 큰 파드']],
  ] as const)('AC-29 %s 의 "이 앱에서는"이 요청량과 인스턴스 종류로 말한다', (id, words) => {
    for (const word of words) expect(ENTRY_BY_ID[id].here).toContain(word)
  })

  it('AC-29 없어진 설정 "노드당 파드 수"를 말하는 글이 없다', () => {
    for (const { name, role, when, care, here } of ENTRIES) expect([role, when, care, here].join(' '), name).not.toMatch(/노드당 파드 수|한 가지 크기/)
  })
})

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/
const entriesIn = (language: Language): readonly LearnEntry[] => inLanguage(language, () => [...ENTRIES])
const ENGLISH_ENTRIES = entriesIn('en')

describe('SPEC-021 영어로 보기 — 알아보기의 글', () => {
  const draft = readLearnDraft('en')

  it('AC-20 SPEC-023 AC-20 SPEC-024 AC-22 영어 글 31개가 영어 원고(docs/learn/entries.en.md)와 모든 칸, 차례까지 같다', () => {
    expect(ENGLISH_ENTRIES).toHaveLength(31)
    expect(ENGLISH_ENTRIES, '글을 고칠 때는 두 원고부터 고치고 src/learn/entriesEnglish.ts 에 옮긴다').toEqual(parseLearnDraft(draft, 'en'))
  })

  it.each([
    ['칸이 빠지면', draft.replace(/^- Watch out for: .*\n/m, '')],
    ['칸의 이름이 한국어면', draft.replace(/^- Alias: /m, '- 곁이름: ')],
  ])('AC-20 영어 원고의 %s 읽지 못한다', (_, broken) => {
    expect(broken).not.toBe(draft)
    expect(() => parseLearnDraft(broken, 'en')).toThrow()
  })

  it('AC-20 두 언어의 항목 · 묶음 · 이어진 항목 · 공식 문서의 주소가 차례까지 같다', () => {
    const shapeOf = ({ id, group, related, doc }: LearnEntry) => ({ id, group, related, url: doc.url })
    expect(ENGLISH_ENTRIES.map(shapeOf)).toEqual(entriesIn('ko').map(shapeOf))
  })

  it.each(ENGLISH_ENTRIES)('AC-20 $id: 영어 글에 한글과 빈 칸이 없다', ({ name, sub, one, role, when, care, here, doc }) => {
    for (const text of [name, sub, one, role, when, care, here, doc.label]) {
      expect(text).not.toMatch(HANGUL)
      expect(text.trim()).not.toBe('')
    }
  })

  it('항목 하나로 찾기 · 목록 · 묶음마다의 목록이 모두 읽을 때의 언어를 따른다', () => {
    const names = () => [ENTRY_BY_ID.queue.name, ENTRIES[4].name, ENTRY_SECTIONS[0].entries[4].name]
    expect(names()).toEqual(['큐 · SQS', '큐 · SQS', '큐 · SQS'])
    setLanguage('en')
    expect(names()).toEqual(['Queue · SQS', 'Queue · SQS', 'Queue · SQS'])
    expect(ENTRY_SECTIONS.flatMap(({ entries }) => entries)).toEqual([...ENTRIES])
  })
})
