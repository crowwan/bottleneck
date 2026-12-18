import { expect, test } from '@playwright/test'

test.describe('앱 뼈대 스모크', () => {
  test('빌드 결과에서 앱 이름 "bottleneck" 제목이 보인다', async ({ page }) => {
    await page.goto('/')

    // Playwright 는 이름을 부분 일치로 비교한다. 다른 제목이 통과하지 않게 정확히 비교한다
    await expect(page.getByRole('heading', { level: 1, name: 'bottleneck', exact: true })).toBeVisible()
  })
})

test.describe('디자인 카탈로그', () => {
  test('프로덕션 빌드에서는 /dev/catalog 가 열리지 않고 첫 화면이 뜬다', async ({ page }) => {
    await page.goto('/dev/catalog')

    await expect(page.getByRole('heading', { level: 1, name: 'bottleneck', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: '디자인 카탈로그' })).toHaveCount(0)
  })
})
