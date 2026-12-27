import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, type Box, canvasOf, cardOf, elapsedSeconds, expectInView, opened, openFromMenu, paletteButton } from './docPage'

// SPEC-019 Route 53(#364) 가운데 실제 배치와 끌기가 있어야 확인되는 것: 놓기 조각의 여덟째 종류, 끌어 잇기, "정리"의 열, 도는 동안 정책 바꾸기.
// 여덟 종류가 스크롤 없이 드는 것은 graph.spec.ts, 몫의 계산은 src/sim/routes.test.ts

const ROUTE53 = 'Route 53'

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

// 붙는 자리는 장식이라 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
function connectPointOf(page: Page, name: string, side: 'top' | 'right'): Locator {
  return blockNamed(page, name).locator('xpath=..').locator(`[data-testid="connect-point"][data-side="${side}"]`)
}

const centerOf = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 })

async function connect(page: Page, from: string, side: 'top' | 'right', to: string): Promise<void> {
  await page.keyboard.press('Escape')
  await blockNamed(page, from).hover()
  const [start, end] = [centerOf(await boxOf(connectPointOf(page, from, side))), centerOf(await boxOf(blockNamed(page, to)))]
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 10 })
  await page.mouse.up()
}

const policyOf = (page: Page) => cardOf(page).getByRole('combobox', { name: '정책' })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, 'API 서버 + DB')
  await expect(blockNamed(page, '외부 AI API')).toHaveCount(0)
})

test.describe('SPEC-019 리전에 나누기 — 놓고 잇기', () => {
  test('AC-1 AC-2 AC-3 숫자 키로 놓고 끌어 이으면 "연결 없음"이 사라지고 지나가는 양이 보이며, "정리"가 사용자와 리전 사이의 열에 놓는다', async ({ page }) => {
    // 사용자 → ALB 를 지우고 그 사이에 Route 53 을 둔다
    await connectionNamed(page, '호출: 사용자에서 ALB까지').getByTestId('connection').click({ force: true })
    await expect(cardOf(page)).toBeVisible()
    await page.keyboard.press('Delete')
    await page.keyboard.press('8')
    await expect(blockNamed(page, ROUTE53)).toHaveAccessibleName(/^Route 53, 연결 없음, .*고름$/)
    await expect(cardOf(page).getByText('Route 53 에서 나가는 연결이 없습니다')).toBeVisible()
    await expectInView(page, [ROUTE53])

    await connect(page, ROUTE53, 'right', 'ALB')
    await expect(connectionNamed(page, '호출: Route 53에서 ALB까지')).toBeVisible()
    await page.keyboard.press('Escape')
    // 사용자의 아래는 이름표라 오른쪽에서 내려온다
    await connect(page, '사용자', 'right', ROUTE53)
    await expect(connectionNamed(page, '호출: 사용자에서 Route 53까지')).toBeVisible()
    await expect(blockNamed(page, ROUTE53)).toHaveAccessibleName(/^Route 53, 괜찮음, 초당 200/)

    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '정리' }).click()
    await expect(async () => {
      const [user, dns, region] = [await boxOf(blockNamed(page, '사용자')), await boxOf(blockNamed(page, ROUTE53)), await boxOf(canvasOf(page).getByRole('button', { name: /^리전 / }))]
      expect(dns.x).toBeGreaterThan(user.x + user.width)
      expect(dns.x + dns.width).toBeLessThan(region.x)
      expect(Math.abs(dns.y - user.y)).toBeLessThan(1)
    }).toPass()
  })

  test('놓기 조각에서 사용자와 ALB 사이의 연결 위로 끌어 놓으면 끼워진다', async ({ page }) => {
    const line = await connectionNamed(page, '호출: 사용자에서 ALB까지').getByTestId('connection').boundingBox()
    if (line === null) throw new Error('선이 없다')
    const from = centerOf(await boxOf(paletteButton(page, '나누는 곳')))
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(line.x + line.width / 2, line.y + line.height / 2, { steps: 10 })
    await expect(canvasOf(page).getByText('놓으면 사용자와 ALB 사이에 끼워집니다')).toBeVisible()
    await page.mouse.up()
    await expect(connectionNamed(page, '호출: 사용자에서 Route 53까지')).toBeVisible()
    await expect(connectionNamed(page, '호출: Route 53에서 ALB까지')).toBeVisible()
    await expect(blockNamed(page, ROUTE53)).toHaveAccessibleName(/^Route 53, 괜찮음, 초당 200/)
  })

  test('AC-8 도는 동안 정책을 바꿔도 지난 시간이 이어지고, 새로 고쳐도 고른 정책 그대로다', async ({ page }) => {
    await blockNamed(page, '사용자').click()
    await page.keyboard.press('Escape')
    await page.keyboard.press('8')
    await expect(policyOf(page)).toHaveValue('latency')
    await expect.poll(() => elapsedSeconds(page)).toBeGreaterThan(0)
    const before = await elapsedSeconds(page)
    await policyOf(page).selectOption({ label: '장애 조치' })
    await expect(policyOf(page)).toHaveValue('failover')
    expect(await elapsedSeconds(page)).toBeGreaterThanOrEqual(before)

    // 저장은 0.5초 뒤다
    await expect.poll(() => page.evaluate(() => localStorage.getItem('bottleneck.current'))).toContain('failover')
    await page.reload()
    // 나가는 연결이 없는 채로도 그대로 열린다
    await expect(blockNamed(page, ROUTE53)).toHaveAccessibleName(/^Route 53, 연결 없음/)
    await blockNamed(page, ROUTE53).click()
    await expect(policyOf(page)).toHaveValue('failover')
  })
})
