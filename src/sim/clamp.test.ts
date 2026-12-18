// @vitest-environment node
// 계산 모듈은 브라우저 없이 돈다. DOM 이 없는 node 환경에서 테스트해 그것을 함께 지킨다
import { describe, expect, it } from 'vitest'
import { clamp } from './clamp'

describe('clamp', () => {
  it('범위 안의 값은 그대로 둔다', () => {
    expect(clamp(0.5, 0, 1)).toBe(0.5)
  })

  it('범위를 벗어난 값은 가까운 끝으로 자른다', () => {
    expect(clamp(-3, 0, 1)).toBe(0)
    expect(clamp(7, 0, 1)).toBe(1)
  })
})
