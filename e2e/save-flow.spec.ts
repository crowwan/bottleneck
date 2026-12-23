import { expect, test, type Page } from '@playwright/test'
import {
  blocksOf,
  exportFile,
  importFile,
  nameButtonOf,
  noticeOf,
  opened,
  openFromMenu,
  paletteButton,
  shownBlocksOf,
} from './docPage'

// SPEC-004 저장과 예시를 한 번에 지나가는 흐름(AC-41, #92): 실제 localStorage·새로 고침·내려받기·파일 고르는 창으로 본다.
// 테스트마다 새 컨텍스트라 저장소가 비어 있는 데서 시작한다(처음 방문). 시간에 기대지 않고 저장·그리기는 expect.poll 로 기다린다

const FIRST_NAME = '큐로 나눈 비동기 작업'
const FIRST_ELEMENTS = 8
const KEPT_NOTE = ' · 방금 것은 메뉴에 남았습니다'

// 캔버스 블록의 이름(접근 이름의 첫 조각 — 뒤는 도는 값이라 바뀐다)을 차례대로
async function blockNames(page: Page): Promise<string[]> {
  return (await shownBlocksOf(page)).evaluateAll((blocks) => blocks.map((block) => (block.getAttribute('aria-label') ?? '').split(',')[0]))
}

// 저장소에 쓰인 지금 문서의 이름과 요소 수(없으면 null)
async function savedCurrent(page: Page): Promise<{ name: string; elements: number } | null> {
  return page.evaluate(() => {
    const text = localStorage.getItem('bottleneck.current')
    if (text === null) return null
    const saved: unknown = JSON.parse(text)
    if (typeof saved !== 'object' || saved === null || !('file' in saved) || typeof saved.file !== 'string') return null
    const file: unknown = JSON.parse(saved.file)
    if (typeof file !== 'object' || file === null || !('name' in file) || !('elements' in file) || !Array.isArray(file.elements)) return null
    return { name: String(file.name), elements: file.elements.length }
  })
}

test.describe('SPEC-004 저장과 예시 — 전체 흐름', () => {
  test('AC-41 처음 방문 → 요소 하나 놓기 → 새로 고침 → 그대로 → "API 서버 + DB" 열기 → 방금 것 되살리기 → 내보내기 → 빈 캔버스 → 불러오기까지 한 번에 된다', async ({ page }) => {
    // 처음 방문: 저장된 것이 없고 "큐로 나눈 비동기 작업"이 열린다
    await page.goto('/')
    await opened(page)
    expect(await page.evaluate(() => localStorage.getItem('bottleneck.current'))).toBeNull()
    await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)

    // 요소 하나 놓기 → 저절로 저장된다
    await paletteButton(page, '컴퓨트').click()
    await expect.poll(() => blocksOf(page).count()).toBe(FIRST_ELEMENTS + 1)
    const placed = await blockNames(page)
    await expect.poll(() => savedCurrent(page)).toEqual({ name: FIRST_NAME, elements: FIRST_ELEMENTS + 1 })

    // 새로 고침 → 놓은 요소까지 그대로
    await page.reload()
    await opened(page)
    await expect.poll(() => blockNames(page)).toEqual(placed)
    await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)

    // "API 서버 + DB" 열기 → 고치던 것은 방금 것으로
    await openFromMenu(page, 'API 서버 + DB')
    await expect(nameButtonOf(page)).toHaveAccessibleName('API 서버 + DB')
    await expect(noticeOf(page)).toHaveText(`API 서버 + DB 열림${KEPT_NOTE}`)
    await expect.poll(() => blockNames(page)).toEqual(['사용자', 'ALB', 'API 서버', 'DB'])

    // 방금 것 되살리기 → 놓은 요소까지 돌아온다(손대지 않은 예시는 방금 것이 되지 않는다)
    await openFromMenu(page, '방금 것 되살리기')
    await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)
    await expect(noticeOf(page)).toHaveText(`${FIRST_NAME} 열림`)
    await expect.poll(() => blockNames(page)).toEqual(placed)

    // 내보내기 → 〈이름〉.json 에 놓은 요소까지 든다
    const exported = await exportFile(page)
    expect(exported.name).toBe(`${FIRST_NAME}.json`)
    const file: { name: string; elements: Array<{ name: string }> } = JSON.parse(exported.text)
    expect(file.name).toBe(FIRST_NAME)
    expect(file.elements.map((element) => element.name)).toEqual(placed)

    // 빈 캔버스 → 되살린 것(고친 것)은 방금 것으로
    await openFromMenu(page, '빈 캔버스')
    await expect(nameButtonOf(page)).toHaveAccessibleName('이름 없는 아키텍처')
    await expect(noticeOf(page)).toHaveText(`이름 없는 아키텍처 열림${KEPT_NOTE}`)
    await expect.poll(() => blocksOf(page).count()).toBe(0)

    // 그 파일 불러오기 → 같은 것이 열린다(다시 내보내면 같은 글자)
    await importFile(page, exported)
    await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)
    await expect(noticeOf(page)).toHaveText(`${FIRST_NAME} 열림`)
    await expect.poll(() => blockNames(page)).toEqual(placed)
    expect((await exportFile(page)).text).toBe(exported.text)

    // 이 흐름에서 열지 못한 알림(닫기가 있는 것)은 없었다
    await expect(page.getByRole('button', { name: '알림 닫기' })).toHaveCount(0)
  })
})
