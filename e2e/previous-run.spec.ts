import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, opened, openFromMenu, openGraph } from './docPage'

// 앞 시험과 견주어 보기(SPEC-008 #178)의 실제 배치: 띠 머리의 글자가 드는 자리.
// 겹친 선, 글자와 그래프의 면의 길이, 새로 고침은 두 번 끝까지 돌리는 전체 흐름(load-flow.spec.ts 의 AC-33)이 같이 본다.
// 5분 시험을 16배로 돌린다(한 번에 19초 남짓)

function stripOf(page: Page): Locator {
  return page.getByRole('region', { name: '그래프' })
}

function behindTimeOf(page: Page): Locator {
  return stripOf(page).getByText(/^못 따라간 동안 (없음|\d)/)
}

// "자동 확장하는 API"를 16배로 끝까지 돌리고 API 서버를 고른다
async function runToEnd(page: Page): Promise<void> {
  await page.goto('/')
  await opened(page)
  await openGraph(page)
  await openFromMenu(page, '자동 확장하는 API')
  await page.getByRole('radio', { name: '16배' }).check()
  await finished(page)
  await blockNamed(page, 'API 서버').click()
}

async function finished(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: '끝 값으로 이어 가기' })).toBeVisible({ timeout: 90_000 })
}

test.describe('SPEC-008 확장 방식 설정 — 앞 시험과 견주어 보기', () => {
  for (const width of [1280, 1024, 760]) {
    test(`AC-24 폭 ${width} 에서 못 따라간 동안의 글자가 머리의 오른쪽 끝에 잘리지 않고 들며, 띠가 조작 조각 위에 그대로 있다`, async ({ page }) => {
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
      const controls = await boxOf(page.getByRole('region', { name: '조작', exact: true }))
      expect(text.x).toBeGreaterThanOrEqual(strip.x)
      expect(text.x + text.width).toBeLessThanOrEqual(strip.x + strip.width)
      expect(text.y + text.height).toBeLessThanOrEqual(graph.y + 0.5)
      // 범례와 겹치지 않는다: 옆이거나 아래
      expect(text.x >= legend.x + legend.width || text.y >= legend.y + legend.height).toBe(true)
      expect(strip.y + strip.height).toBeLessThan(controls.y)
      expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([width, 768])
    })
  }
})
