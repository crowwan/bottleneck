import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CanvasEmpty } from './CanvasEmpty'

describe('SPEC-003 빈 캔버스', () => {
  it('AC-29 요소가 하나도 없을 때의 안내 한 줄을 보인다', () => {
    render(<CanvasEmpty editable />)

    expect(screen.getByText('오른쪽 줄에서 요소를 끌어다 놓으세요')).toBeVisible()
  })

  it('AC-29 보기만 하는 좁은 화면에서는 놓기 줄을 말하지 않는다', () => {
    render(<CanvasEmpty editable={false} />)

    expect(screen.getByText('요소가 없습니다. 넓은 화면에서 놓을 수 있습니다')).toBeVisible()
  })
})
