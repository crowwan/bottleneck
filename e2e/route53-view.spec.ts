import { expect, test, type Locator, type Page } from '@playwright/test'
import { createConnection, type Architecture, type RoutingPolicy } from '../src/sim/architecture'
import { serializeArchitecture } from '../src/sim/format'
import { createElement, DEFAULT_CLUSTER } from '../src/sim/products'
import { routedRegions } from '../src/test/architectures'
import { blockNamed, boxOf, canvasOf, cardBodyOf, cardOf, importFile, nameButtonOf, opened, openFromMenu } from './docPage'
import { countText, FRAMES } from './typeCount'

// SPEC-019 보기(#365) 가운데 실제 배치와 포인터가 있어야 확인되는 것: 카드의 높이와 줄의 폭, 나가는 선의 굵기와 뜨는 정보, 사용자의 "가는 곳".
// 글자의 규칙은 src/display/routes.test.ts, 칸과 단추는 src/AppRoute53View.test.tsx

const NAME = '나눈 서비스'

// still: 시계를 멈춰 두고 손으로 넘긴다(늘 같은 시각에서 글자를 센다)
async function open(page: Page, architecture: Architecture, { still = false } = {}): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  if (still) await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  if (still) await page.clock.pauseAt('2026-01-01T00:10:00')
  await importFile(page, { name: 'routed.json', text: serializeArchitecture(architecture, NAME) })
  await expect(nameButtonOf(page)).toHaveAccessibleName(NAME)
  if (still) await page.clock.runFor(10_000) // 연 뒤의 알림 한 줄이 사라진 뒤
  await expect(blockNamed(page, 'Route 53')).toHaveAccessibleName(/초당 500$/)
}

// 셋째 리전(이름이 가장 긴 프랑크푸르트)과, 거기에 가까운 사용자까지: 줄이 가장 길고 많은 때
function threeRegions(policy: RoutingPolicy): Architecture {
  const base = routedRegions(policy)
  const user = createElement('user', { id: 'eu', name: '유럽 사용자', x: 0, y: 720 })
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  return {
    ...base,
    regions: [...base.regions, { id: 'r2', code: 'eu-central-1', cluster: DEFAULT_CLUSTER }],
    elements: [...base.elements, { ...user, settings: { ...user.settings, requestsPerSecond: 0, location: 'centralEurope' } }, createElement('alb', { id: 'eu-alb', name: 'ALB', x: 480, y: 720 }, 'r2')],
    connections: [...base.connections, createConnection('c-eu', 'eu', 'dns'), createConnection('c-to-eu', 'dns', 'eu-alb')],
  }
}

const rowsOf = (page: Page): Locator => cardOf(page).getByRole('list', { name: '리전마다 가는 양' }).getByRole('listitem')

// Route 53 에서 나가는 두 선의 이름이 같다(두 리전의 ALB). 아키텍처의 차례(서울, 버지니아)다
const outgoingAt = (page: Page, index: number): Locator => canvasOf(page).getByRole('img', { name: /^호출: Route 53에서 ALB까지/ }).nth(index).getByTestId('connection')
const widthOf = (line: Locator): Promise<number> => line.evaluate((path) => Number.parseFloat(getComputedStyle(path).strokeWidth))

async function hoverMiddle(page: Page, line: Locator): Promise<void> {
  const { x, y, width, height } = await boxOf(line)
  await page.mouse.move(x + width / 2, y + height / 2)
}

test.describe('SPEC-019 리전에 나누기 — 보기', () => {
  for (const policy of ['latency', 'weighted', 'failover'] as const) {
    test(`AC-10 리전 셋이어도 1280×720 에서 접힌 상태 확인과 알아보기까지 카드가 스크롤 없이 들고 줄이 넘치지 않는다: ${policy}`, async ({ page }) => {
      await open(page, threeRegions(policy))
      await blockNamed(page, 'Route 53').click()
      await expect(rowsOf(page)).toHaveCount(3)
      for (const title of ['상태 확인', '알아보기']) await expect(cardOf(page).getByRole('button', { name: title, exact: true })).toHaveAttribute('aria-expanded', 'false')
      await expect(cardOf(page).getByRole('button', { name: '알아보기', exact: true })).toBeInViewport({ ratio: 1 })
      expect(await cardBodyOf(page).evaluate((body) => [body.scrollHeight - body.clientHeight, body.scrollWidth - body.clientWidth])).toEqual([0, 0])
      const [card, controls] = [await boxOf(cardOf(page)), await boxOf(page.getByRole('region', { name: '조작', exact: true }))]
      expect(card.y + card.height).toBeLessThanOrEqual(controls.y - 12)
      const body = await boxOf(cardBodyOf(page))
      for (const row of await rowsOf(page).all()) {
        const box = await boxOf(row)
        expect(box.x + box.width).toBeLessThanOrEqual(body.x + body.width)
        expect(await row.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
      }
    })
  }

  // 상한은 고른 뒤의 것(e2e/type-count.spec.ts). 리전이 둘이라 블록이 두 벌인데도 지킨다
  for (const policy of ['latency', 'weighted', 'failover'] as const) {
    test(`Route 53 을 고른 뒤의 글자 조각 95 · 굵은 글씨 16 을 넘지 않는다: ${policy}`, async ({ page }) => {
      await open(page, routedRegions(policy), { still: true })
      await blockNamed(page, 'Route 53').click()
      await expect(rowsOf(page)).toHaveCount(2)
      await page.mouse.move(640, 650)
      await page.clock.runFor(1000)
      await expect(page.getByRole('tooltip')).toHaveCount(0)
      const counted = (await countText(page)).pieces.filter(({ region }) => region !== FRAMES)
      const bold = counted.filter((piece) => piece.bold)
      const report = counted.map(({ region, text, bold: thick }) => `${region}: ${thick ? `**${text}**` : text}`).join('\n')
      test.info().annotations.push({ type: '글자 조각 · 굵은 글씨', description: `${counted.length} · ${bold.length}` })
      expect(counted.length, report).toBeLessThanOrEqual(95)
      expect(bold.length, report).toBeLessThanOrEqual(16)
    })
  }

  test('AC-15 예시 "두 리전에 나눈 서비스"를 열어 정책 칸 옆 단추로 "라우팅 정책", 묶음 "알아보기"의 "더 보기"로 "Route 53" 글을 열고, 닫으면 포커스가 누른 단추로 돌아온다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, '두 리전에 나눈 서비스')
    await blockNamed(page, 'Route 53').click()
    const expectOpens = async (button: Locator, entry: string): Promise<void> => {
      await button.click()
      await expect(page.getByRole('dialog', { name: '알아보기' }).getByRole('heading', { level: 3 })).toHaveText(entry)
      await page.keyboard.press('Escape')
      await expect(page.locator('dialog')).toHaveCount(0)
      await expect(button).toBeFocused()
    }
    await expectOpens(cardOf(page).getByRole('button', { name: '라우팅 정책 알아보기' }), '라우팅 정책')
    await cardOf(page).getByRole('button', { name: '알아보기', exact: true }).click()
    await expectOpens(cardOf(page).getByRole('button', { name: 'Route 53 더 보기' }), 'Route 53')
  })

  test('AC-11 나가는 선의 굵기가 지나가는 양을 따르고, 올리면 그 길로 가는 사용자와 양이 뜬다', async ({ page }) => {
    await open(page, routedRegions())
    // 굵기 = 2 + 0.3 × √양 (SPEC-015)
    await expect.poll(() => widthOf(outgoingAt(page, 0))).toBeCloseTo(2 + 0.3 * Math.sqrt(300), 0)
    expect(await widthOf(outgoingAt(page, 0))).toBeGreaterThan(await widthOf(outgoingAt(page, 1)))
    const tip = page.getByRole('tooltip')
    await hoverMiddle(page, outgoingAt(page, 0))
    await expect(tip.getByText('한국 사용자 초당 300')).toBeVisible()
    await expect(tip.getByText('미국 사용자')).toHaveCount(0)

    // 주(서울)로 모두 간다
    await blockNamed(page, 'Route 53').click()
    await cardOf(page).getByRole('combobox', { name: '정책' }).selectOption({ label: '장애 조치' })
    await expect.poll(() => widthOf(outgoingAt(page, 0))).toBeCloseTo(2 + 0.3 * Math.sqrt(500), 0)
    await hoverMiddle(page, outgoingAt(page, 0))
    for (const line of ['한국 사용자 초당 300', '미국 사용자 초당 200']) await expect(tip.getByText(line)).toBeVisible()
  })

  test('AC-12 사용자 블록에 올리면 "가는 곳"이 뜨고, 가중치로 바꾸면 나뉜 몫이 된다', async ({ page }) => {
    await open(page, routedRegions())
    const destination = page.getByRole('tooltip').getByRole('definition').filter({ hasText: '서울' })
    await blockNamed(page, '한국 사용자').hover()
    await expect(page.getByRole('tooltip').getByText('가는 곳')).toBeVisible()
    await expect(destination).toHaveText('서울 100%')

    await blockNamed(page, 'Route 53').click()
    await cardOf(page).getByRole('combobox', { name: '정책' }).selectOption({ label: '가중치' })
    await page.keyboard.press('Escape') // 카드가 왼쪽 끝의 사용자 블록을 덮는다
    await expect(cardOf(page)).toHaveCount(0)
    await blockNamed(page, '한국 사용자').hover()
    await expect(destination).toHaveText('서울 50% · 버지니아 50%')
  })
})
