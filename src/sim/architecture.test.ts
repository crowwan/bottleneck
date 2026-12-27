// @vitest-environment node
// 계산 모듈은 브라우저 없이 돈다. DOM 이 없는 node 환경에서 테스트해 그것을 함께 지킨다
import { describe, expect, it } from 'vitest'
import { connectionMode, createConnection } from './architecture'

describe('SPEC-001 흐름 계산 — 연결', () => {
  it('AC-2 뒤가 큐면 넣기다', () => {
    expect(connectionMode('compute', 'queue')).toBe('enqueue')
  })

  it('AC-2 앞이 큐면 꺼내기다', () => {
    expect(connectionMode('queue', 'compute')).toBe('dequeue')
  })

  it('AC-2 끝에 큐가 없으면 호출이다', () => {
    expect(connectionMode('source', 'loadBalancer')).toBe('call')
    expect(connectionMode('loadBalancer', 'compute')).toBe('call')
    expect(connectionMode('compute', 'cache')).toBe('call')
    expect(connectionMode('cache', 'db')).toBe('call')
    expect(connectionMode('compute', 'externalApi')).toBe('call')
  })

  it('연결은 비율 1, 타임아웃 3초, 재시도 0, 가중치 100 으로 만들어진다', () => {
    expect(createConnection('c1', 'api', 'db')).toEqual({
      id: 'c1',
      from: 'api',
      to: 'db',
      share: 1,
      timeout: 3,
      retries: 0,
      weight: 100,
      primary: false,
    })
  })
})
