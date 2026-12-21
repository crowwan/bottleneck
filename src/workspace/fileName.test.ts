// @vitest-environment node
// 내보낼 파일 이름 (SPEC-004 "파일로 내보내기")
import { describe, expect, it } from 'vitest'
import { exportFileName } from './fileName'

describe('SPEC-004 저장과 예시 — 내보낼 파일 이름', () => {
  it('AC-31 파일 이름은 〈이름〉.json 이다', () => {
    expect(exportFileName('큐로 나눈 비동기 작업')).toBe('큐로 나눈 비동기 작업.json')
  })

  it('AC-32 이름의 / \\ : * ? " < > | 는 파일 이름에서 - 가 된다', () => {
    expect(exportFileName('API 서버 / DB')).toBe('API 서버 - DB.json')
    expect(exportFileName('a\\b:c*d?e"f<g>h|i')).toBe('a-b-c-d-e-f-g-h-i.json')
  })

  it('제어 문자(줄바꿈·탭 등)도 - 가 된다', () => {
    expect(exportFileName('첫 줄\n둘째 줄\t끝')).toBe('첫 줄-둘째 줄-끝.json')
  })

  it('이름 앞뒤의 빈칸과 끝의 점은 다듬는다(Windows 가 받지 않는 끝)', () => {
    expect(exportFileName('  우리 서비스 . ')).toBe('우리 서비스.json')
    expect(exportFileName('v1.2')).toBe('v1.2.json')
  })

  it('다듬은 뒤 비면 bottleneck.json 이다', () => {
    expect(exportFileName('')).toBe('bottleneck.json')
    expect(exportFileName(' . . ')).toBe('bottleneck.json')
  })

  it('못 쓰는 글자만 있는 이름은 - 로 바뀌어 비지 않는다', () => {
    expect(exportFileName('///')).toBe('---.json')
  })
})
