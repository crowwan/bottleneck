import { expect, test, type Page } from '@playwright/test'
import { blockNamed, boxOf, canvasOf, enterButtonOf, insideOf, opened } from './docPage'

// SPEC-021 언어 정하기와 바꾸기: 브라우저의 언어 · 주소의 lang · 새로 고침 · 저장소를 쓸 수 없는 브라우저 · 좁은 화면,
// 도는 중에 바꾸기, 놓기 조각의 높이. 글자는 옮긴 영역(놓기 조각 · 요약 · 블록)에서 본다. 배포 빌드(영어를 열지 않음)는 src/AppLanguage.test.tsx

const toEnglish = (page: Page) => page.getByRole('button', { name: 'Switch to English' })
const toKorean = (page: Page) => page.getByRole('button', { name: '한국어로 바꾸기' })
const html = (page: Page) => page.locator('html')

async function visit(page: Page, path = '/', width = 1280, height = 720): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto(path)
  await opened(page)
}

async function expectEnglish(page: Page): Promise<void> {
  await expect(html(page)).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('group', { name: 'Add elements' }).getByRole('button', { name: 'Load balancer' })).toBeVisible()
}

async function expectKorean(page: Page): Promise<void> {
  await expect(html(page)).toHaveAttribute('lang', 'ko')
  await expect(page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name: '로드 밸런서' })).toBeVisible()
}

const searchOf = (page: Page): string => new URL(page.url()).search

for (const [locale, expectLanguage] of [['ko', expectKorean], ['en-US', expectEnglish], ['ja-JP', expectEnglish]] as const) {
  test.describe(`SPEC-021 브라우저의 언어 ${locale}`, () => {
    test.use({ locale })
    test('AC-1 브라우저의 첫째 언어가 한국어면 한국어로, 그 밖이면 영어로 열린다', async ({ page }) => {
      await visit(page)
      await expectLanguage(page)
      await expect(page).toHaveTitle('bottleneck')
    })
  })
}

test.describe('SPEC-021 언어 정하기와 바꾸기', () => {
  test('AC-2 ?lang 으로 열면 그 언어로 열리고 주소에서 lang 이 지워지며, 새로 고쳐도 그 언어다. 다른 값은 없는 것으로 친다', async ({ page }) => {
    await visit(page, '/?lang=fr')
    await expectKorean(page)
    await visit(page, '/?lang=en')
    await expectEnglish(page)
    expect(searchOf(page)).toBe('')
    await page.reload()
    await expectEnglish(page)
    await visit(page, '/?lang=ko')
    await expectKorean(page)
    expect(searchOf(page)).toBe('')
  })

  test('AC-3 AC-6 단추를 누르면 화면을 다시 열지 않고 바뀌고, 포커스가 남고, 새로 고쳐도 그 언어다', async ({ page }) => {
    await visit(page)
    await page.evaluate(() => document.body.setAttribute('data-same-page', ''))
    await toEnglish(page).focus()
    await page.keyboard.press('Enter')
    await expectEnglish(page)
    await expect(toKorean(page)).toBeFocused()
    await expect(page.locator('body')).toHaveAttribute('data-same-page', '')
    await expect(page.getByRole('region', { name: 'Summary' }).getByRole('status')).toHaveText('All healthy')
    await page.reload()
    await expectEnglish(page)
    await toKorean(page).click()
    await expectKorean(page)
    await page.reload()
    await expectKorean(page)
  })

  test('AC-7 저장소를 쓸 수 없는 브라우저에서도 바뀌고, 주소에 lang 이 적혀 새로 고쳐도 그 언어다', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('막힌 저장소')
        },
      })
    })
    await visit(page)
    await expectKorean(page)
    await toEnglish(page).click()
    await expectEnglish(page)
    expect(searchOf(page)).toBe('?lang=en')
    await page.reload()
    await expectEnglish(page)
    expect(searchOf(page)).toBe('?lang=en')
    await toKorean(page).click()
    expect(searchOf(page)).toBe('?lang=ko')
  })

  test('AC-3 좁은 화면에서는 캔버스 왼쪽 아래의 단추 줄에 있고, 누르는 곳이 44 이상이며 줄이 화면을 넘지 않는다', async ({ page }) => {
    await visit(page, '/', 390, 844)
    const button = canvasOf(page).getByRole('button', { name: 'Switch to English' })
    const [box, fit] = [await boxOf(button), await boxOf(canvasOf(page).getByRole('button', { name: '전체 보기' }))]
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    expect(box.y).toBe(fit.y)
    await button.click()
    await expect(toKorean(page)).toBeFocused()
    await expect(page.getByRole('banner')).toContainText('Response time')
  })

  test('AC-4 도는 중에 바꿔도 지난 시간이 이어지고, 고른 것 · 보는 자리가 그대로다. 블록과 요약이 바뀐다', async ({ page }) => {
    await page.clock.install({ time: '2026-01-01T00:00:00' })
    await visit(page)
    await page.clock.pauseAt('2026-01-01T00:10:00')
    await page.getByRole('button', { name: '처음부터' }).click()
    await page.getByRole('radio', { name: '16배' }).check()
    await blockNamed(page, 'API 서버').click()
    await page.clock.runFor(2000)
    const timer = page.getByRole('timer', { name: /^(지난 시간|Elapsed time)$/ })
    const seconds = async (): Promise<number> => {
      const [minutes, rest] = ((await timer.textContent()) ?? '').split(' ')[0].split(':')
      return Number(minutes) * 60 + parseInt(rest, 10)
    }
    const [before, spot] = [await seconds(), await boxOf(blockNamed(page, 'API 서버'))]
    expect(before).toBeGreaterThan(10)

    await toEnglish(page).click()

    expect(await seconds()).toBe(before)
    await expect(blockNamed(page, 'API server')).toHaveAccessibleName(/^API server, Healthy, Utilization \d+%, selected$/)
    expect(await boxOf(blockNamed(page, 'API server'))).toEqual(spot)
    await expect(page.getByRole('region', { name: 'Selection' })).toBeVisible()
    await page.clock.runFor(1000)
    expect(await seconds()).toBeGreaterThan(before)
    expect(await seconds()).toBeLessThan(before + 30)
  })

  test('AC-4 클러스터의 안쪽 화면에서 바꾸면 안쪽 화면 그대로다', async ({ page }) => {
    await visit(page)
    await enterButtonOf(page).click()
    await expect(insideOf(page)).toBeVisible()
    await toEnglish(page).click()
    await expect(insideOf(page)).toBeVisible()
    await expect(toKorean(page)).toBeFocused()
  })

  test('1280×720 의 한국어 화면에서 놓기 조각의 종류 여덟과 단추 다섯이 스크롤 없이 들고, 누르는 곳이 모두 44 이상이며, 조각의 높이가 앞 버전(622)을 넘지 않는다', async ({ page }) => {
    await visit(page)
    const palette = page.getByRole('region', { name: '놓기' })
    // 조각이 가리는 넓이의 상한 12% 에 여유가 거의 없다(type-count.spec.ts). 1px 만 커져도 넘을 수 있다
    expect((await boxOf(palette)).height).toBeLessThanOrEqual(622)
    const buttons = await palette.getByRole('button').all()
    expect(buttons).toHaveLength(13)
    for (const button of buttons) {
      await expect(button).toBeInViewport({ ratio: 1 })
      const box = await boxOf(button)
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    const kinds = palette.getByRole('group', { name: '요소 놓기' })
    expect(await kinds.evaluate((list) => list.scrollHeight - list.clientHeight)).toBe(0)
  })
})
