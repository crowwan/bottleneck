import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, cardBodyOf, cardOf, elementGraphOf, opened, openFromMenu } from './docPage'

// 앞 시험과 견주어 보기(SPEC-008 #178)의 실제 배치: 요소 그래프 아래의 글자가 드는 자리.
// 겹친 선, 글자와 그래프의 면의 길이, 새로 고침은 두 번 끝까지 돌리는 전체 흐름(load-flow.spec.ts 의 AC-33)이 같이 본다.
// 5분 시험을 16배로 돌린다(한 번에 19초 남짓)

function behindTimeOf(page: Page): Locator {
  return cardOf(page).getByText(/^못 따라간 동안 (없음|\d)/)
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

test.describe('SPEC-008 확장 방식 설정 — 앞 시험과 견주어 보기', () => {
  for (const width of [1280, 760]) {
    test(`AC-24 SPEC-014 AC-23 폭 ${width} 에서 못 따라간 동안의 글자가 카드의 그래프 바로 아래에 카드의 폭을 넘지 않고 있다`, async ({ page }) => {
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height: 768 })
      await runToEnd(page)
      await page.getByRole('button', { name: '처음부터' }).click()
      await expect(behindTimeOf(page)).toHaveText(/앞\s시험/)
      await page.getByRole('button', { name: '멈춤' }).click()

      const graph = await boxOf(elementGraphOf(page))
      const text = await boxOf(behindTimeOf(page))
      expect(text.y).toBeGreaterThanOrEqual(graph.y + graph.height)
      expect(text.y - (graph.y + graph.height)).toBeLessThanOrEqual(12)
      expect(text.x).toBeGreaterThanOrEqual(graph.x - 0.5)
      expect(text.x + text.width).toBeLessThanOrEqual(graph.x + graph.width + 0.5)
      expect(await cardBodyOf(page).evaluate((body) => body.scrollWidth - body.clientWidth)).toBe(0)
      expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([width, 768])
    })
  }
})
