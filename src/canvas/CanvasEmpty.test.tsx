import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CanvasEmpty } from './CanvasEmpty'

describe('SPEC-003 빈 캔버스', () => {
  it('AC-29 요소가 하나도 없을 때의 안내 한 줄을 보인다', () => {
    render(<CanvasEmpty />)

    expect(screen.getByText('왼쪽 줄에서 요소를 끌어다 놓으세요')).toBeVisible()
  })
})
