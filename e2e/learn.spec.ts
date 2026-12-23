import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, canvasOf, elapsedSeconds, nameButtonOf, opened, rowOf, versionButtonOf } from './docPage'

// SPEC-011 알아보기 창(#252)과 여닫는 길(#253) 가운데 실제 브라우저가 있어야 확인되는 것: 닫힌 뒤의 포커스, 글 칸의 스크롤, 창의 크기

function dialogOf(page: Page): Locator {
  return page.getByRole('dialog', { name: '알아보기' })
}

// 넓은 화면은 놓기 줄에, 좁은 화면은 캔버스의 "전체 보기" 옆에 있다. 고른 것이 없는 동안은 하나다(고르면 패널의 묶음 머리도 같은 이름이다)
function learnButton(page: Page): Locator {
  return page.getByRole('button', { name: '알아보기', exact: true })
}

function listOf(page: Page): Locator {
  return dialogOf(page).getByRole('navigation', { name: '항목' })
}

function selectOf(page: Page): Locator {
  return dialogOf(page).getByRole('combobox', { name: '항목' })
}

function textOf(page: Page): Locator {
  return dialogOf(page).getByRole('group', { name: '내용' })
}

function titleOf(page: Page, name: string): Locator {
  return textOf(page).getByRole('heading', { level: 3, name, exact: true })
}

async function visit(page: Page, width = 1280, height = 720): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/')
  await opened(page)
}

// 닫힌 창은 역할로 바로 찾을 수 없게 되지만, 앱은 조금 뒤의 close 이벤트로 안다. 앱이 창을 치울 때까지 기다린다
async function expectClosed(page: Page): Promise<void> {
  await expect(page.locator('dialog')).toHaveCount(0)
}

async function openLearn(page: Page, width = 1280, height = 720): Promise<void> {
  await visit(page, width, height)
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
      test(`${width < 760 ? 'AC-23' : 'AC-24'} 폭 ${width} 에서 창이 화면을 넘지 않고 긴 글은 글 칸 안에서 스크롤된다 (글자 사이 ${spacing})`, async ({ page }) => {
        const narrow = width < 760
        await openLearn(page, width, height)
        await page.addStyleTag({ content: `* { letter-spacing: ${spacing} !important }` })
        await expect(listOf(page)).toHaveCount(narrow ? 0 : 1)
        await expect(selectOf(page)).toHaveCount(narrow ? 1 : 0)
        if (narrow) await selectOf(page).selectOption('Karpenter')
        else await listOf(page).getByRole('button', { name: 'Karpenter', exact: true }).click()
        await expect(titleOf(page, 'Karpenter')).toBeVisible()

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

  test('AC-16 단추나 키 I 로 열고 × · 바깥 · Esc · I 로 닫으면 포커스가 연 곳으로 돌아간다', async ({ page }) => {
    await visit(page)
    const block = blockNamed(page, 'DB')
    const ways: ReadonlyArray<readonly [string, () => Promise<void>]> = [
      ['×', () => dialogOf(page).getByRole('button', { name: '닫기' }).click()],
      ['바깥', () => page.mouse.click(20, 360)],
      ['Esc', () => page.keyboard.press('Escape')],
      ['I', () => page.keyboard.press('i')],
    ]
    for (const [name, close] of ways) {
      await learnButton(page).click()
      await expect(dialogOf(page)).toBeVisible()
      await close()
      await expectClosed(page)
      await expect(learnButton(page), `단추 → ${name}`).toBeFocused()

      await block.focus()
      await page.keyboard.press('i')
      await expect(dialogOf(page).getByRole('button', { name: '닫기' })).toBeFocused()
      await close()
      await expectClosed(page)
      await expect(block, `I → ${name}`).toBeFocused()
    }
  })

  for (const [where, width, height] of [['놓기 줄', 1280, 720], ['캔버스', 390, 844]] as const) {
    test(`AC-16 누른 단추에 포커스를 주지 않는 브라우저(Safari)에서도 ${where}의 단추로 돌아간다`, async ({ page }) => {
      await visit(page, width, height)
      // 누를 때 포커스가 옮겨 가는 브라우저 기본 동작을 막아 흉내 낸다
      await learnButton(page).evaluate((button) => button.addEventListener('mousedown', (event) => event.preventDefault()))
      await learnButton(page).click()
      await expect(dialogOf(page)).toBeVisible()

      await page.keyboard.press('Escape')

      await expectClosed(page)
      await expect(learnButton(page)).toBeFocused()
    })
  }

  test('AC-22 이름을 고치는 칸에서 친 i 는 글자이고, 이름 메뉴나 다른 창이 떠 있으면 I 로 열리지 않는다', async ({ page }) => {
    await visit(page)
    await blockNamed(page, 'DB').click()
    const name = page.getByRole('complementary', { name: '설정' }).getByRole('textbox', { name: '이름' })
    await name.fill('')
    await name.press('i')
    await expect(name).toHaveValue('i')
    await expect(page.locator('dialog')).toHaveCount(0)
    await name.press('Escape')

    await nameButtonOf(page).click()
    await expect(rowOf(page, '빈 캔버스')).toBeVisible()
    await page.keyboard.press('i')
    await expect(page.locator('dialog')).toHaveCount(0)
    await nameButtonOf(page).click()

    for (const open of [() => versionButtonOf(page).click(), () => page.getByRole('button', { name: '단축키', exact: true }).click()]) {
      await open()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('i')
      await expect(page.locator('dialog')).toHaveCount(1)
      await expect(dialogOf(page)).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expectClosed(page)
    }
  })

  // 글꼴이 넓은 기기를 흉내 내 글자 사이를 벌려도 같다
  for (const spacing of ['normal', '0.08em']) {
    test(`AC-23 폭 390 에서 캔버스의 단추로 열고 닫으면 포커스가 그 단추로 돌아간다. 항목을 고르는 칸에서는 I 로 닫히지 않는다 (글자 사이 ${spacing})`, async ({ page }) => {
      await visit(page, 390, 844)
      await page.addStyleTag({ content: `* { letter-spacing: ${spacing} !important }` })
      const button = canvasOf(page).getByRole('button', { name: '알아보기', exact: true })
      const box = await boxOf(button)
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
      const fit = await boxOf(canvasOf(page).getByRole('button', { name: '전체 보기' }))
      expect(box.y).toBe(fit.y)
      expect(box.x).toBeGreaterThanOrEqual(fit.x + fit.width)
      await expectInside(button, await boxOf(canvasOf(page)))

      await button.click()
      await selectOf(page).focus()
      await page.keyboard.press('i')
      await expect(dialogOf(page)).toBeVisible()
      await dialogOf(page).getByRole('button', { name: '닫기' }).focus()
      await page.keyboard.press('i')

      await expectClosed(page)
      await expect(button).toBeFocused()
    })
  }

  test('AC-23 넓은 화면의 캔버스에는 알아보기 단추가 없다(놓기 줄에 있다)', async ({ page }) => {
    await visit(page, 760, 720)
    await expect(learnButton(page)).toHaveCount(1)
    await expect(canvasOf(page).getByRole('button', { name: '전체 보기' })).toBeVisible()
    await expect(canvasOf(page).getByRole('button', { name: '알아보기' })).toHaveCount(0)
  })

  test('AC-28 창이 떠 있는 동안 지난 시간이 오르고, 닫은 뒤 이어져 있다', async ({ page }) => {
    await visit(page)
    await page.keyboard.press('i')
    await expect(dialogOf(page)).toBeVisible()
    const start = await elapsedSeconds(page)
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThan(start)
    const seen = await elapsedSeconds(page)

    await page.keyboard.press('i')

    await expectClosed(page)
    expect(await elapsedSeconds(page)).toBeGreaterThanOrEqual(seen)
  })
})
