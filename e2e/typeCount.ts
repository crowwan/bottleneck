import { expect, type Page } from '@playwright/test'

// 보이는 글자를 세는 도우미(SPEC-014 AC-31 · 32 · 33). 세는 법은 화면 점검 때의 것(docs/audit/ui-v1/collect.mjs)이라 그때의 숫자와 견줄 수 있다:
// - 글자 조각: 화면에 보이는 글자 마디(text node) 하나가 하나. "초당"과 "500"처럼 나뉘어 있으면 둘이다. 글자 칸과 고르는 칸의 값도 하나씩
// - 세지 않는 것: 창 밖, 스크롤하는 상자에 잘린 것, 숨긴 것(visibility, 읽히기만 하는 글자), 안쪽 화면에 덮인 것(inert)
// - 굵은 글씨: 그 가운데 굵기가 600 이상인 것

// 화면의 구역. 창 전체의 틀이 바뀌어 점검 때의 구역(위 줄 · 그래프 띠 · 설정 패널)을 지금 조각으로 잇는다. 어디에도 없는 것은 "그 밖"(알림 · 전체 보기)
const REGIONS = [
  ['문서', '.piece[data-place="doc"]'],
  ['요약', '.piece[data-place="summary"]'],
  ['놓기', '.piece[data-place="palette"]'],
  ['카드', '.card'],
  ['그래프 판', '.sheet[data-place="graph"]'],
  ['조작', '.piece[data-place="controls"]'],
  ['구성도 틀', '.diagram-frame, .zone-band'], // 캔버스 안이라 캔버스보다 먼저 견준다
  ['캔버스', '.floating-floor'],
] as const

export const FRAMES: (typeof REGIONS)[number][0] = '구성도 틀'
const FRAME_NAMES = 9 // 리전 · VPC · 가용 영역 · 서브넷 셋 + 영역 띠의 영역 이름 셋

export type TextPiece = { region: string; text: string; bold: boolean }

export type Count = {
  pieces: TextPiece[]
  covered: Record<string, number> // 조각마다 가리는 넓이(창에 대한 %)
}

export async function countText(page: Page): Promise<Count> {
  return page.evaluate((regions) => {
    const BOLD = 600 // --weight-bold
    const isCut = (el: Element, rect: DOMRect): boolean => {
      for (let box: Element | null = el; box !== null && box !== document.body; box = box.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(box)
        if (!/(auto|scroll|hidden)/.test(overflowX + overflowY)) continue
        const edge = box.getBoundingClientRect()
        if (rect.top >= edge.bottom || rect.bottom <= edge.top || rect.left >= edge.right || rect.right <= edge.left) return true
      }
      return false
    }
    const isShown = (el: Element, rect: DOMRect): boolean => {
      if (el.closest('[inert]') !== null) return false // 클러스터 안에 있는 동안 덮인 바깥 캔버스(SPEC-017)
      if (rect.width < 1 || rect.height < 1 || rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) return false
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || style.clipPath === 'inset(50%)' || style.clip === 'rect(0px, 0px, 0px, 0px)') return false
      return !isCut(el, rect)
    }
    const pieceOf = (el: Element, text: string): { region: string; text: string; bold: boolean } => ({
      region: regions.find(([, selector]) => el.closest(selector) !== null)?.[0] ?? '그 밖',
      text,
      bold: Number(getComputedStyle(el).fontWeight) >= BOLD,
    })

    const pieces: { region: string; text: string; bold: boolean }[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode
      const text = node.textContent?.trim() ?? ''
      const el = node.parentElement
      if (text === '' || el === null) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      if (isShown(el, range.getBoundingClientRect())) pieces.push(pieceOf(el, text))
    }
    for (const field of document.querySelectorAll('input:not([type=range]):not([type=file]):not([type=radio]):not([type=checkbox]), select')) {
      if (!isShown(field, field.getBoundingClientRect())) continue
      const value = field instanceof HTMLSelectElement ? field.selectedOptions[0]?.text : field instanceof HTMLInputElement ? field.value : ''
      pieces.push(pieceOf(field, value ?? ''))
    }

    // 뜬 조각끼리는 겹치지 않으므로(AC-2 · 28) 넓이를 더한다
    const covered: Record<string, number> = {}
    for (const [name, selector] of regions) {
      if (name === '캔버스' || name === '구성도 틀') continue
      const box = document.querySelector(selector)?.getBoundingClientRect()
      if (box !== undefined) covered[name] = (box.width * box.height * 100) / (innerWidth * innerHeight)
    }
    return { pieces, covered }
  }, REGIONS)
}

// frames: 따로 세는 구성도 틀의 글자. 적지 않으면 리전 하나의 것이다
export type Limits = { pieces: number; bold: number; covered: number; frames?: number }

// 한국어 화면(type-count.spec.ts)의 상한. 영어 화면(language-type-count.spec.ts)은 가리는 넓이만 다르다(아래 inEnglish)
export const BEFORE_PICK: Limits = { pieces: 60, bold: 16, covered: 12 }
// 처음 열리는 예시 "큐로 나눈 비동기 작업"(SPEC-014 AC-42). 센 값 그대로라 여유가 없다. 블록이 여덟이라 블록 넷에서 잰 위의 상한보다 캔버스의 글자가 많다
export const FIRST_EXAMPLE: Limits = { ...BEFORE_PICK, pieces: 61, bold: 12 }
export const FIRST_EXAMPLE_DOWN: Limits = { ...FIRST_EXAMPLE, pieces: 67, bold: 13 }
// 배포 중에는 배지와 뜨는 중인 노드의 수가 하나씩 는다(SPEC-024 AC-19)
export const FIRST_EXAMPLE_ROLLING: Limits = { ...FIRST_EXAMPLE, pieces: 63 }
// 리전이 둘인 문서(SPEC-019 AC-16). 예시 여덟째에서 센 값 그대로라 여유가 없다. 블록이 아홉이고 틀이 두 벌이라 리전 하나보다 많다
export const TWO_REGIONS: Limits = { pieces: 70, bold: 13, covered: 12, frames: 18 }
export const TWO_REGIONS_DOWN: Limits = { ...TWO_REGIONS, pieces: 73, bold: 14 }
// 위의 예시에서 서울이 멈춘 동안(SPEC-020 "보기"). 센 값 그대로다: 판정 전, 다 넘어간 뒤
export const TWO_REGIONS_OUTAGE: Limits = { ...TWO_REGIONS, pieces: 69 }
export const TWO_REGIONS_MOVED: Limits = { ...TWO_REGIONS, pieces: 73, bold: 14 }
// 예시 아홉째에서 버지니아의 API 서버만 넘친 동안: DB 는 받아 내 여덟째의 구성보다 적다
export const TWO_REGIONS_FULL: Limits = { ...TWO_REGIONS, pieces: 72, bold: 14 }
export const PICKED: Limits = { pieces: 95, bold: 16, covered: 32 }

// 영어 화면은 글자만큼 조각이 늘어나 가리는 넓이의 상한이 1%p 넓다(SPEC-021 "긴 글자"). 글자 조각 · 굵은 글씨 · 틀의 글자와, 카드가 뜬 뒤의 상한은 한국어와 같다
const ENGLISH_COVERED = 13
export const inEnglish = (limits: Limits): Limits => ({ ...limits, covered: Math.max(limits.covered, ENGLISH_COVERED) })

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0)

// 상한과 견준다. 넘으면 실패 글에 조각마다의 수와 글자가 나와, 다음에 무엇이 늘었는지 알 수 있다
export function expectWithin(count: Count, limits: Limits, when: string): void {
  // 구성도 틀의 이름표 여섯과 영역 띠의 이름 셋(리전마다)은 상한과 따로 센다(SPEC-016 "블록의 숫자")
  const counted = count.pieces.filter((piece) => piece.region !== FRAMES)
  const frames = count.pieces.length - counted.length
  const measured = { pieces: counted.length, bold: counted.filter((piece) => piece.bold).length, covered: sum(Object.values(count.covered)) }
  const lines = [...REGIONS.map(([name]) => name), '그 밖'].map((name) => {
    const inside = count.pieces.filter((piece) => piece.region === name)
    const texts = inside.map(({ text, bold }) => (bold ? `**${text}**` : text)).join(' | ')
    return `  ${name} ${inside.length}(굵게 ${inside.filter((piece) => piece.bold).length}, 가림 ${(count.covered[name] ?? 0).toFixed(2)}%): ${texts}`
  })
  const maxFrames = limits.frames ?? FRAME_NAMES
  const report = [
    `${when}: 글자 조각 ${measured.pieces}/${limits.pieces}, 굵은 글씨 ${measured.bold}/${limits.bold}, 가리는 넓이 ${measured.covered.toFixed(2)}/${limits.covered}% (구성도 틀의 이름표 ${frames}/${maxFrames} 는 따로). 넘으면 상한을 올리지 말고 글자를 줄인다`,
    ...lines,
  ].join('\n')
  // 아무것도 못 세고 지나가지 않게: 조각 넷은 늘 있다
  expect(Object.keys(count.covered), report).toEqual(expect.arrayContaining(['문서', '요약', '놓기', '조작']))
  expect(frames, report).toBeLessThanOrEqual(maxFrames)
  expect(measured.pieces, report).toBeLessThanOrEqual(limits.pieces)
  expect(measured.bold, report).toBeLessThanOrEqual(limits.bold)
  expect(measured.covered, report).toBeLessThanOrEqual(limits.covered)
}
