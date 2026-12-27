// @vitest-environment node
// SPEC-018 리전을 건너는 연결의 한 줄
import { describe, expect, it } from 'vitest'
import { createConnection, isInRegion, type Architecture } from '../sim/architecture'
import { createElement } from '../sim/products'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import { latencyLineOf } from './latency'

const TWO = twoRegions()

function lineOf(architecture: Architecture, id: string): string | null {
  const connection = architecture.connections.find((candidate) => candidate.id === id)
  if (connection === undefined) throw new Error(`${id} 연결이 없다`)
  return latencyLineOf(architecture, connection)
}

describe('SPEC-018 리전마다 그리기 — 리전을 건너는 연결', () => {
  it('AC-17 다른 리전의 요소를 부르는 연결은 "리전 사이 177ms"이고, 같은 리전이면 없다', () => {
    expect(lineOf(TWO, 'c-cross')).toBe('리전 사이 177ms')
    for (const id of ['c-seoul-api', 'c-virginia-db']) expect(lineOf(TWO, id), id).toBeNull()
  })

  it('AC-17 사용자의 연결은 사용자의 위치와 그 리전의 사이다', () => {
    expect(lineOf(TWO, 'c-us')).toBeNull()
    const abroad = { ...TWO, connections: [createConnection('c', 'korea', 'virginia-alb')] }
    expect(lineOf(abroad, 'c')).toBe('리전 사이 177ms')
  })

  it('리전의 코드를 바꾸면 값도 바뀐다', () => {
    const [seoul, virginia] = TWO.regions
    expect(lineOf({ ...TWO, regions: [seoul, { ...virginia, code: 'ap-northeast-1' }] }, 'c-cross')).toBe('리전 사이 34ms')
  })

  it('지연을 세지 않는 것(큐에 넣기 · 꺼내기, 외부 API)에는 없다', () => {
    const queue = createElement('sqs', { id: 'queue', name: '큐', x: 0, y: 0 }, SECOND_REGION_ID)
    const ai = createElement('externalAi', { id: 'ai', name: '외부 API', x: 0, y: 0 })
    expect(isInRegion(ai)).toBe(false)
    const more = { ...TWO, elements: [...TWO.elements, queue, ai], connections: [createConnection('put', 'seoul-api', 'queue'), createConnection('take', 'queue', 'seoul-api'), createConnection('out', 'virginia-api', 'ai')] }
    for (const id of ['put', 'out']) expect(lineOf(more, id), id).toBeNull()
  })

  // 나누는 곳을 지나는 지연은 길마다 사용자의 위치와 리전의 사이다(SimResult.routes, SPEC-019). 연결 하나의 값이 아니다
  it('Route 53 으로 들어가고 나가는 연결에는 없다', () => {
    const dns = createElement('route53', { id: 'dns', name: 'Route 53', x: 0, y: 0 })
    const routed = { ...TWO, elements: [...TWO.elements, dns], connections: [createConnection('in', 'korea', 'dns'), createConnection('near', 'dns', 'seoul-alb'), createConnection('far', 'dns', 'virginia-alb')] }
    for (const id of ['in', 'near', 'far']) expect(lineOf(routed, id), id).toBeNull()
  })
})
