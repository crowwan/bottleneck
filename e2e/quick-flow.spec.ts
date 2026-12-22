import { expect, test, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, menuOf, nameButtonOf, opened, rowOf } from './docPage'

// SPEC-009 빠르게 고치기를 키보드만으로 한 번에 지나가는 흐름(#189). 하나씩의 규칙은 digit-place·multi-select·multi-actions·shortcuts 가 본다

const GRID = 20
const BLOCK_W = 116 // --block-w
const PLACED = ['사용자', 'ALB', 'EKS', 'RDS 작게']
const COPIES = ['사용자 2', 'ALB 2', 'EKS 2', 'RDS 작게 2']

async function lineCount(page: Page): Promise<number> {
  return canvasOf(page).getByRole('img', { name: /^호출:/ }).count()
}

// 원래 블록에서 복제한 블록까지의 가로 거리(캔버스 좌표). 화면이 밀려도 그대로다
async function copyDistance(page: Page): Promise<number> {
  const [original, copy] = [await boxOf(blockNamed(page, 'EKS')), await boxOf(blockNamed(page, 'EKS 2'))]
  return Math.round(((copy.x - original.x) * BLOCK_W) / original.width)
}

test.describe('SPEC-009 빠르게 고치기 — 키보드만으로', () => {
  test('AC-31 숫자 키로 넷을 이어 놓기 → 모두 고르기 → 복제 → 화살표로 옮기기 → Delete → 되돌리기', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await nameButtonOf(page).focus()
    await page.keyboard.press('Enter')
    await expect(menuOf(page)).toBeVisible()
    await rowOf(page, '빈 캔버스').focus()
    await page.keyboard.press('Enter')
    await expect(blocksOf(page)).toHaveCount(0)
    await expect(nameButtonOf(page)).toBeFocused()

    for (const [index, digit] of ['1', '2', '3', '6'].entries()) {
      await page.keyboard.press(digit)
      await expect(blockNamed(page, PLACED[index])).toBeFocused()
    }
    await expect.poll(() => lineCount(page)).toBe(3)

    await page.keyboard.press('ControlOrMeta+a')
    await expect(page.getByRole('heading', { name: '요소 4개' })).toBeVisible()
    await page.keyboard.press('ControlOrMeta+d')
    await expect(blockNamed(page, COPIES[0])).toBeFocused()
    for (const name of COPIES) await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
    await expect.poll(() => lineCount(page)).toBe(6)

    const placed = await copyDistance(page)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => copyDistance(page)).toBe(placed + GRID * 2)

    await page.keyboard.press('Delete')
    await expect.poll(() => blocksOf(page).count()).toBe(4)
    await expect.poll(() => lineCount(page)).toBe(3)

    // 지운 것 → 옮긴 것 → 복제한 것의 차례로 되돌아온다
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => blocksOf(page).count()).toBe(8)
    await expect.poll(() => copyDistance(page)).toBe(placed + GRID * 2)
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => copyDistance(page)).toBe(placed)
    await page.keyboard.press('ControlOrMeta+z')
    await expect.poll(() => blocksOf(page).count()).toBe(4)
  })
})
