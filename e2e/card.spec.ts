import { expect, test, type Page } from '@playwright/test'
import { blockNamed, boxOf, cardBodyOf, cardOf, clusterHeadOf, opened, openFromMenu, openGraph, openGroup } from './docPage'

// SPEC-014 카드의 구역(#308) 가운데 실제 배치가 있어야 확인되는 것: 묶음을 여럿 펼쳐 길어져도 머리는 그 자리이고 몸만 스크롤하는지,
// 카드가 조작 조각과 펼친 그래프 판에 겹치지 않는지, 머리의 배지가 떠도 아래가 밀리지 않는지. 구역의 차례와 칸은 src/AppCard.test.tsx, 클러스터 칸의 자리는 e2e/cluster.spec.ts

const GROUPS = ['클러스터', '처리', '요청량', '파드 확장', '파드의 한살이']

async function visit(page: Page, width = 1280): Promise<void> {
  await page.setViewportSize({ width, height: 720 })
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, '자동 확장하는 API')
  await expect(clusterHeadOf(page)).toContainText('노드 1')
}

test.describe('SPEC-014 카드의 구역', () => {
  for (const width of [1280, 1024, 760]) {
    test(`AC-28 폭 ${width} 에서 묶음을 모두 펼치면 머리는 그 자리에 있고 몸만 스크롤하며, 카드는 조작 조각과 펼친 그래프 판에 겹치지 않는다`, async ({ page }) => {
      await visit(page, width)
      await blockNamed(page, 'API 서버').click()
      for (const title of GROUPS) await openGroup(page, title)
      const name = cardOf(page).getByRole('textbox', { name: '이름' })
      const remove = cardOf(page).getByRole('button', { name: '지우기' })
      const last = cardOf(page).getByRole('button', { name: '알아보기', exact: true })
      const headBoxes = async () => [await boxOf(name), await boxOf(remove)]
      const before = await headBoxes()

      for (const above of ['접힌 그래프 판', '펼친 그래프 판']) {
        if (above === '펼친 그래프 판') await openGraph(page)
        const card = await boxOf(cardOf(page))
        // 다 자란 카드의 아래 끝이 바로 그 위의 틈(--piece-gap)까지다
        const below = await boxOf(page.getByRole('region', { name: above === '펼친 그래프 판' ? '그래프' : '조작', exact: true }))
        expect(below.y - (card.y + card.height), above).toBeCloseTo(12, 0)

        await cardBodyOf(page).evaluate((body) => body.scrollTo(0, 0))
        await expect(last).not.toBeInViewport()
        await cardBodyOf(page).hover()
        await page.mouse.wheel(0, 5000)
        await expect(last).toBeInViewport({ ratio: 1 })
        expect(await headBoxes()).toEqual(before)
      }
      expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([width, 720])
    })
  }

  test('AC-25 도는 동안 머리에 배지가 떠도 "지금"과 그 아래의 자리가 그대로다', async ({ page }) => {
    await visit(page)
    await blockNamed(page, 'API 서버').click()
    const product = cardOf(page).getByRole('combobox', { name: '제품' })
    const before = await boxOf(product)

    await page.getByRole('radio', { name: '16배' }).check()
    await expect(cardOf(page).getByText('늘리는 중')).toBeVisible({ timeout: 30_000 })
    expect(await boxOf(product)).toEqual(before)
  })
})
