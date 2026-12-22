// @vitest-environment node
// 지우기와 도는 계산 (SPEC-003 "예외와 경계 상황": 먼저 무너진 곳을 지움)
import { describe, expect, it } from 'vitest'
import { readResult, step } from '../sim/step'
import { elementOf, ONE_SECOND, run } from '../sim/testing'
import { baselineAt } from '../test/architectures'
import { applyCommand, type CommandResult } from './commands'

function succeeded(result: CommandResult): Extract<CommandResult, { ok: true }> {
  if (!result.ok) throw new Error(`명령을 받지 않았다: ${result.reason}`)
  return result
}

describe('SPEC-003 지우기 — 도는 계산', () => {
  it('먼저 무너진 곳을 지우면 다음 걸음에 남은 요소로 다시 정해진다', () => {
    // 초당 1,500 으로 120초: DB 가 먼저(0.05초) 무너지고, 작업 처리가 77초쯤 무너진다(SPEC-001 AC-31)
    const architecture = baselineAt(1500)
    const before = run(architecture, ONE_SECOND * 120)
    expect(readResult(before).firstDown).toBe('db')
    expect(elementOf(readResult(before), 'worker').downRole).toEqual({ role: 'cause' })

    const removed = succeeded(applyCommand(architecture, { type: 'removeElements', ids: ['db'] }, 100)).architecture
    const after = readResult(step(removed, before))

    expect(after.elements.has('db')).toBe(false)
    // DB 를 따라 무너져 있던 API 서버는 쌓인 것이 남아 아직 무너짐이고, 기대던 DB 가 없어져 이제 원인이다.
    // 무너진 시각은 앞 걸음의 것(0.05초쯤)을 이어 작업 처리(77초쯤)보다 이르다
    expect(elementOf(after, 'api').downRole).toEqual({ role: 'cause' })
    expect(after.firstDown).toBe('api')
  })
})
