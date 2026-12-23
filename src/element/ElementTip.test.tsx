import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ElementTip } from './ElementTip'

describe('올리면 뜨는 정보', () => {
  it('이름, 상태 배지, 한 줄 설명, 값 목록을 tooltip 으로 보인다', () => {
    render(
      <ElementTip
        name="작업 처리"
        state="follow"
        description="컴퓨트 · Lambda · 동시 30"
        rows={[
          ['꺼내는 양', '초당 15'],
          ['사용률', '100%'],
          ['원인', '외부 AI API'],
        ]}
      />,
    )
    const tip = screen.getByRole('tooltip')

    expect(within(tip).getByText('작업 처리')).toBeVisible()
    expect(within(tip).getByText('따라 무너짐')).toBeVisible()
    expect(within(tip).getByText('컴퓨트 · Lambda · 동시 30')).toBeVisible()
    expect(within(tip).getAllByRole('term').map((term) => term.textContent)).toEqual(['꺼내는 양', '사용률', '원인'])
    expect(within(tip).getAllByRole('definition').map((value) => value.textContent)).toEqual([
      '초당 15',
      '100%',
      '외부 AI API',
    ])
  })

  it('배지 글자를 주면 그 글자로 보인다', () => {
    render(<ElementTip name="큐" state="warn" badge="쌓이는 중" description="큐 · SQS" rows={[['쌓임', '312건']]} />)

    expect(within(screen.getByRole('tooltip')).getByText('쌓이는 중')).toBeVisible()
  })

  it('괜찮으면 상태 배지가 없다', () => {
    render(<ElementTip name="캐시" state="ok" description="캐시 · ElastiCache" rows={[['사용률', '42%']]} />)

    expect(within(screen.getByRole('tooltip')).queryByText(/아슬아슬|무너짐|괜찮음/)).not.toBeInTheDocument()
  })
})

describe('SPEC-008 올리면 뜨는 정보의 "쉬는 중"', () => {
  it('AC-8 괜찮음 상태는 배지 글자를 줄 때만 배지가 붙는다', () => {
    const { rerender } = render(<ElementTip name="워커" state="ok" badge="쉬는 중" description="Deployment · EKS" rows={[]} />)
    expect(screen.getByText('쉬는 중')).toHaveAttribute('data-tone', 'ok')

    rerender(<ElementTip name="워커" state="ok" description="Deployment · EKS" rows={[]} />)
    expect(screen.queryByText(/쉬는 중|괜찮음/)).not.toBeInTheDocument()
  })
})
