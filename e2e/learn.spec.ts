import { expect, test, type Locator, type Page } from '@playwright/test'
import { boxOf, opened } from './docPage'

// SPEC-011 알아보기 창(#252) 가운데 실제 브라우저가 있어야 확인되는 것: 닫힌 뒤의 포커스, 글 칸의 스크롤, 창의 크기

function dialogOf(page: Page): Locator {
  return page.getByRole('dialog', { name: '알아보기' })
}

function learnButton(page: Page): Locator {
  return page.getByRole('button', { name: '알아보기', exact: true })
}

function listOf(page: Page): Locator {
  return dialogOf(page).getByRole('navigation', { name: '항목' })
}

function textOf(page: Page): Locator {
  return dialogOf(page).getByRole('group', { name: '내용' })
}

function titleOf(page: Page, name: string): Locator {
  return textOf(page).getByRole('heading', { level: 3, name, exact: true })
}

async function openLearn(page: Page, width = 1280, height = 720): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
  await learnButton(page).click()
  await expect(dialogOf(page)).toBeVisible()
}

function overflow(locator: Locator): Promise<{ x: number; y: number }> {
  return locator.evaluate((element) => ({ x: element.scrollWidth - element.clientWidth, y: element.scrollHeight - element.clientHeight }))
}

async function expectInside(inner: Locator, outer: { x: number; y: number; width: number; height: number }): Promise<void> {
  const box = await boxOf(inner)
  // 소수점 반올림만큼은 봐준다
  expect(box.x).toBeGreaterThanOrEqual(outer.x - 0.5)
  expect(box.y).toBeGreaterThanOrEqual(outer.y - 0.5)
  expect(box.x + box.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5)
  expect(box.y + box.height).toBeLessThanOrEqual(outer.y + outer.height + 0.5)
}

test.describe('SPEC-011 알아보기 창', () => {
  test('AC-17·AC-21 단추로 열어 항목을 바꾸고 닫으면 포커스가 단추로 돌아가고, 다시 열면 마지막에 본 항목이다. 새로 고치면 처음으로', async ({ page }) => {
    await openLearn(page)
    await expect(titleOf(page, '사용자')).toBeVisible()
    const pending = listOf(page).getByRole('button', { name: 'Pending', exact: true })
    await pending.click()
    await expect(titleOf(page, 'Pending')).toBeVisible()
    await expect(pending).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(learnButton(page)).toBeFocused()

    await learnButton(page).click()
    await expect(titleOf(page, 'Pending')).toBeVisible()
    // 목록의 맨 끝 항목이지만 스크롤되어 보인다
    await expect(pending).toBeInViewport({ ratio: 1 })

    await page.reload()
    await opened(page)
    await learnButton(page).click()
    await expect(titleOf(page, '사용자')).toBeVisible()
  })

  test('AC-19 글을 끝까지 내려 이어진 항목을 누르면 글이 맨 위부터 보이고 포커스가 글의 이름에 있다', async ({ page }) => {
    await openLearn(page)
    await listOf(page).getByRole('button', { name: 'Karpenter', exact: true }).click()
    await textOf(page).evaluate((element) => element.scrollTo(0, element.scrollHeight))
    expect(await textOf(page).evaluate((element) => element.scrollTop)).toBeGreaterThan(0)

    await textOf(page).getByRole('button', { name: 'Node', exact: true }).click()

    await expect(titleOf(page, 'Node')).toBeFocused()
    expect(await textOf(page).evaluate((element) => element.scrollTop)).toBe(0)
    await expect(listOf(page).getByRole('button', { name: 'Node', exact: true })).toHaveAttribute('aria-current', 'true')
  })

  // 글꼴이 넓은 기기를 흉내 내 글자 사이를 벌려도 같다
  for (const spacing of ['normal', '0.08em']) {
    for (const [width, height] of [[1280, 720], [760, 720], [390, 844]] as const) {
      test(`AC-24 폭 ${width} 에서 창이 화면을 넘지 않고 긴 글은 글 칸 안에서 스크롤된다 (글자 사이 ${spacing})`, async ({ page }) => {
        // 좁은 화면에는 아직 여는 단추가 없어(#253) 넓은 화면에서 열고 좁힌다
        await openLearn(page)
        await page.addStyleTag({ content: `* { letter-spacing: ${spacing} !important }` })
        await listOf(page).getByRole('button', { name: 'Karpenter', exact: true }).click()
        await page.setViewportSize({ width, height })
        await expect(listOf(page)).toHaveCount(width < 760 ? 0 : 1)
        await expect(dialogOf(page).getByRole('combobox', { name: '항목' })).toHaveCount(width < 760 ? 1 : 0)

        // 화면 끝에서 16 을 남긴다
        await expectInside(dialogOf(page), { x: 16, y: 16, width: width - 32, height: height - 32 })
        await expectInside(textOf(page), await boxOf(dialogOf(page)))
        expect(await overflow(dialogOf(page))).toEqual({ x: 0, y: 0 })
        const text = await overflow(textOf(page))
        expect(text.x).toBe(0)
        expect(text.y).toBeGreaterThan(0)

        const link = textOf(page).getByRole('link')
        await expect(link).not.toBeInViewport()
        await textOf(page).hover()
        await page.mouse.wheel(0, 5000)
        await expect(link).toBeInViewport({ ratio: 1 })
        await expectInside(link, await boxOf(textOf(page)))
      })
    }
  }
})
