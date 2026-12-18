import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from './App'

describe('앱 뼈대', () => {
  it('첫 화면에 앱 이름 "bottleneck" 이 보인다', () => {
    render(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'bottleneck' })).toBeInTheDocument()
  })
})
