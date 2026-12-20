// @vitest-environment node
// 점의 시간·거리는 토큰 파일에만 있고(design.md), 그리는 쪽은 그 토큰을 읽어 쓴다
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseTokens, tokenValue } from '../test/tokens'
import { DOT_TOKENS, readDotTokens } from './dotTokens'

const sheet = parseTokens(readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8'))

function reader(values: Record<string, string>): (name: string) => string {
  return (name) => values[name] ?? ''
}

describe('SPEC-002 흐르는 점 — 토큰 읽기', () => {
  it('점이 연결 하나를 지나는 시간(ms·s)과 선 끝에서 멈추는 거리(px)를 읽는다', () => {
    expect(readDotTokens(reader({ [DOT_TOKENS.travel]: ' 900ms', [DOT_TOKENS.stop]: '14px' }))).toEqual({
      travelMs: 900,
      stop: 14,
    })
    expect(readDotTokens(reader({ [DOT_TOKENS.travel]: '1.2s', [DOT_TOKENS.stop]: '0px' })).travelMs).toBe(1200)
  })

  it('빌드가 줄여 쓴 값(900ms → .9s, 0.5px → .5px)도 읽는다', () => {
    expect(readDotTokens(reader({ [DOT_TOKENS.travel]: '.9s', [DOT_TOKENS.stop]: '.5px' }))).toEqual({
      travelMs: 900,
      stop: 0.5,
    })
  })

  it('토큰이 없거나 읽을 수 없는 값이면 알린다(점이 조용히 사라지지 않게)', () => {
    expect(() => readDotTokens(reader({ [DOT_TOKENS.stop]: '14px' }))).toThrow(DOT_TOKENS.travel)
    expect(() => readDotTokens(reader({ [DOT_TOKENS.travel]: '0ms', [DOT_TOKENS.stop]: '14px' }))).toThrow()
    expect(() => readDotTokens(reader({ [DOT_TOKENS.travel]: '900ms', [DOT_TOKENS.stop]: 'auto' }))).toThrow()
  })

  it('읽는 토큰이 tokens.css 에 있고 그 값으로 읽힌다', () => {
    const tokens = readDotTokens((name) => tokenValue(sheet, name))
    expect(tokens.travelMs).toBeGreaterThan(0)
    expect(tokens.stop).toBeGreaterThan(0)
  })
})
