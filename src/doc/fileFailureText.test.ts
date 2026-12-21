// @vitest-environment node
// 파일을 열지 못한 알림의 문장 (SPEC-004 "파일 불러오기"의 표)
import { describe, expect, it } from 'vitest'
import { problemText } from '../canvas/problemText'
import { createConnection, type Architecture } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { validateArchitecture } from '../sim/validate'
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

  it('AC-34 검사에 걸리면 첫 문제의 문장', () => {
    const cycle: Architecture = {
      ...BASELINE_ARCHITECTURE,
      connections: [...BASELINE_ARCHITECTURE.connections, createConnection('loop', 'worker', 'api')],
    }
    const problems = validateArchitecture(cycle)
    expect(problems.length).toBeGreaterThan(0)
    expect(fileFailureText({ code: 'invalid', problems })).toBe(`파일을 열지 못했습니다 — ${problemText(problems[0])}`)
  })
})
