import { expect, test, type Page } from '@playwright/test'
import { opened } from './docPage'

// 계산 고리가 실제 브라우저(requestAnimationFrame)에서 도는지 본다.
// 기다림은 시간에 기대지 않는다: 값이 바뀔 때까지 단언을 다시 해 보는 toHaveText·toHaveAccessibleName·expect.poll 만 쓴다

function elapsedOf(page: Page) {
  return page.getByRole('timer', { name: '지난 시간' })
}

test.describe('SPEC-002 흐름 보기 — 계산 고리', () => {
  test('AC-1 앱을 열면 누르지 않아도 지난 시간이 0:00 에서 올라간다', async ({ page }) => {
    await page.goto('/')
    const elapsed = elapsedOf(page)

    await expect(elapsed).toHaveText(/^0:0\d$/)
    await expect(elapsed).toHaveText('0:02', { timeout: 10_000 })
  })

  test('AC-5 블록의 숫자가 계산 결과로 바뀐다(초당 500: ALB 사용률 10%)', async ({ page }) => {
    await page.goto('/')
    const alb = page.getByRole('group', { name: /^ALB,/ })

    await expect(alb).toHaveAccessibleName('ALB, 괜찮음, 사용률 10%')
    await expect(alb).toContainText('10%')
    await expect(page.getByRole('group', { name: /^큐,/ })).toHaveAccessibleName('큐, 괜찮음, 대기 0%')
  })

  test('동작 줄이기가 켜져 있어도 지난 시간과 블록 값은 계속 바뀐다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')

    await expect(page.getByRole('group', { name: /^ALB,/ })).toHaveAccessibleName('ALB, 괜찮음, 사용률 10%')
    await expect(elapsedOf(page)).toHaveText('0:02', { timeout: 10_000 })
  })

  test('SPEC-016 AC-22 블록 안의 숫자는 하나이고 블록 폭을 넘치지 않는다', async ({ page }) => {
    await page.goto('/')
    await opened(page)
    await expect(page.getByRole('group', { name: /^ALB,/ })).toHaveAccessibleName('ALB, 괜찮음, 사용률 10%')

    // 글자가 아니라 배치를 보는 것이라 클래스로 찾는다
    const numbers = await page.locator('.element-block').evaluateAll((blocks) =>
      blocks.map((block) => {
        const inside = [...block.querySelectorAll('.element-block-primary')]
        const { left, right } = block.getBoundingClientRect()
        return { count: inside.length, fits: inside.every((number) => number.getBoundingClientRect().left >= left && number.getBoundingClientRect().right <= right) }
      }),
    )
    expect(numbers).toEqual(Array.from({ length: 8 }, () => ({ count: 1, fits: true })))
  })
})
