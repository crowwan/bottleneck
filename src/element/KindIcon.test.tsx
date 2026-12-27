import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { KindIcon } from './KindIcon'
import { KINDS } from '../sim/architecture'
import { KIND_LABELS } from './kinds'

describe('종류 그림', () => {
  it('종류는 여덟 개다: 발생원, 로드 밸런서, 컴퓨트, 큐, 캐시, DB, 외부 API, 나누는 곳', () => {
    expect(KINDS.map((kind) => KIND_LABELS[kind])).toEqual([
      '발생원',
      '로드 밸런서',
      '컴퓨트',
      '큐',
      '캐시',
      'DB',
      '외부 API',
      '나누는 곳',
    ])
  })

  // 그림은 장식이라 역할·이름으로 찾을 수 없다. 숨겨졌는지를 보려고 svg 를 직접 본다
  it.each(KINDS)('%s 그림은 선 그림이 있고, 장식이라 보조 기술과 포커스에서 빠진다', (kind) => {
    const { container } = render(<KindIcon kind={kind} />)
    const svg = container.querySelector('svg')

    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('focusable', 'false')
    expect(svg?.childElementCount).toBeGreaterThan(0)
  })

  it('종류마다 그림이 다르다', () => {
    const drawings = KINDS.map((kind) => render(<KindIcon kind={kind} />).container.innerHTML)

    expect(new Set(drawings).size).toBe(KINDS.length)
  })
})
