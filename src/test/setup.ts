// jest-dom 매처(toBeInTheDocument 등)를 Vitest expect 에 등록한다
import '@testing-library/jest-dom/vitest'
import './reactFlow'
import './dialog'
import { readFileSync } from 'node:fs'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Vitest 는 CSS import(?raw 도)를 빈 글자로 바꾼다. 토큰을 읽는 화면 코드(흐르는 점의 시간·거리)가
// 실제 값을 읽게 토큰 파일을 그대로 읽어 문서에 넣는다
if (typeof document !== 'undefined') {
  const style = document.createElement('style')
  style.textContent = readFileSync(`${process.cwd()}/src/styles/tokens.css`, 'utf8')
  document.head.append(style)
}

// Vitest globals 를 쓰지 않아 Testing Library 자동 정리가 돌지 않는다 → 테스트마다 직접 정리한다
afterEach(() => {
  cleanup()
})
