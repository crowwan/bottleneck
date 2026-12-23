import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, elapsedSeconds, menuOf, nameButtonOf, opened, shownBlocksOf, versionButtonOf } from './docPage'

// SPEC-009 빠르게 고치기 — 보는 키(#184) 가운데 실제 브라우저가 있어야 확인되는 것: 전체 보기의 배치,
// 포커스를 받은 단추의 Space(keydown 뒤의 click 까지), 칸에 들어가는 글자, 창이 떠 있는 동안

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name, exact: true })
}

function graphButton(page: Page): Locator {
  return page.getByRole('region', { name: '그래프' }).getByRole('button', { name: '그래프' })
}

async function allInside(page: Page): Promise<boolean> {
  const canvas = await boxOf(canvasOf(page))
  for (const block of await (await shownBlocksOf(page)).all()) {
    const box = await boxOf(block)
    if (box.x < canvas.x || box.y < canvas.y || box.x + box.width > canvas.x + canvas.width || box.y + box.height > canvas.y + canvas.height) return false
  }
  return true
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-009 빠르게 고치기 — 보는 키', () => {
  test('AC-23·AC-24 Space · R · ] [ · G 가 단추와 같은 일을 하고 단추의 상태가 같이 바뀐다', async ({ page }) => {
    await page.keyboard.press('Space')
    await expect(button(page, '이어 가기')).toBeVisible()
    await page.keyboard.press('Space')
    await expect(button(page, '멈춤')).toBeVisible()

    await page.keyboard.press(']')
    await page.keyboard.press(']')
    await expect(page.getByRole('radio', { name: '16배' })).toBeChecked()
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThan(5)
    // 멈춘 채 처음부터면 0:00 에 서 있어 시간에 기대지 않고 볼 수 있다
    await page.keyboard.press('Space')
    await page.keyboard.press('r')
    await expect.poll(() => elapsedSeconds(page)).toBe(0)
    await page.keyboard.press('[')
    await expect(page.getByRole('radio', { name: '4배' })).toBeChecked()

    await page.keyboard.press('g')
    await expect(graphButton(page)).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('g')
    await expect(graphButton(page)).toHaveAttribute('aria-expanded', 'true')
  })

  test('AC-24 요소가 화면 밖으로 나가도 F 를 누르면 모든 요소가 캔버스 안에 들어온다', async ({ page }) => {
    const canvas = await boxOf(canvasOf(page))
    await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + 20)
    for (let i = 0; i < 10; i += 1) await page.mouse.wheel(0, -400)
    await expect.poll(() => allInside(page)).toBe(false)

    await page.keyboard.press('f')

    await expect.poll(() => allInside(page)).toBe(true)
  })

  test('AC-26 멈춤 단추에 포커스가 있을 때 Space 를 한 번 누르면 한 번만 바뀐다. 다른 키는 앱이 받고 포커스는 그대로다', async ({ page }) => {
    await button(page, '멈춤').focus()
    await page.keyboard.press('Space')
    await expect(button(page, '이어 가기')).toBeFocused()
    await page.keyboard.press('g')
    await expect(graphButton(page)).toHaveAttribute('aria-expanded', 'false')
    // 두 번 바뀌었다면 여기서 "멈춤"이다
    await expect(button(page, '이어 가기')).toBeFocused()

    // 빠르기 칸(라디오)에 포커스가 있어도 ] 는 앱이 받는다
    await page.getByRole('radio', { name: '1배', exact: true }).focus()
    await page.keyboard.press(']')
    await expect(page.getByRole('radio', { name: '4배' })).toBeChecked()
    await expect(page.getByRole('radio', { name: '1배', exact: true })).toBeFocused()
  })

  test('AC-26 이름 칸에 포커스가 있으면 보는 키가 글자로 들어간다', async ({ page }) => {
    await blockNamed(page, '외부 AI API').click()
    const name = page.getByRole('complementary', { name: '설정' }).getByRole('textbox', { name: '이름' })
    await name.fill('')
    await name.pressSequentially('r g]f')

    await expect(name).toHaveValue('r g]f')
    await expect(button(page, '멈춤')).toBeVisible()
    await expect(page.getByRole('radio', { name: '1배', exact: true })).toBeChecked()
    await expect(graphButton(page)).toHaveAttribute('aria-expanded', 'true')
  })

  test('AC-32 이름 메뉴 · "새로운 기능" 창이 열려 있는 동안 보는 키가 아무 일도 하지 않는다', async ({ page }) => {
    const graph = page.getByRole('region', { name: '그래프', includeHidden: true }).getByRole('button', { name: '그래프', includeHidden: true })
    await nameButtonOf(page).click()
    await expect(menuOf(page)).toBeVisible()
    for (const key of ['g', ']']) await page.keyboard.press(key)
    await expect(graph).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')

    await versionButtonOf(page).click()
    await expect(page.getByRole('dialog', { name: '새로운 기능' })).toBeVisible()
    for (const key of ['g', ']']) await page.keyboard.press(key)
    await expect(graph).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('radio', { name: '1배', exact: true, includeHidden: true })).toBeChecked()
  })
})

test.describe('SPEC-009 빠르게 고치기 — 좁은 화면의 보는 키', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('AC-27 보는 키는 되고 고치는 키는 아무 일도 하지 않는다', async ({ page }) => {
    const count = await blocksOf(page).count()
    for (const key of ['3', 'ControlOrMeta+a', 'Delete']) await page.keyboard.press(key)
    await page.keyboard.press('Space')
    await expect(button(page, '이어 가기')).toBeVisible()
    await page.keyboard.press('g')
    await expect(graphButton(page)).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('f')
    await expect.poll(() => allInside(page)).toBe(true)
    await expect(blocksOf(page)).toHaveCount(count)
  })

  // 캔버스의 높이는 띠를 펼친 그 순간에 바뀌지만 React Flow 는 다음 프레임에야 잰다. 그 사이에 맞춰도 지금 높이여야 한다(SPEC-010 #231).
  // 키 입력과 프레임의 앞뒤에 기대지 않게 페이지 안에서 이어서 누른다: 펼친 것이 그려진 뒤(마이크로태스크), 다음 프레임 전이다
  for (const how of ['F 키', '전체 보기 단추'] as const) {
    test(`AC-24 그래프를 펼친 바로 그 프레임에 ${how}를 눌러도 모든 요소가 낮아진 캔버스 안에 들어온다`, async ({ page }) => {
      const canvas = await boxOf(canvasOf(page))
      const fit = await button(page, '전체 보기').elementHandle()
      const toggle = await graphButton(page).elementHandle()
      const framesBetween = await page.evaluate(
        async ({ byKey, fit, toggle }) => {
          const press = (key: string, code: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }))
          let frames = 0
          requestAnimationFrame(() => (frames += 1))
          press('g', 'KeyG')
          for (let turn = 0; turn < 20 && toggle?.getAttribute('aria-expanded') !== 'true'; turn += 1) await Promise.resolve()
          if (toggle?.getAttribute('aria-expanded') !== 'true') throw new Error('프레임 전에 펼쳐지지 않았다')
          if (byKey) press('f', 'KeyF')
          else if (fit instanceof HTMLElement) fit.click()
          return frames
        },
        { byKey: how === 'F 키', fit, toggle },
      )
      expect(framesBetween).toBe(0)
      expect((await boxOf(canvasOf(page))).height).toBeLessThan(canvas.height - 200)
      await expect.poll(() => allInside(page)).toBe(true)
    })
  }
})
