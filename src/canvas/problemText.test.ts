// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { warningsOf, type Problem } from '../sim/validate'
import type { RejectReason } from '../edit/commands'
import { KINDS, type Kind } from '../sim/architecture'
import { createElement, seoulOnly } from '../sim/products'
import { connectReasonText, insertHintText, insertReasonText, placeAfterReasonText, problemText, WARNING_TEXTS } from './problemText'

describe('SPEC-002 흐름 보기 — 검사 문제를 글자로', () => {
  it.each<[Problem, string]>([
    [{ code: 'duplicateId', target: 'element', id: 'api', field: null }, '요소 api: 같은 id 가 앞에 이미 있다'],
    [{ code: 'duplicateId', target: 'connection', id: 'c1', field: null }, '연결 c1: 같은 id 가 앞에 이미 있다'],
    [{ code: 'unknownElement', target: 'connection', id: 'c2', field: 'to' }, '연결 c2 의 to: 없는 요소를 가리킨다'],
    [{ code: 'selfConnection', target: 'connection', id: 'c3', field: null }, '연결 c3: 자기 자신으로 간다'],
    [{ code: 'pairNotAllowed', target: 'connection', id: 'c4', field: null }, '연결 c4: 이을 수 없는 짝이다'],
    [
      { code: 'duplicateConnection', target: 'connection', id: 'c5', field: null },
      '연결 c5: 같은 앞·뒤를 잇는 두 번째 연결이다',
    ],
    [{ code: 'regionTaken', target: 'connection', id: 'c7', field: null }, '연결 c7: 같은 Route 53 에서 같은 리전으로 가는 두 번째 연결이다'],
    [{ code: 'cycle', target: 'connection', id: 'c6', field: null }, '연결 c6: 순환을 이룬다'],
    [{ code: 'outOfRange', target: 'element', id: 'db', field: 'workTime' }, '요소 db 의 workTime: 범위를 벗어났다'],
    [
      { code: 'minAboveMax', target: 'element', id: 'api', field: 'autoscale.min' },
      '요소 api 의 autoscale.min: 자동 확장의 최소가 최대보다 크다',
    ],
    [
      { code: 'podMinZero', target: 'element', id: 'api', field: 'autoscale.min' },
      '요소 api 의 autoscale.min: 사용률 기준의 minReplicas가 0이다',
    ],
    [
      { code: 'nodeMinAboveMax', target: 'element', id: 'api', field: 'nodes.min' },
      '요소 api 의 nodes.min: 노드 최소가 노드 최대보다 크다',
    ],
    [{ code: 'unknownShape', target: 'element', id: 'user', field: 'shape' }, '요소 user 의 shape: 없는 모양이다'],
    [
      { code: 'unknownDuration', target: 'architecture', id: null, field: 'duration' },
      '아키텍처의 duration: 고를 수 없는 시험 길이다',
    ],
    [{ code: 'regionCount', target: 'architecture', id: null, field: 'regions' }, '아키텍처의 regions: 리전의 수가 1~3 밖이다'],
    [{ code: 'duplicateRegion', target: 'architecture', id: null, field: 'regions' }, '아키텍처의 regions: 같은 리전이 둘이다'],
    [{ code: 'unknownRegion', target: 'element', id: 'db', field: 'region' }, '요소 db 의 region: 없는 리전을 가리킨다'],
  ])('AC-25 문제 %o 는 "%s" 로 읽힌다', (problem, text) => {
    expect(problemText(problem)).toBe(text)
  })
})

describe('SPEC-019 리전에 나누기 — 막지 않는 문제를 글자로', () => {
  it('AC-3 나가는 연결이 없는 Route 53', () => {
    const route53 = createElement('route53', { id: 'dns', name: '이름', x: 0, y: 0 })
    const warnings = warningsOf({ duration: 300, regions: seoulOnly(), elements: [route53], connections: [] })
    expect(warnings.map(({ code }) => WARNING_TEXTS[code])).toEqual(['Route 53 에서 나가는 연결이 없습니다'])
  })
})

describe('SPEC-003 놓고 잇기 — 이을 수 없는 이유를 글자로', () => {
  it.each<[RejectReason, string]>([
    ['pairNotAllowed', '이 종류로는 이을 수 없습니다'],
    ['duplicateConnection', '이미 이어져 있습니다'],
    ['regionTaken', '이 리전에는 이미 이어져 있습니다'],
    ['cycle', '되돌아오는 길이 생깁니다'],
  ])('AC-12 이유 %s 는 "%s" 로 보인다', (reason, text) => {
    expect(connectReasonText(reason)).toBe(text)
  })

  it('AC-12 자기 자신(selfConnection)과 그 밖의 이유에는 문장이 없다', () => {
    for (const reason of ['selfConnection', 'unknownElement', 'duplicateId'] as const) expect(connectReasonText(reason)).toBeNull()
  })
})

describe('SPEC-009 숫자 키로 이어 놓기 — 이어 놓을 수 없는 이유를 글자로', () => {
  it('AC-3 그 종류만 이을 수 없으면 종류의 이름을 조사와 함께 적는다', () => {
    const texts = KINDS.map((kind) => placeAfterReasonText('API 서버', kind, ['loadBalancer']))
    expect(texts).toEqual(
      ['발생원은', '로드 밸런서는', '컴퓨트는', '큐는', '캐시는', 'DB는', '외부 API는', '나누는 곳은'].map((topic) => `API 서버 뒤에 ${topic} 이어 놓을 수 없습니다`),
    )
  })

  it('AC-3 뒤에 이을 종류가 하나도 없으면 종류를 적지 않는다', () => {
    const none: readonly Kind[] = []
    expect(placeAfterReasonText('DB', 'compute', none)).toBe('DB 뒤에는 이어 놓을 수 없습니다')
  })
})

describe('SPEC-015 끼워 넣기 — 안내와 끼울 수 없는 이유를 글자로', () => {
  const ends = (from: string) => ({ from: { name: from }, to: { name: 'DB' } })

  it('AC-14 안내는 앞뒤의 이름을 적고, 조사는 앞 이름의 끝 소리를 따른다', () => {
    expect(insertHintText(ends('API 서버'))).toBe('놓으면 API 서버와 DB 사이에 끼워집니다')
    const joined = ['작업', '큐', 'EKS', 'CDN', 'EKS 2', 'EKS 3'].map((name) => insertHintText(ends(name)).split(' DB')[0])
    expect(joined).toEqual(['놓으면 작업과', '놓으면 큐와', '놓으면 EKS와', '놓으면 CDN과', '놓으면 EKS 2와', '놓으면 EKS 3과'])
  })

  it('AC-17 끼울 수 없으면 그 자리와 종류를 적는다', () => {
    expect(insertReasonText(ends('API 서버'), 'queue')).toBe('API 서버와 DB 사이에 큐는 끼울 수 없습니다')
    expect(insertReasonText(ends('캐시'), 'source')).toBe('캐시와 DB 사이에 발생원은 끼울 수 없습니다')
  })
})
