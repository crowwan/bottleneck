import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, canvasOf, menuOf, nameButtonOf, opened, paletteButton, versionButtonOf } from './docPage'
import { ringArea } from './focusRing'

// SPEC-007 새로운 기능 보기 가운데 실제 브라우저가 있어야 확인되는 것: 위 줄의 배치(한 줄·폭 390), 누르는 곳과 포커스 링,
// 창의 포커스(열 때 안으로, Tab 가두기, 닫으면 버전 단추로)와 뒤 막기, Esc 가 창만 닫는 것, 창의 크기와 스크롤

const TOUCH_MIN = 44 // --touch-min
const DIALOG_W = 460 // --dialog-w
const EDGE = 16 // --dialog-edge
const LONG_NAME = '아주 긴 이름의 아키텍처 '.repeat(8).trim()

function dialogOf(page: Page): Locator {
  return page.getByRole('dialog', { name: '새로운 기능' })
}

function closeOf(page: Page): Locator {
  return dialogOf(page).getByRole('button', { name: '닫기' })
}

function bodyOf(page: Page): Locator {
  return dialogOf(page).getByRole('group', { name: '새로운 기능' })
}

async function visit(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
}

async function openWhatsNew(page: Page): Promise<void> {
  await versionButtonOf(page).click()
  await expect(dialogOf(page)).toBeVisible()
}

async function rename(page: Page, name: string): Promise<void> {
  await nameButtonOf(page).click()
  await menuOf(page).getByRole('textbox', { name: '이름' }).fill(name)
  await page.keyboard.press('Enter')
  await nameButtonOf(page).click()
  await expect(menuOf(page)).toHaveCount(0)
  await expect(nameButtonOf(page)).toHaveAccessibleName(name)
}

// 그 점의 맨 위 요소가 이 단추(또는 그 안)인가
async function hits(button: Locator, x: number, y: number): Promise<boolean> {
  return button.evaluate((element, point) => element.contains(document.elementFromPoint(point.x, point.y)), { x, y })
}

function middleOf(box: { y: number; height: number }): number {
  return box.y + box.height / 2
}

test.describe('SPEC-007 새로운 기능 보기 — 버전 단추', () => {
  for (const width of [760, 1280]) {
    test(`AC-3 폭 ${width} 에서 위 줄이 한 줄이고, 이름이 길면 이름 단추가 줄어들며 버전 단추와 요약은 그대로다`, async ({ page }) => {
      await visit(page, width, 720)
      const banner = page.getByRole('banner')
      const summary = banner.getByText('응답 시간').locator('xpath=../..')
      const measure = async () => ({ banner: await boxOf(banner), version: await boxOf(versionButtonOf(page)), summary: await boxOf(summary) })
      const before = await measure()

      await rename(page, LONG_NAME)

      const after = await measure()
      expect(after.banner.height).toBe(before.banner.height)
      expect(after.version).toEqual(before.version)
      expect(after.summary.height).toBe(before.summary.height)
      expect(after.summary.x + after.summary.width).toBeLessThanOrEqual(width)
      const name = await boxOf(nameButtonOf(page))
      expect(name.x).toBeGreaterThanOrEqual(after.version.x + after.version.width)
      expect(name.x + name.width).toBeLessThanOrEqual(after.summary.x)
      // 버전 글자와 요약이 잘리지 않고(요약의 폭은 도는 값의 글자에 따라 조금 달라져 견주지 않는다), 이름 단추와 한 줄이다
      for (const part of [versionButtonOf(page), summary]) {
        expect(await part.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      }
      expect(Math.abs(middleOf(name) - middleOf(after.version))).toBeLessThan(2)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })
  }

  test('AC-3 폭 390 에서 긴 이름이어도 앱 이름·버전·이름 단추가 한 줄에 있고 가로로 넘치지 않는다', async ({ page }) => {
    await visit(page, 390, 844)
    await rename(page, LONG_NAME)

    const [title, version, name] = [
      await boxOf(page.getByRole('heading', { level: 1 })),
      await boxOf(versionButtonOf(page)),
      await boxOf(nameButtonOf(page)),
    ]
    expect(version.x).toBeGreaterThanOrEqual(title.x + title.width)
    expect(name.x).toBeGreaterThanOrEqual(version.x + version.width)
    expect(name.x + name.width).toBeLessThanOrEqual(390)
    expect(Math.abs(middleOf(title) - middleOf(version))).toBeLessThan(2)
    expect(Math.abs(middleOf(name) - middleOf(version))).toBeLessThan(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })

  test('AC-4 Tab 으로 닿고 포커스 링이 보이며, 누르는 곳이 위아래로 44px 이상이다', async ({ page }) => {
    await visit(page, 1280, 720)
    await page.keyboard.press('Tab')
    await expect(versionButtonOf(page)).toBeFocused()

    const box = await boxOf(versionButtonOf(page))
    const png = await page.screenshot({ clip: { x: box.x - 8, y: Math.max(0, box.y - 8), width: box.width + 16, height: box.height + 16 } })
    const ring = await ringArea(page, png.toString('base64'))
    expect(ring.width).toBeGreaterThanOrEqual(box.width)
    expect(ring.height).toBeGreaterThanOrEqual(box.height)

    expect(box.width).toBeGreaterThanOrEqual(TOUCH_MIN)
    const x = box.x + box.width / 2
    for (const y of [middleOf(box) - TOUCH_MIN / 2 + 0.5, middleOf(box) + TOUCH_MIN / 2 - 0.5]) {
      expect(await hits(versionButtonOf(page), x, y), `높이 ${y}`).toBe(true)
    }
  })
})

test.describe('SPEC-007 새로운 기능 보기 — 창', () => {
  test('AC-7 × · 창 바깥 · Esc 로 닫히고, 닫으면 포커스가 버전 단추로 돌아간다', async ({ page }) => {
    await visit(page, 1280, 720)
    const ways: Array<() => Promise<void>> = [
      () => closeOf(page).click(),
      () => page.mouse.click(20, 360),
      () => page.keyboard.press('Escape'),
    ]
    for (const close of ways) {
      await openWhatsNew(page)
      await close()
      await expect(dialogOf(page)).toHaveCount(0)
      await expect(versionButtonOf(page)).toBeFocused()
    }
  })

  test('AC-7 창 안에서 글자를 골라 끌다가 바깥에서 떼어도 닫히지 않는다', async ({ page }) => {
    await visit(page, 1280, 720)
    await openWhatsNew(page)
    const lead = await boxOf(bodyOf(page).getByRole('paragraph').first())

    await page.mouse.move(lead.x + 20, middleOf(lead))
    await page.mouse.down()
    await page.mouse.move(100, middleOf(lead), { steps: 5 })
    await page.mouse.up()
    // 이어서 바깥을 누르면 닫힌다(앞의 누르기가 처리된 뒤에도 떠 있었다)
    await expect(dialogOf(page)).toBeVisible()
    await page.mouse.click(20, 360)
    await expect(dialogOf(page)).toHaveCount(0)
  })

  test('AC-8 열면 포커스가 창 안(닫기)에 있고, Tab·Shift+Tab 을 이어 눌러도 뒤의 것으로 나가지 않는다', async ({ page }) => {
    await visit(page, 1280, 720)
    await versionButtonOf(page).focus()
    await page.keyboard.press('Enter')
    await expect(closeOf(page)).toBeFocused()

    // 창의 끝을 지나면 브라우저의 것(주소 줄)으로 갔다가 창으로 돌아온다. 그동안 문서의 포커스는 body 다
    const stops = new Set<string>()
    for (const key of [...Array<string>(6).fill('Tab'), ...Array<string>(6).fill('Shift+Tab')]) {
      await page.keyboard.press(key)
      stops.add(
        await dialogOf(page).evaluate((dialog) => {
          const active = document.activeElement
          if (active === null || active === document.body) return '브라우저'
          return dialog.contains(active) ? '창' : `뒤의 것: ${active.outerHTML.slice(0, 80)}`
        }),
      )
    }
    expect([...stops].filter((stop) => stop.startsWith('뒤의 것'))).toEqual([])
    expect(stops).toContain('창')
  })

  test('AC-8 창이 떠 있는 동안 뒤의 것을 누를 수 없다(누른 것은 창만 닫는다)', async ({ page }) => {
    await visit(page, 1280, 720)
    const queue = paletteButton(page, '큐')
    const box = await boxOf(queue)
    const blocks = await canvasOf(page).getByRole('group').count()
    await openWhatsNew(page)

    expect(await hits(queue, box.x + box.width / 2, middleOf(box))).toBe(false)
    await page.mouse.click(box.x + box.width / 2, middleOf(box))

    await expect(dialogOf(page)).toHaveCount(0)
    await expect(canvasOf(page).getByRole('group')).toHaveCount(blocks)
  })

  test('AC-9·AC-10 창이 떠 있는 동안 지난 시간이 오르고, Esc 는 창만 닫아 고른 것이 그대로다. 한 번 더 누르면 풀린다', async ({ page }) => {
    await visit(page, 1280, 720)
    await blockNamed(page, 'DB').click()
    const selected = canvasOf(page).getByRole('group', { name: /^DB,.*, 고름$/ })
    await expect(selected).toHaveCount(1)
    await openWhatsNew(page)

    // 뒤의 것은 접근성 트리에서 빠지므로 숨은 것까지 찾는다
    const elapsed = page.getByRole('timer', { name: '지난 시간', includeHidden: true })
    const start = await elapsed.textContent()
    await expect(elapsed).not.toHaveText(start ?? '')

    await page.keyboard.press('Delete')
    await page.keyboard.press('Escape')
    await expect(dialogOf(page)).toHaveCount(0)
    await expect(selected).toHaveCount(1)
    // 브라우저가 창을 닫은 뒤 앱이 그것을 알 때까지 잠깐 있어, 풀릴 때까지 다시 누른다
    await expect(async () => {
      await page.keyboard.press('Escape')
      await expect(selected).toHaveCount(0, { timeout: 500 })
    }).toPass()
  })

  for (const [width, height] of [
    [1280, 720],
    [390, 720],
    [390, 844],
    [390, 400],
  ]) {
    test(`AC-12 ${width}×${height} 에서 창이 화면 가운데에 있고 네 쪽에 16px 이상 남는다`, async ({ page }) => {
      await visit(page, width, height)
      await openWhatsNew(page)

      const box = await boxOf(dialogOf(page))
      expect(box.width).toBeCloseTo(Math.min(DIALOG_W, width - EDGE * 2), 0)
      expect(box.x).toBeCloseTo((width - box.width) / 2, 0)
      expect(middleOf(box)).toBeCloseTo(height / 2, 0)
      expect(box.y).toBeGreaterThanOrEqual(EDGE - 0.5)
      expect(box.y + box.height).toBeLessThanOrEqual(height - EDGE + 0.5)
      // 몸이 가로로 넘치지 않는다
      expect(await bodyOf(page).evaluate((body) => body.scrollWidth - body.clientWidth)).toBe(0)
    })
  }

  test('AC-12 글이 창보다 길면 키보드로 몸만 스크롤되고 머리와 뒤의 화면은 그대로다', async ({ page }) => {
    await visit(page, 390, 400)
    await openWhatsNew(page)
    const last = bodyOf(page).getByRole('listitem').last()
    const head = await boxOf(closeOf(page))
    await expect(last).not.toBeInViewport()

    await bodyOf(page).focus()
    await page.keyboard.press('End')

    await expect(last).toBeInViewport({ ratio: 1 })
    expect(await boxOf(closeOf(page))).toEqual(head)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
})
