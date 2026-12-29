// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { zoneOf, ZONES } from '../cluster/clusterText'
import type { Architecture } from '../sim/architecture'
import { ROOMY_CLUSTER, compute } from '../sim/testing'
import { seoulOnly } from '../sim/products'
import { deploymentNamesIn, kubeNameOf, kubeNodeNameOf, nodeClaimNameOf, nodeGroupNameOf, podNameOf, replicaSetNameOf } from './names'

const LETTERS = 'bcdfghjklmnpqrstvwxz2456789'

describe('SPEC-023 Events — 이름', () => {
  it.each([
    ['API 서버', 'api'],
    ['API server', 'api-server'],
    ['워커', 'app'],
    ['  My_API -- v2 (서울) ', 'my-api-v2'],
    ['', 'app'],
  ])('AC-8 요소의 이름 "%s"는 영문자와 숫자만 남아 "%s"가 된다', (name, expected) => {
    expect(kubeNameOf(name)).toBe(expected)
  })

  it('AC-8 같은 클러스터에서 겹치면 요소 목록에서 뒤의 것에 -2, -3 이 붙고, 이미 있는 이름은 건너뛴다', () => {
    const named = (id: string, name: string) => ({ ...compute(id), name })
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [named('a', '워커'), named('b', 'app 2'), named('c', '일꾼'), named('d', 'App'), compute('lambda', {}, 'lambda')],
      connections: [],
    }
    expect([...deploymentNamesIn(architecture, 'r0')]).toEqual([['a', 'app'], ['b', 'app-2'], ['c', 'app-3'], ['d', 'app-4']])
    expect([...deploymentNamesIn(architecture, 'r1')]).toEqual([])
  })

  it('AC-8 ReplicaSet 의 뒤는 32비트 해시의 십진수를 쿠버네티스의 글자로 바꾼 것이고, 요소에서 정해진다', () => {
    // 십진수의 숫자 0~9 는 글자표에서 이 열 개로만 간다
    for (const id of ['api', 'worker', 'e1', 'e2']) expect(replicaSetNameOf('api', id, 1)).toMatch(/^api-[456789bcdf]{1,10}$/)
    expect(replicaSetNameOf('api', 'e1', 1)).toBe(replicaSetNameOf('api', 'e1', 1))
    expect(replicaSetNameOf('api', 'e1', 1)).not.toBe(replicaSetNameOf('api', 'e2', 1))
  })

  it('AC-8 파드의 이름은 ReplicaSet 에 다섯 글자를 붙인 것이고, 파드마다 다르다', () => {
    const names = Array.from({ length: 5000 }, (_, index) => podNameOf('api-7d9f8c5b6', 'api', index + 1))
    expect(new Set(names).size).toBe(5000)
    for (const name of names) expect(name).toMatch(new RegExp(`^api-7d9f8c5b6-[${LETTERS}]{5}$`))
    // 파드의 수에는 위 끝이 없다
    expect(podNameOf('api', 'api', 1e12)).toMatch(new RegExp(`^api-[${LETTERS}]{5}$`))
  })

  it('AC-8 노드의 이름은 영역의 차례와 10 + 번호이고, us-east-1 만 ec2.internal 이다', () => {
    expect(kubeNodeNameOf('ap-northeast-2', 1)).toBe('ip-10-0-1-11.ap-northeast-2.compute.internal')
    expect(kubeNodeNameOf('ap-northeast-2', 2)).toBe('ip-10-0-2-12.ap-northeast-2.compute.internal')
    expect(kubeNodeNameOf('eu-central-1', 6)).toBe('ip-10-0-3-16.eu-central-1.compute.internal')
    expect(kubeNodeNameOf('us-east-1', 4)).toBe('ip-10-0-1-14.ec2.internal')
    // 화면이 노드를 놓는 영역과 같다
    for (let number = 1; number <= 9; number += 1) expect(kubeNodeNameOf('us-east-1', number)).toContain(`ip-10-0-${ZONES.indexOf(zoneOf(number)) + 1}-`)
  })

  it('AC-8 오래 돌아 노드의 번호가 커져도 주소가 255 를 넘지 않고 겹치지 않는다', () => {
    const names = Array.from({ length: 1000 }, (_, index) => kubeNodeNameOf('us-east-1', index + 1))
    expect(new Set(names).size).toBe(1000)
    expect([names[239], names[240]]).toEqual(['ip-10-0-3-250.ec2.internal', 'ip-10-0-4-11.ec2.internal'])
    for (const name of names) expect(Math.max(...name.split('.')[0].split('-').slice(1).map(Number))).toBeLessThanOrEqual(255)
  })

  it('AC-8 NodeClaim 은 노드마다, 노드 그룹은 리전마다 다르다', () => {
    expect(nodeClaimNameOf('r0', 1)).toMatch(new RegExp(`^default-[${LETTERS}]{5}$`))
    expect(new Set([nodeClaimNameOf('r0', 1), nodeClaimNameOf('r0', 2), nodeClaimNameOf('r1', 1)]).size).toBe(3)
    expect(nodeGroupNameOf('r0')).toMatch(/^eks-default-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(nodeGroupNameOf('r0')).not.toBe(nodeGroupNameOf('r1'))
  })
})
