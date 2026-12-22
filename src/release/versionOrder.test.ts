// @vitest-environment node
// 버전 글자의 앞뒤 (SPEC-007 기술 메모 "본 버전")
import { describe, expect, it } from 'vitest'
import { compareVersions, isVersion } from './versionOrder'

describe('SPEC-007 새로운 기능 보기 — 버전 글자의 앞뒤', () => {
  it('앞뒤를 글자가 아니라 숫자로 견준다("0.10" 이 "0.9" 보다 새것)', () => {
    expect(compareVersions('0.10', '0.9')).toBeGreaterThan(0)
    expect(compareVersions('0.9', '0.10')).toBeLessThan(0)
    expect(compareVersions('10.0', '9.9')).toBeGreaterThan(0)
  })

  it('앞자리가 먼저다("1.0" 이 "0.10" 보다 새것)', () => {
    expect(compareVersions('1.0', '0.10')).toBeGreaterThan(0)
    expect(compareVersions('0.10', '1.0')).toBeLessThan(0)
  })

  it('같은 버전은 0 이다', () => {
    expect(compareVersions('0.2', '0.2')).toBe(0)
  })

  it('숫자 둘을 점으로 이은 것만 버전으로 본다', () => {
    for (const text of ['0.1', '0.10', '12.34']) expect(isVersion(text), text).toBe(true)
    for (const text of ['', '2', 'v0.2', '0.2.1', '0.', '.2', '0.x', '-0.2', ' 0.2', '0.2\n', '1e1.0', '00.2', '{"seen":"0.2"}']) {
      expect(isVersion(text), JSON.stringify(text)).toBe(false)
    }
  })

  it('알 수 없는 모양이 끼면 새것도 옛것도 같은 것도 아니다(NaN)', () => {
    expect(compareVersions('v0.2', '0.1')).toBeNaN()
    expect(compareVersions('0.1', 'x.9')).toBeNaN()
  })
})
