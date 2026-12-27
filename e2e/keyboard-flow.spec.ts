import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, canvasOf, cardOf, clusterHeadOf, graphButtonOf, nameButtonOf, opened, overviewOf, rowOf, trafficSheetOf } from './docPage'
import { ringArea } from './focusRing'

// SPEC-014 "키보드와 화면 읽기 프로그램": 뜬 화면 틀의 Tab 의 차례와, 마우스 없이 고르고 고치고 여닫는 흐름.
// 놓고 잇기의 키보드는 keyboard.spec.ts

const AUTOSCALE = '자동 확장하는 API'
const MAX_TABS = 80

const pieceOf = (page: Page, name: string): Locator => page.getByRole('region', { name, exact: true })

async function tabTo(page: Page, target: Locator, key: 'Tab' | 'Shift+Tab' = 'Tab'): Promise<void> {
  for (let count = 0; count < MAX_TABS; count += 1) {
    await page.keyboard.press(key)
    if (await target.evaluate((element) => element === document.activeElement)) return
  }
  throw new Error(`${key} ${MAX_TABS} 번 안에 닿지 않았다`)
}

// 포커스가 있는 것과 그 둘레에 파란 링이 보인다
async function expectRing(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeFocused()
  const box = await target.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  const png = await page.screenshot({ clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 } })
  expect((await ringArea(page, png.toString('base64'))).pixels).toBeGreaterThan(20)
}

async function openAutoscale(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await tabTo(page, nameButtonOf(page))
  await page.keyboard.press('Enter')
  await tabTo(page, rowOf(page, AUTOSCALE))
  await page.keyboard.press('Enter')
  await expect(nameButtonOf(page)).toHaveAccessibleName(AUTOSCALE)
  await expect(blockNamed(page, 'API 서버')).toBeVisible()
}

async function pickApi(page: Page): Promise<void> {
  await tabTo(page, blockNamed(page, 'API 서버'))
  await page.keyboard.press('Enter')
  await expect(cardOf(page)).toBeVisible()
  await expect(blockNamed(page, 'API 서버')).toBeFocused()
}

test.describe('SPEC-014 키보드', () => {
  test('AC-35 Tab 의 차례가 문서 → 요약 → 놓기 → 캔버스 → 카드 → 조작이고, 그래프 판은 조작 조각 뒤에 있다', async ({ page }) => {
    await openAutoscale(page)
    await pickApi(page)
    await page.keyboard.press('g')
    await expect(overviewOf(page)).toBeVisible()

    // 처음으로 돌아가 끝까지 지나가며, 포커스가 있는 영역이 바뀔 때마다 적는다
    await pieceOf(page, '문서').getByRole('button').first().focus()
    const visited: string[] = []
    for (let count = 0; count < MAX_TABS; count += 1) {
      const place = await page.evaluate(() => {
        const active = document.activeElement
        if (active === null || active === document.body) return null
        return active.closest('section')?.getAttribute('aria-label') ?? active.textContent
      })
      if (place === null || (count > 0 && place === '문서' && visited.length > 1)) break
      if (visited.at(-1) !== place) visited.push(place)
      await page.keyboard.press('Tab')
    }
    expect(visited).toEqual(['문서', '요약', '놓기', '캔버스', '전체 보기', '정리', '고른 것', '조작'])

    // 그래프 판에는 포커스를 받을 것이 없어 문서의 차례로 본다(읽는 차례)
    const follows = await pieceOf(page, '조작').evaluate((controls) => {
      const sheet = controls.parentElement?.querySelector('[data-place="graph"]')
      return sheet ? Boolean(controls.compareDocumentPosition(sheet) & Node.DOCUMENT_POSITION_FOLLOWING) : false
    })
    expect(follows).toBe(true)
    expect(await page.locator('[tabindex]').evaluateAll((all) => all.filter((element) => element instanceof HTMLElement && element.tabIndex > 0).length)).toBe(0)
  })

  test('AC-36 마우스 없이 요소를 고르고, 카드의 칸을 고치고, 트래픽 판을 열어 모양을 바꾸고, 그래프 판을 펼친다. 닫으면 포커스가 연 곳에 있다', async ({ page }) => {
    await openAutoscale(page)
    await pickApi(page)

    const replicas = cardOf(page).getByRole('textbox', { name: 'replicas' })
    await tabTo(page, replicas)
    await expectRing(page, replicas)
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('5')
    await page.keyboard.press('Enter')
    await expect(replicas).toHaveValue('5')
    await expect(replicas).toBeFocused()

    const traffic = page.getByRole('button', { name: '모양 · 길이' })
    await tabTo(page, traffic)
    await expectRing(page, traffic)
    await page.keyboard.press('Enter')
    await expect(trafficSheetOf(page)).toBeFocused()
    const shape = trafficSheetOf(page).getByRole('combobox', { name: '사용자 모양' })
    await expect(shape).toHaveValue('spike')
    await tabTo(page, shape)
    await expectRing(page, shape)
    // 고르는 칸에서 첫 글자를 친다(화살표는 운영체제마다 목록을 펼치기도 한다). keyboard.press 는 한글 글쇠를 몰라 브라우저에 바로 보낸다
    const keys = await page.context().newCDPSession(page)
    await keys.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '서', text: '서' })
    await keys.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '서' })
    await expect(shape.locator('option:checked')).toHaveText('서서히')
    await expect(shape).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(trafficSheetOf(page)).toHaveCount(0)
    await expect(traffic).toBeFocused()
    await expect(cardOf(page)).toBeVisible()

    await tabTo(page, graphButtonOf(page), 'Shift+Tab')
    await expectRing(page, graphButtonOf(page))
    await page.keyboard.press('Enter')
    await expect(overviewOf(page)).toBeVisible()
    await expect(graphButtonOf(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(overviewOf(page)).toHaveCount(0)
    await expect(graphButtonOf(page)).toBeFocused()
  })

  test('AC-36 카드나 ＋ 에 포커스가 있을 때 Esc 로 풀면 포커스가 사라지지 않고 골랐던 블록으로 돌아간다. 클러스터는 틀의 머리로 돌아간다', async ({ page }) => {
    await openAutoscale(page)
    const api = blockNamed(page, 'API 서버')
    for (const inside of [cardOf(page).getByRole('combobox', { name: '제품' }), canvasOf(page).getByRole('button', { name: '이어 놓기' })]) {
      await tabTo(page, api, 'Shift+Tab')
      await page.keyboard.press('Enter')
      await expect(cardOf(page)).toBeVisible()
      await tabTo(page, inside)
      await page.keyboard.press('Escape')
      await expect(cardOf(page)).toHaveCount(0)
      await expect(api).toBeFocused()
    }

    await tabTo(page, clusterHeadOf(page), 'Shift+Tab')
    await page.keyboard.press('Enter')
    await tabTo(page, cardOf(page).getByRole('combobox', { name: '인스턴스 종류' }))
    await page.keyboard.press('Escape')
    await expect(cardOf(page)).toHaveCount(0)
    await expect(clusterHeadOf(page)).toBeFocused()
  })
  test('카드나 고른 블록에 포커스가 있을 때 되돌리기로 그 요소가 사라지면 포커스가 캔버스로 간다', async ({ page }) => {
    await openAutoscale(page)
    const placed = blockNamed(page, 'ElastiCache')
    const insides = [cardOf(page).getByRole('combobox', { name: '제품' }), placed]
    for (const inside of insides) {
      await canvasOf(page).focus()
      await page.keyboard.press('5')
      await expect(placed).toBeFocused()
      if (inside !== placed) await tabTo(page, inside)
      await page.keyboard.press('ControlOrMeta+z')
      await expect(placed).toHaveCount(0)
      await expect(cardOf(page)).toHaveCount(0)
      await expect(canvasOf(page)).toBeFocused()
    }
  })
})
