import { expect, test, type Locator, type Page } from '@playwright/test'

// SPEC-004 방금 것 남기기와 되살리기: 실제 localStorage 와 새로 고침, 실제 배치(말줄임)로 본다(AC-22·23·24·25·26·27).
// 테스트마다 새 컨텍스트라 저장소가 비어 있는 데서 시작한다. 저장을 기다릴 때는 저장소의 값이 바뀔 때까지 expect.poll 로 다시 본다

const KEPT_KEY = 'bottleneck.kept'
const FIRST_NAME = '큐로 나눈 비동기 작업'
const ELEMENT_COUNT = 8
const KEPT_NOTE = ' · 방금 것은 메뉴에 남았습니다'
const RESTORE = '방금 것 되살리기'
const LONG_NAME = '결제 서버와 주문 처리와 알림 발송과 정산 배치와 검색 색인과 추천 계산과 쿠폰 발급과 리뷰 모음을 모두 담은 아주아주 긴 이름의 아키텍처'

type Box = { x: number; y: number; width: number; height: number }

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blocksOf(page: Page): Locator {
  return canvasOf(page).getByRole('group')
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

// 위 줄의 첫 단추가 이름 단추다(메뉴가 열리면 그 줄들이 뒤에 온다)
function nameButtonOf(page: Page): Locator {
  return page.getByRole('banner').getByRole('button').first()
}

function menuOf(page: Page): Locator {
  return page.getByRole('group', { name: '이름 메뉴' })
}

function rowOf(page: Page, name: string): Locator {
  return menuOf(page).getByRole('button', { name, exact: true })
}

function keptRowOf(page: Page): Locator {
  return rowOf(page, RESTORE)
}

function noticeOf(page: Page): Locator {
  return canvasOf(page).getByRole('status')
}

function paletteButton(page: Page, name: string): Locator {
  return page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name })
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

async function elapsedSeconds(page: Page): Promise<number> {
  const text = (await page.getByRole('timer', { name: '지난 시간' }).textContent()) ?? ''
  const match = /(\d+):(\d+)/.exec(text)
  if (!match) throw new Error(`지난 시간을 읽지 못했다: ${text}`)
  return Number(match[1]) * 60 + Number(match[2])
}

// 저장소에 쓰인 방금 것의 이름과 요소 수(없으면 null)
async function savedKept(page: Page): Promise<{ name: string; elements: number } | null> {
  return page.evaluate((key) => {
    const text = localStorage.getItem(key)
    if (text === null) return null
    const saved: unknown = JSON.parse(text)
    if (typeof saved !== 'object' || saved === null || !('file' in saved) || typeof saved.file !== 'string') return null
    const file: unknown = JSON.parse(saved.file)
    if (typeof file !== 'object' || file === null || !('name' in file) || !('elements' in file) || !Array.isArray(file.elements)) return null
    return { name: String(file.name), elements: file.elements.length }
  }, KEPT_KEY)
}

async function opened(page: Page): Promise<void> {
  await expect(blockNamed(page, '외부 AI API')).toBeVisible()
}

async function openFromMenu(page: Page, name: string): Promise<void> {
  await nameButtonOf(page).click()
  await rowOf(page, name).click()
}

async function restoreFromMenu(page: Page): Promise<void> {
  await nameButtonOf(page).click()
  await keptRowOf(page).click()
}

// 처음 방문 문서에 컴퓨트 하나를 놓고(고친 것) "API 서버 + DB" 를 연다
async function keepPlaced(page: Page): Promise<void> {
  await page.goto('/')
  await opened(page)
  await paletteButton(page, '컴퓨트').click()
  await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)
  await openFromMenu(page, 'API 서버 + DB')
}

test.describe('SPEC-004 방금 것 남기기와 되살리기', () => {
  test('AC-22·23 고친 문서에서 예시를 열면 알림에 뒷말이 붙고, 메뉴의 방금 것 줄로 놓은 요소까지 되살리며 지난 시간은 0:00·되돌리기는 꺼져 있다', async ({ page }) => {
    await keepPlaced(page)
    await expect(nameButtonOf(page)).toHaveAccessibleName('API 서버 + DB')
    await expect(noticeOf(page)).toHaveText(`API 서버 + DB 열림${KEPT_NOTE}`)
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await nameButtonOf(page).click()
    await expect(keptRowOf(page)).toBeFocused()
    await expect(keptRowOf(page)).toHaveAccessibleDescription(FIRST_NAME)
    await page.keyboard.press('Escape')
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThanOrEqual(2)

    await restoreFromMenu(page)
    await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)
    await expect(blockNamed(page, 'EKS')).toBeVisible()
    expect(await elapsedSeconds(page)).toBeLessThan(2)
    await expect(page.getByRole('button', { name: '되돌리기' })).toBeDisabled()
    await expect(noticeOf(page)).toHaveText(`${FIRST_NAME} 열림`)
    await expect.poll(() => savedKept(page)).toBeNull()
  })

  test('AC-24 손대지 않은 문서에서 다른 것을 열면 방금 것 칸이 바뀌지 않는다', async ({ page }) => {
    await keepPlaced(page)
    await expect.poll(() => savedKept(page)).toEqual({ name: FIRST_NAME, elements: ELEMENT_COUNT + 1 })

    await openFromMenu(page, '캐시를 둔 API')
    await expect(noticeOf(page)).toHaveText('캐시를 둔 API 열림')
    await nameButtonOf(page).click()
    await expect(keptRowOf(page)).toHaveAccessibleDescription(FIRST_NAME)
    expect(await savedKept(page)).toEqual({ name: FIRST_NAME, elements: ELEMENT_COUNT + 1 })
  })

  test('AC-25 방금 것은 새로 고친 뒤에도 메뉴에 있고 되살릴 수 있다', async ({ page }) => {
    await keepPlaced(page)
    await expect.poll(() => savedKept(page)).toEqual({ name: FIRST_NAME, elements: ELEMENT_COUNT + 1 })

    await page.reload()
    await expect(nameButtonOf(page)).toHaveAccessibleName('API 서버 + DB')
    await restoreFromMenu(page)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)
  })

  test('AC-26 되살린 문서를 건드리지 않고 다른 예시를 열어도 방금 것 칸에 다시 들어간다', async ({ page }) => {
    await keepPlaced(page)
    await restoreFromMenu(page)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)

    await openFromMenu(page, '캐시를 둔 API')
    await expect(noticeOf(page)).toHaveText(`캐시를 둔 API 열림${KEPT_NOTE}`)
    await expect.poll(() => savedKept(page)).toEqual({ name: FIRST_NAME, elements: ELEMENT_COUNT + 1 })
    await restoreFromMenu(page)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)
  })

  test('AC-27 고친 문서에서 방금 것을 되살리면 둘이 자리를 바꾼다', async ({ page }) => {
    await keepPlaced(page)
    await paletteButton(page, '캐시').click()
    await expect(blocksOf(page)).toHaveCount(5)

    await restoreFromMenu(page)
    await expect(nameButtonOf(page)).toHaveAccessibleName(FIRST_NAME)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)
    await expect(noticeOf(page)).toHaveText(`${FIRST_NAME} 열림${KEPT_NOTE}`)
    await expect.poll(() => savedKept(page)).toEqual({ name: 'API 서버 + DB', elements: 5 })

    await restoreFromMenu(page)
    await expect(nameButtonOf(page)).toHaveAccessibleName('API 서버 + DB')
    await expect(blocksOf(page)).toHaveCount(5)
  })

  for (const width of [1280, 390]) {
    test(`폭 ${width} 에서 방금 것의 이름이 길면 줄에서 말줄임이 되고 메뉴가 가로로 넓어지지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      await opened(page)
      await nameButtonOf(page).click()
      const field = menuOf(page).getByRole('textbox', { name: '이름' })
      await field.fill(LONG_NAME)
      await field.press('Enter')
      await rowOf(page, '캐시를 둔 API').click() // 이름 칸의 Enter 뒤에도 메뉴는 열려 있다

      await nameButtonOf(page).click()
      await expect(keptRowOf(page)).toHaveAccessibleDescription(LONG_NAME)
      const description = keptRowOf(page).getByText(LONG_NAME)
      const overflow = await description.evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth }))
      expect(overflow.scroll).toBeGreaterThan(overflow.client)
      const row = await boxOf(keptRowOf(page))
      const exampleRow = await boxOf(rowOf(page, 'API 서버 + DB'))
      expect(row.height).toBe(exampleRow.height)
      const menu = await menuOf(page).evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth }))
      expect(menu.scroll).toBe(menu.client)
    })
  }

  test('폭 390(보기만)에서 트래픽을 고친 뒤 다른 것을 열면 방금 것 줄이 보이고 되살린다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(blocksOf(page).first()).toBeVisible()
    const traffic = page.getByRole('textbox', { name: '사용자 초당 요청 수' })
    await traffic.fill('700')
    await traffic.press('Enter')
    await openFromMenu(page, 'API 서버 + DB')
    await expect(noticeOf(page)).toHaveText(`API 서버 + DB 열림${KEPT_NOTE}`)

    await nameButtonOf(page).click()
    await expect(keptRowOf(page)).toBeVisible()
    await keptRowOf(page).click()
    await expect(page.getByRole('slider', { name: '사용자 트래픽' })).toHaveValue('700')
  })
})
