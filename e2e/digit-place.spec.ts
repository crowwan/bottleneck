import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, noticeOf, opened, paletteButton, type Box } from './docPage'

// SPEC-009 숫자 키로 이어 놓기(#185) 가운데 실제 배치·포커스·칸이 있어야 확인되는 것: 오른쪽에 놓이는 자리와 캔버스가 밀리지 않는 것,
// 보이는 곳의 가운데, 숫자 칸에 들어가는 글자, 놓기 줄 숫자의 자리. 앱 안의 규칙은 src/AppDigitPlace.test.tsx

const COLUMN = 200 // 이어 놓는 오른쪽 한 칸
const BLOCK_W = 116 // --block-w
const ELEMENT_COUNT = 8

function lineNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

function undoOf(page: Page): Locator {
  return page.getByRole('button', { name: '되돌리기' })
}

async function expectSelected(page: Page, name: string): Promise<void> {
  await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
}

function centerOf(box: Box): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-009 숫자 키로 이어 놓기', () => {
  test('AC-1·AC-2 로드 밸런서에서 3 → 4 → 3 이면 한 칸씩 오른쪽에 줄줄이 놓이고 이어진다. 화면 밖에 놓여도 캔버스는 밀리지 않는다', async ({ page }) => {
    await blockNamed(page, 'ALB').click()
    const alb = await boxOf(blockNamed(page, 'ALB'))
    const zoom = alb.width / BLOCK_W

    await page.keyboard.press('3')
    await expectSelected(page, 'EKS')
    await expect(blockNamed(page, 'EKS')).toBeFocused()
    expect((await boxOf(blockNamed(page, 'EKS'))).x).toBeCloseTo(alb.x + COLUMN * zoom, 0)
    await page.keyboard.press('4')
    await expectSelected(page, 'SQS')
    await expect(blockNamed(page, 'SQS')).toBeFocused()
    await page.keyboard.press('3')
    await expectSelected(page, 'EKS 2')
    await expect(blockNamed(page, 'EKS 2')).toBeFocused()

    for (const line of ['호출: ALB에서 EKS까지', '넣기: EKS에서 SQS까지', '꺼내기: SQS에서 EKS 2까지']) {
      await expect(lineNamed(page, line)).toHaveCount(1)
    }
    const eks2 = await boxOf(blockNamed(page, 'EKS 2'))
    expect(eks2.x).toBeCloseTo(alb.x + COLUMN * 3 * zoom, 0)
    expect(await boxOf(blockNamed(page, 'ALB'))).toEqual(alb)

    // 포커스가 새 블록에 있어 화살표 키가 새 요소를 옮긴다
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => (await boxOf(blockNamed(page, 'EKS 2'))).x).toBeCloseTo(eks2.x + 20 * zoom, 0)
    expect(await boxOf(blockNamed(page, 'ALB'))).toEqual(alb)
  })

  test('AC-38 놓은 직후에는 올리면 뜨는 정보가 뜨지 않고, 포인터를 움직이거나 탭으로 다시 오면 뜬다', async ({ page }) => {
    const tip = page.getByRole('tooltip')
    await blockNamed(page, 'ALB').click()
    await expect(tip).toHaveCount(1)

    for (const [digit, name] of [['3', 'EKS'], ['4', 'SQS']]) {
      await page.keyboard.press(digit)
      await expect(blockNamed(page, name)).toBeFocused()
      // 새 블록이 그려지고 난 뒤의 프레임까지: 가만히 둔 포인터의 올림도 이때 온다
      await page.evaluate(async () => {
        for (let frame = 0; frame < 10; frame += 1) await new Promise((resolve) => requestAnimationFrame(resolve))
      })
      await expect(tip).toHaveCount(0)
    }

    const alb = centerOf(await boxOf(blockNamed(page, 'ALB')))
    await page.mouse.move(alb.x + 3, alb.y)
    await expect(tip).toContainText('로드 밸런서 · ALB')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(blockNamed(page, 'SQS')).toBeFocused()
    await expect(tip).toContainText('큐 · SQS')
  })

  test('AC-1 화면 밖까지 이어 놓아도 캔버스가 밀리지 않는다', async ({ page }) => {
    await blockNamed(page, 'ALB').click()
    const alb = await boxOf(blockNamed(page, 'ALB'))
    for (const [index, name] of ['EKS', 'EKS 2', 'EKS 3', 'EKS 4', 'EKS 5', 'EKS 6'].entries()) {
      await page.keyboard.press('3')
      await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + index + 1)
      await expect(blockNamed(page, name)).toBeFocused()
    }
    const canvas = await boxOf(canvasOf(page))
    expect((await boxOf(blockNamed(page, 'EKS 6'))).x).toBeGreaterThan(canvas.x + canvas.width)
    expect(await boxOf(blockNamed(page, 'ALB'))).toEqual(alb)
  })

  test('AC-3 이을 수 없는 종류면 놓이지 않고 이유가 캔버스의 알림 한 줄로 보인다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await page.keyboard.press('1')

    await expect(noticeOf(page)).toHaveText('API 서버 뒤에 발생원은 이어 놓을 수 없습니다')
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)
    await expect(undoOf(page)).toBeDisabled()
  })

  test('AC-4 고른 것이 없으면 캔버스에 보이는 곳의 가운데에 놓이고 고른 상태다', async ({ page }) => {
    // 빈 곳에 놓이게 화면을 옆으로 민다(겹치면 비켜 놓인다)
    const canvas = await boxOf(canvasOf(page))
    await page.mouse.move(canvas.x + 24, canvas.y + 24)
    await page.mouse.down()
    await page.mouse.move(canvas.x + 24, canvas.y + 24 + canvas.height - 48, { steps: 8 })
    await page.mouse.up()

    await page.keyboard.press('5')

    await expectSelected(page, 'ElastiCache')
    const placed = await boxOf(blockNamed(page, 'ElastiCache'))
    const middle = centerOf(canvas)
    // 20px 격자에 맞추느라 반 칸까지 어긋난다
    expect(Math.abs(centerOf(placed).x - middle.x)).toBeLessThanOrEqual(11)
    expect(Math.abs(centerOf(placed).y - middle.y)).toBeLessThanOrEqual(11)
  })

  test('AC-6 1280×720 에서 숫자가 단추 안에 있고 그림·이름과 겹치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    for (const [index, name] of ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API'].entries()) {
      const button = paletteButton(page, name)
      const digit = await boxOf(button.getByText(String(index + 1), { exact: true }))
      const outer = await boxOf(button)
      const label = await boxOf(button.getByText(name, { exact: true }))
      // 그림은 장식(aria-hidden)이라 역할이 없다
      const icon = await boxOf(button.locator('.kind-icon'))
      expect(digit.x + digit.width).toBeLessThanOrEqual(outer.x + outer.width)
      expect(digit.y).toBeGreaterThanOrEqual(outer.y)
      expect(digit.x).toBeGreaterThanOrEqual(icon.x + icon.width)
      expect(digit.y + digit.height).toBeLessThanOrEqual(label.y)
    }
  })

  test('AC-7 숫자 칸에 포커스가 있으면 숫자가 칸에 들어가고 요소가 놓이지 않는다. ⌘(Ctrl) + 숫자는 받지 않는다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    const field = page.getByRole('textbox', { name: '사용자 초당 요청 수' })
    await field.fill('')
    await field.pressSequentially('123')
    await expect(field).toHaveValue('123')
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)

    await blockNamed(page, 'API 서버').focus()
    await page.keyboard.press('ControlOrMeta+3')
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)
    // 누르고 있어 되풀이된 키(down 을 거듭)로는 더 놓이지 않는다
    await page.keyboard.down('3')
    await page.keyboard.down('3')
    await page.keyboard.down('3')
    await page.keyboard.up('3')
    await expectSelected(page, 'EKS')
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT + 1)
  })
})
