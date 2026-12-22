import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, canvasOf, opened, openFromMenu } from './docPage'

// 앞 시험과 견주어 보기(SPEC-008 #178)의 실제 배치: 겹친 선, 띠 머리의 글자와 그래프의 면의 길이, 새로 고침.
// 5분 시험을 16배로 돌린다(한 번에 19초 남짓). 선에는 역할이 없어 data 속성으로 찾는다("요소 찾기"의 예외)

const DURATION = 300 // 초

function stripOf(page: Page): Locator {
  return page.getByRole('region', { name: '그래프' })
}

function lineOf(page: Page, line: string): Locator {
  return stripOf(page).getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' }).locator(`path[data-line="${line}"]`)
}

function behindTimeOf(page: Page): Locator {
  return stripOf(page).getByText(/^못 따라간 동안 (없음|\d)/)
}

function legendItem(page: Page, name: string): Locator {
  return stripOf(page).getByRole('list', { name: '범례' }).getByText(name, { exact: true })
}

// "자동 확장하는 API"를 16배로 끝까지 돌리고 API 서버를 고른다
async function runToEnd(page: Page): Promise<void> {
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, '자동 확장하는 API')
  await page.getByRole('radio', { name: '16배' }).check()
  await finished(page)
  await blockNamed(page, 'API 서버').click()
}

async function finished(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: '끝 값으로 이어 가기' })).toBeVisible({ timeout: 90_000 })
}

// 그래프에 그려진 빨간 면들의 가로 길이의 합을 시각(초)으로
async function drawnBehind(page: Page): Promise<number> {
  const ratios = await lineOf(page, 'behind').evaluateAll((paths) =>
    paths.map((path) => (path instanceof SVGPathElement && path.ownerSVGElement ? path.getBBox().width / path.ownerSVGElement.viewBox.baseVal.width : 0)),
  )
  return ratios.reduce((sum, ratio) => sum + ratio, 0) * DURATION
}

function secondsOf(text: string | undefined): number {
  const [minutes, seconds] = (text ?? '').split(':').map(Number)
  return minutes * 60 + seconds
}

test.describe('SPEC-008 확장 방식 설정 — 앞 시험과 견주어 보기', () => {
  test('AC-23 AC-24 AC-26 끝까지 돌린 뒤 처음부터 다시 돌리면 앞 시험의 점선이 겹치고 길이 둘이 그래프의 면과 같으며, 새로 고치면 없다', async ({ page }) => {
    test.setTimeout(240_000)
    await runToEnd(page)
    await expect(legendItem(page, '앞 시험')).toHaveCount(0)
    const first = await drawnBehind(page)
    expect(first).toBeGreaterThan(10)
    const limit = await lineOf(page, 'limit').getAttribute('d')

    // 확인 주기를 줄여 두 시험의 길이가 다르게 한다
    const panel = page.getByRole('complementary', { name: '설정' })
    await panel.getByRole('button', { name: '파드 확장' }).click()
    const interval = panel.getByRole('textbox', { name: '확인 주기' })
    await interval.fill('5')
    await interval.press('Enter')
    await page.getByRole('button', { name: '처음부터' }).click()
    await expect(legendItem(page, '앞 시험')).toBeVisible()
    await expect(lineOf(page, 'previous')).toHaveAttribute('d', limit ?? '')
    await expect(behindTimeOf(page)).toHaveText(/^못 따라간 동안 .+ · 앞 시험 \d+:\d\d$/)

    await finished(page)
    const second = await drawnBehind(page)
    const [now, previous] = ((await behindTimeOf(page).textContent()) ?? '').match(/\d+:\d\d/g) ?? []
    expect(Math.abs(secondsOf(now) - second)).toBeLessThan(1)
    expect(Math.abs(secondsOf(previous) - first)).toBeLessThan(1)
    expect(second).toBeLessThan(first)

    await page.reload()
    await expect(blockNamed(page, 'API 서버')).toBeVisible()
    await blockNamed(page, 'API 서버').click()
    await expect(behindTimeOf(page)).toHaveText('못 따라간 동안 없음')
    await expect(legendItem(page, '앞 시험')).toHaveCount(0)
    await expect(lineOf(page, 'previous')).toHaveCount(0)
  })

  for (const width of [1280, 1024, 760]) {
    test(`AC-24 폭 ${width} 에서 못 따라간 동안의 글자가 머리의 오른쪽 끝에 잘리지 않고 들며, 띠가 캔버스 아래에 그대로 붙어 있다`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height: 768 })
      await runToEnd(page)
      await page.getByRole('button', { name: '처음부터' }).click()
      await expect(behindTimeOf(page)).toHaveText(/앞 시험/)
      await page.getByRole('button', { name: '멈춤' }).click()

      const strip = await boxOf(stripOf(page))
      const text = await boxOf(behindTimeOf(page))
      const legend = await boxOf(stripOf(page).getByRole('list', { name: '범례' }))
      const graph = await boxOf(stripOf(page).getByRole('img', { name: '시간에 따른 트래픽과 응답 시간' }))
      const canvas = await boxOf(canvasOf(page))
      expect(text.x).toBeGreaterThanOrEqual(strip.x)
      expect(text.x + text.width).toBeLessThanOrEqual(strip.x + strip.width)
      expect(text.y + text.height).toBeLessThanOrEqual(graph.y + 0.5)
      // 범례와 겹치지 않는다: 옆이거나 아래
      expect(text.x >= legend.x + legend.width || text.y >= legend.y + legend.height).toBe(true)
      expect(strip.y).toBeCloseTo(canvas.y + canvas.height, 0)
      expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([width, 768])
    })
  }
})
