// @vitest-environment node
// 파일을 열지 못한 알림의 문장 (SPEC-004 "파일 불러오기"의 표)
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { validateArchitecture, type Problem } from '../sim/validate'
import { fileFailureText } from './fileFailureText'

const NOT_OURS = '파일을 열지 못했습니다 — bottleneck 파일이 아닙니다'

describe('SPEC-004 저장과 예시 — 파일을 열지 못한 알림의 문장', () => {
  it('AC-34 JSON 이 아니거나 모양이 다르면 "bottleneck 파일이 아닙니다"', () => {
    expect(fileFailureText({ code: 'notJson' })).toBe(NOT_OURS)
    expect(fileFailureText({ code: 'wrongShape' })).toBe(NOT_OURS)
  })

  it('AC-34 판 번호가 더 크면 "더 새 판에서 만든 파일입니다"', () => {
    expect(fileFailureText({ code: 'newerVersion' })).toBe('파일을 열지 못했습니다 — 더 새 판에서 만든 파일입니다')
  })

  it('판 번호가 더 작거나 0·소수(표에 없던 경우)는 "bottleneck 파일이 아닙니다"와 같다', () => {
    expect(fileFailureText({ code: 'otherVersion' })).toBe(NOT_OURS)
  })

  it('파일을 읽지 못하면 "bottleneck 파일이 아닙니다"와 같다', () => {
    expect(fileFailureText({ code: 'unreadable' })).toBe(NOT_OURS)
  })

  it('AC-34 검사에 걸리면 앞말과 같은 말투로 "아키텍처에 문제가 있습니다"와 첫 문제를 id 없이 짧게', () => {
    const cycle: Architecture = {
      ...BASELINE_ARCHITECTURE,
      connections: [...BASELINE_ARCHITECTURE.connections, createConnection('loop', 'worker', 'api')],
    }
    const problems = validateArchitecture(cycle)
    expect(problems[0].code).toBe('cycle')
    expect(fileFailureText({ code: 'invalid', problems })).toBe('파일을 열지 못했습니다 — 아키텍처에 문제가 있습니다(연결이 순환을 이룹니다)')
  })

  // 문제 코드마다 알림용 짧은 문장. 문제 목록 화면의 문장(problemText — "~다", id 포함)과 다르다
  it.each<readonly [string, Problem, string]>([
    ['겹치는 id(요소)', { code: 'duplicateId', target: 'element', id: 'api', field: null }, 'id 가 같은 요소가 있습니다'],
    ['겹치는 id(연결)', { code: 'duplicateId', target: 'connection', id: 'c1', field: null }, 'id 가 같은 연결이 있습니다'],
    ['없는 요소', { code: 'unknownElement', target: 'connection', id: 'c2', field: 'to' }, '연결이 가리키는 요소가 없습니다'],
    ['자기 자신', { code: 'selfConnection', target: 'connection', id: 'c3', field: null }, '연결이 자기 자신으로 갑니다'],
    ['짝', { code: 'pairNotAllowed', target: 'connection', id: 'c4', field: null }, '이을 수 없는 짝이 이어져 있습니다'],
    ['두 번째 연결', { code: 'duplicateConnection', target: 'connection', id: 'c5', field: null }, '같은 두 요소를 잇는 연결이 둘 있습니다'],
    ['순환', { code: 'cycle', target: 'connection', id: 'c6', field: null }, '연결이 순환을 이룹니다'],
    ['범위(요소)', { code: 'outOfRange', target: 'element', id: 'db', field: 'concurrency' }, '요소의 값이 범위를 벗어났습니다'],
    ['범위(연결)', { code: 'outOfRange', target: 'connection', id: 'c7', field: 'share' }, '연결의 값이 범위를 벗어났습니다'],
    ['최소>최대', { code: 'minAboveMax', target: 'element', id: 'api', field: 'autoscale.min' }, '자동 확장의 최소가 최대보다 큽니다'],
    ['사용률 기준의 minReplicas 0', { code: 'podMinZero', target: 'element', id: 'api', field: 'autoscale.min' }, '사용률 기준의 minReplicas가 0입니다'],
    ['범위(클러스터)', { code: 'outOfRange', target: 'architecture', id: null, field: 'nodes.max' }, '클러스터의 값이 범위를 벗어났습니다'],
    ['범위(리전 장애)', { code: 'outOfRange', target: 'architecture', id: null, field: 'outage.start' }, '리전 장애의 값이 범위를 벗어났습니다'],
    ['노드 최소>최대', { code: 'nodeMinAboveMax', target: 'architecture', id: null, field: 'nodes.min' }, '노드 최소가 노드 최대보다 큽니다'],
    ['모양', { code: 'unknownShape', target: 'element', id: 'user', field: 'shape' }, '트래픽의 모양이 일정·서서히·갑자기·계단·몰아서 가운데 하나가 아닙니다'],
    ['시험 길이', { code: 'unknownDuration', target: 'architecture', id: null, field: 'duration' }, '시험 길이가 5분이나 10분이 아닙니다'],
    ['리전의 수', { code: 'regionCount', target: 'architecture', id: null, field: 'regions' }, '리전이 하나도 없거나 셋보다 많습니다'],
    ['겹친 리전', { code: 'duplicateRegion', target: 'architecture', id: null, field: 'regions' }, '같은 리전이 둘 있습니다'],
    ['없는 리전', { code: 'unknownRegion', target: 'element', id: 'db', field: 'region' }, '요소가 가리키는 리전이 없습니다'],
  ])('검사에 걸린 문제: %s', (_, problem, reason) => {
    const text = fileFailureText({ code: 'invalid', problems: [problem] })
    expect(text).toBe(`파일을 열지 못했습니다 — 아키텍처에 문제가 있습니다(${reason})`)
    if (problem.id !== null) expect(text).not.toContain(problem.id)
  })
})
