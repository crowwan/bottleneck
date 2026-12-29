// @vitest-environment node
// Service 이름표와 올리면 뜨는 정보의 글자: 어느 연결에 있는지, 세 상태의 파드를 어떻게 세는지
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement } from '../sim/products'
import { createState, readResult, type ElementResult, type SimResult } from '../sim/step'
import { servicesOf } from './service'

const AT = { x: 0, y: 0 }

// 부르는 것 셋(발생원·Lambda·큐)이 Deployment 로 이어지고, Deployment 는 Lambda 를 부른다
const ARCHITECTURE: Architecture = {
  ...BASELINE_ARCHITECTURE,
  elements: [
    createElement('user', { id: 'user', name: '사용자', ...AT }),
    createElement('lambda', { id: 'hook', name: '웹훅', ...AT }),
    createElement('sqs', { id: 'queue', name: '큐', ...AT }),
    createElement('eks', { id: 'api', name: 'api', ...AT }),
    createElement('lambda', { id: 'fn', name: '함수', ...AT }),
  ],
  connections: [
    createConnection('from-user', 'user', 'api'),
    createConnection('from-lambda', 'hook', 'api'),
    createConnection('from-queue', 'queue', 'api'),
    createConnection('to-lambda', 'api', 'fn'),
    createConnection('to-queue', 'hook', 'queue'),
  ],
}

function resultWith(pods: Partial<Pick<ElementResult, 'count' | 'starting' | 'notReady' | 'unplaced' | 'terminating' | 'rollout'>>): SimResult {
  const result = readResult(createState(ARCHITECTURE))
  const api = result.elements.get('api')
  if (api === undefined) throw new Error('api 의 결과가 없다')
  return { ...result, elements: new Map(result.elements).set('api', { ...api, ...pods }) }
}

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — Service 의 글자', () => {
  it('AC-21 Deployment 로 들어오는 호출마다 있고, 꺼내기·Lambda 로 가는 호출·넣기에는 없다', () => {
    const services = servicesOf(ARCHITECTURE, resultWith({}))

    expect([...services.keys()]).toEqual(['from-user', 'from-lambda'])
    expect(services.get('from-user')).toMatchObject({ label: 'Service 8/8' })
  })

  it('AC-22 N 은 Ready, M 은 Running·ContainerCreating·Pending 을 모두 센 수다', () => {
    const services = servicesOf(ARCHITECTURE, resultWith({ count: 5, starting: 1, unplaced: 2 }))

    expect(services.get('from-user')?.label).toBe('Service 5/8')
    expect(services.get('from-lambda')?.label).toBe('Service 5/8')
  })

  it('SPEC-022 AC-4 N 은 Ready 인 파드뿐이고, M 은 준비 전인 파드를 세고 Terminating 인 파드는 세지 않는다', () => {
    const services = servicesOf(ARCHITECTURE, resultWith({ count: 4, starting: 1, notReady: 2, unplaced: 1, terminating: 3 }))

    expect(services.get('from-user')?.label).toBe('Service 4/8')
  })

  it('SPEC-024 배포 중의 M 은 떠 있는 파드의 수가 아니라 배포가 지키는 replicas 다', () => {
    const rolling: ElementResult['rollout'] = { state: 'running', version: 2, replicas: 8, updated: 4, startedAt: 60 }
    expect(servicesOf(ARCHITECTURE, resultWith({ count: 6, starting: 2, unplaced: 2, rollout: rolling })).get('from-user')?.label).toBe('Service 6/8')
    expect(servicesOf(ARCHITECTURE, resultWith({ count: 8, rollout: { state: 'finished', startedAt: 60, finishedAt: 125 } })).get('from-user')?.label).toBe('Service 8/8')
  })

  it('AC-23 올리면 뜨는 정보의 한 줄이 같은 수를 문장으로 말한다', () => {
    const services = servicesOf(ARCHITECTURE, resultWith({ count: 5, starting: 1, unplaced: 2 }))

    expect(services.get('from-user')?.line).toBe('Service — 파드 8개 가운데 Ready 5개가 받는다')
  })

  it('파드가 하나도 없으면(쉬는 중) 0/0 이고, 천이 넘으면 쉼표를 넣는다', () => {
    expect(servicesOf(ARCHITECTURE, resultWith({ count: 0, starting: 0, unplaced: 0 })).get('from-user')?.label).toBe('Service 0/0')
    expect(servicesOf(ARCHITECTURE, resultWith({ count: 400, starting: 0, unplaced: 800 })).get('from-user')?.label).toBe('Service 400/1,200')
  })

  it('아직 클러스터에 들어오지 않은 Deployment(멈춘 동안 놓았거나 Lambda 에서 바꿈)는 0/0 이다', () => {
    const { elements, ...rest } = resultWith({})
    const without = new Map(elements)
    without.delete('api')

    expect(servicesOf(ARCHITECTURE, { ...rest, elements: without }).get('from-user')?.label).toBe('Service 0/0')
    // Lambda 였을 때의 결과에는 동시 실행 수가 개수로 있고 자리 없는 수가 없다
    expect(servicesOf(ARCHITECTURE, resultWith({ count: 1000, starting: 0, unplaced: null })).get('from-user')?.label).toBe('Service 0/0')
  })
})
