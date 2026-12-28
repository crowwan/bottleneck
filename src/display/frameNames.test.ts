// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { diagramFrameNameOf } from './frameNames'

describe('SPEC-018 구성도 틀의 이름표', () => {
  it('AC-16 이름표는 리전이 하나면 코드만이고, 둘 이상이면 이름이 붙는다', () => {
    expect(diagramFrameNameOf('region', 'us-east-1', null)).toBe('리전 us-east-1')
    expect(diagramFrameNameOf('region', 'us-east-1', '버지니아')).toBe('리전 us-east-1 · 버지니아')
    expect(diagramFrameNameOf('vpc', 'us-east-1', '버지니아')).toBe('VPC')
  })
})
