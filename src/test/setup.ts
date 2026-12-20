// jest-dom 매처(toBeInTheDocument 등)를 Vitest expect 에 등록한다
import '@testing-library/jest-dom/vitest'
import './reactFlow'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Vitest globals 를 쓰지 않아 Testing Library 자동 정리가 돌지 않는다 → 테스트마다 직접 정리한다
afterEach(() => {
  cleanup()
})
