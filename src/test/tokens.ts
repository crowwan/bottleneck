// tokens.css 를 읽어 토큰 값을 꺼낸다. 테스트가 값을 다시 적지 않고 토큰 파일에서 읽게 한다

export interface TokenSheet {
  // 맨 위 :root. v0.1 은 밝은 판 하나뿐이다
  base: Map<string, string>
  // prefers-reduced-motion: reduce 안의 :root
  reducedMotion: Map<string, string>
}

const BASE_BLOCK = /^:root\s*\{([^}]*)\}/m
const REDUCED_MOTION_BLOCK = /@media \(prefers-reduced-motion: reduce\)\s*\{\s*:root\s*\{([^}]*)\}/
const DECLARATION = /(--[\w-]+)\s*:\s*([^;]+);/g
const VAR_REFERENCE = /^var\((--[\w-]+)\)$/

function declarations(body: string): Map<string, string> {
  const tokens = new Map<string, string>()
  for (const [, name, value] of body.matchAll(DECLARATION)) tokens.set(name, value.trim())
  return tokens
}

function block(css: string, pattern: RegExp, label: string): Map<string, string> {
  const match = pattern.exec(css)
  if (!match) throw new Error(`tokens.css 에 ${label} 블록이 없다`)
  return declarations(match[1])
}

// 주석 안의 괄호·쌍점이 블록과 선언으로 읽히지 않게 먼저 지운다
export function withoutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

export function parseTokens(css: string): TokenSheet {
  const code = withoutComments(css)
  return {
    base: block(code, BASE_BLOCK, '맨 위 :root'),
    reducedMotion: block(code, REDUCED_MOTION_BLOCK, 'prefers-reduced-motion: reduce'),
  }
}

// 토큰이 실제로 갖는 값. var() 참조는 따라가서 푼다
export function tokenValue(sheet: TokenSheet, name: string): string {
  const value = sheet.base.get(name)
  if (value === undefined) throw new Error(`tokens.css 에 ${name} 가 없다`)
  const reference = VAR_REFERENCE.exec(value)
  return reference ? tokenValue(sheet, reference[1]) : value
}
