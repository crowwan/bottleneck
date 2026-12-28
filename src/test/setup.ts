// jest-dom 매처(toBeInTheDocument 등)를 Vitest expect 에 등록한다
import '@testing-library/jest-dom/vitest'
import './reactFlow'
import './dialog'
import { readFileSync } from 'node:fs'
import { afterEach, expect } from 'vitest'
import { cleanup } from '@testing-library/react'
import { setLanguage } from '../language/language'
import { BROWSER_TIMER } from '../timer'

// Vitest 는 CSS import(?raw 도)를 빈 글자로 바꾼다. 토큰을 읽는 화면 코드(흐르는 점의 시간·거리)가
// 실제 값을 읽게 토큰 파일을 그대로 읽어 문서에 넣는다
if (typeof document !== 'undefined') {
  const style = document.createElement('style')
  style.textContent = readFileSync(`${process.cwd()}/src/styles/tokens.css`, 'utf8')
  document.head.append(style)
}

// 실제 타이머를 건 테스트는 바로 떨어뜨린다: 남은 콜백은 화면 환경이 내려간 뒤에 불려 느린 기계에서만 오류가 된다.
// 막아 둔 것이라 실제로 걸리지는 않는다. App 을 그리는 테스트는 src/test/frames.ts 의 manualTimer 를 timer 로 넣는다.
// vi.spyOn 이 아니라 바꿔 둔다(테스트의 vi.restoreAllMocks 가 풀지 못하게)
let browserTimerUses = 0
BROWSER_TIMER.set = () => {
  browserTimerUses += 1
  return 0
}

// Vitest globals 를 쓰지 않아 Testing Library 자동 정리가 돌지 않는다 → 테스트마다 직접 정리한다
afterEach(() => {
  cleanup()
  setLanguage('ko') // 테스트는 한국어로 돈다(SPEC-021). 언어를 바꾼 테스트가 다음 테스트에 새지 않게
  const used = browserTimerUses
  browserTimerUses = 0
  expect(used, '실제 타이머(BROWSER_TIMER)를 썼다. manualTimer 를 넣는다').toBe(0)
})
