import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, opened } from './docPage'

// SPEC-009 빠르게 고치기 — 단축키 목록 창(#188) 가운데 실제 브라우저가 있어야 확인되는 것: 닫는 길과 열기 전 자리로 돌아가는 포커스,
// 떠 있는 동안의 키, 창이 스크롤 없이 드는 것

function dialogOf(page: Page): Locator {
  return page.getByRole('dialog', { name: '단축키' })
}

function helpOf(page: Page): Locator {
  return page.getByRole('button', { name: '단축키', exact: true })
}

async function visit(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
}

// 닫힌 창은 역할로 바로 찾을 수 없게 되지만, 앱은 조금 뒤의 close 이벤트로 안다. 앱이 창을 치울 때까지 기다린다
async function expectClosed(page: Page): Promise<void> {
  await expect(page.locator('dialog')).toHaveCount(0)
}

test.describe('SPEC-009 단축키 목록 창', () => {
  test('AC-28·AC-29 ? 단추나 "?" 키로 열고 × · 바깥 · Esc · "?" 로 닫으면 포커스가 열기 전 자리로 돌아간다', async ({ page }) => {
    await visit(page, 1280, 720)
    const block = blockNamed(page, 'DB')
    const ways: ReadonlyArray<readonly [string, () => Promise<void>]> = [
      ['×', () => dialogOf(page).getByRole('button', { name: '닫기' }).click()],
      ['바깥', () => page.mouse.click(20, 360)],
      ['Esc', () => page.keyboard.press('Escape')],
      ['?', () => page.keyboard.press('Shift+Slash')],
    ]
    for (const [name, close] of ways) {
      await helpOf(page).click()
      await expect(dialogOf(page)).toBeVisible()
      await close()
      await expectClosed(page)
      await expect(helpOf(page), `? 단추 → ${name}`).toBeFocused()

      await block.focus()
      await page.keyboard.press('Shift+Slash')
      await expect(dialogOf(page).getByRole('button', { name: '닫기' })).toBeFocused()
      await close()
      await expectClosed(page)
      await expect(block, `"?" 키 → ${name}`).toBeFocused()
    }
  })

  test('AC-29 누른 단추에 포커스를 주지 않는 브라우저(Safari)에서도 ? 단추로 돌아간다', async ({ page }) => {
    await visit(page, 1280, 720)
    // 누를 때 포커스가 옮겨 가는 브라우저 기본 동작을 막아 흉내 낸다
    await helpOf(page).evaluate((button) => button.addEventListener('mousedown', (event) => event.preventDefault()))
    await helpOf(page).click()
    await expect(dialogOf(page)).toBeVisible()

    await page.keyboard.press('Escape')

    await expectClosed(page)
    await expect(helpOf(page)).toBeFocused()
  })

  test('AC-29 떠 있는 동안 지난 시간이 오르고, 앱 단축키가 고른 것과 아키텍처를 바꾸지 않는다', async ({ page }) => {
    await visit(page, 1280, 720)
    const count = await blocksOf(page).count()
    await blockNamed(page, 'DB').click()
    const selected = canvasOf(page).getByRole('group', { name: /^DB,.*, 고름$/ })
    await expect(selected).toHaveCount(1)
    await page.keyboard.press('Shift+Slash')
    await expect(dialogOf(page)).toBeVisible()

    // 뒤의 것은 접근성 트리에서 빠지므로 숨은 것까지 찾는다
    const elapsed = page.getByRole('timer', { name: '지난 시간', includeHidden: true })
    const start = await elapsed.textContent()
    await expect(elapsed).not.toHaveText(start ?? '')
    for (const key of ['Delete', 'Backspace', '3', 'ControlOrMeta+a', 'ControlOrMeta+d', ']', 'g']) await page.keyboard.press(key)
    await page.keyboard.press('Escape')

    await expectClosed(page)
    await expect(selected).toHaveCount(1)
    await expect(blocksOf(page)).toHaveCount(count)
    await expect(page.getByRole('radio', { name: '1배', exact: true })).toBeChecked()
    await expect(page.getByRole('region', { name: '그래프' }).getByRole('button', { name: '그래프' })).toHaveAttribute('aria-expanded', 'false')
  })

  test('AC-30 좁은 화면에는 ? 단추가 없고, "?" 키로 열면 보기 묶음만 화면 안에 보인다', async ({ page }) => {
    await visit(page, 390, 844)
    await expect(helpOf(page)).toHaveCount(0)

    await page.keyboard.press('Shift+Slash')

    await expect(dialogOf(page).getByRole('region')).toHaveCount(1)
    await expect(dialogOf(page).getByRole('region', { name: '보기' })).toBeInViewport({ ratio: 1 })
    const box = await boxOf(dialogOf(page))
    expect(box.x).toBeGreaterThanOrEqual(15.5)
    expect(box.x + box.width).toBeLessThanOrEqual(374.5)
  })

  test('AC-28 1280×720 에서 두 묶음의 줄이 스크롤 없이 다 보인다', async ({ page }) => {
    await visit(page, 1280, 720)
    await helpOf(page).click()
    const body = dialogOf(page).getByRole('group', { name: '내용' })
    await expect(body.getByRole('region')).toHaveCount(2)
    expect(await body.evaluate((element) => [element.scrollHeight - element.clientHeight, element.scrollWidth - element.clientWidth])).toEqual([0, 0])
  })
})
