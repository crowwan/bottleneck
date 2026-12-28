import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, canvasOf, elapsedSeconds, importFile, nameButtonOf, opened } from './docPage'
import { expectSmooth, measureFrames } from './frameMeter'

// SPEC-021 을 한 번에 지나가는 흐름: 키보드만으로 영어 화면을 쓰다가 한국어로 되돌리기, 큰 문서를 빠르게 돌리는 중에 바꾼 뒤의 프레임

const MAX_TABS = 80

async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let count = 0; count < MAX_TABS; count += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Tab ${MAX_TABS} 번 안에 닿지 않았다`)
}

test.describe('SPEC-021 영어 화면의 흐름', () => {
  test('AC-23 키보드만으로 영어 화면에서 예시를 열고, 요소를 놓고 잇고, 설정을 바꾸고, 언어를 한국어로 되돌린다', async ({ page }) => {
    await page.goto('/?lang=en')
    await opened(page)
    await tabTo(page, nameButtonOf(page))
    await page.keyboard.press('Enter')
    await tabTo(page, page.getByRole('group', { name: 'Document menu' }).getByRole('button', { name: 'API server + DB', exact: true }))
    await page.keyboard.press('Enter')
    await expect(nameButtonOf(page)).toHaveAccessibleName('API server + DB')

    // API 서버를 골라 5 를 누르면 캐시가 이어서 놓인다
    await tabTo(page, blockNamed(page, 'API server'))
    await page.keyboard.press('Enter')
    await page.keyboard.press('5')
    const cache = blockNamed(page, 'ElastiCache')
    await expect(cache).toBeFocused()
    await expect(canvasOf(page).getByRole('img', { name: /^Call: API server to ElastiCache/ })).toHaveCount(1)

    const card = page.getByRole('region', { name: 'Selection' })
    const hitRate = card.getByRole('textbox', { name: 'Hit rate' })
    await tabTo(page, hitRate)
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('50')
    await page.keyboard.press('Enter')
    await expect(hitRate).toHaveValue('50')

    const toKorean = page.getByRole('button', { name: '한국어로 바꾸기' })
    await tabTo(page, toKorean)
    await page.keyboard.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
    await expect(page.getByRole('button', { name: 'Switch to English' })).toBeFocused()
    // 고친 문서라 이름은 영어 그대로이고, 고른 것과 고친 값이 남는다
    await expect(cache).toHaveAccessibleName(/^ElastiCache, 괜찮음, .*, 고름$/)
    await expect(page.getByRole('region', { name: '고른 것' }).getByRole('textbox', { name: '적중률' })).toHaveValue('50')
  })

  test('AC-24 요소 30개의 구성을 16배로 돌리는 중에 언어를 바꿔도 그 뒤의 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await importFile(page, { name: 'thirty-elements.json', text: await readFile('docs/qa/thirty-elements.json', 'utf8') })
    await expect(blocksOf(page)).toHaveCount(30)
    await page.getByRole('radio', { name: '16배' }).check()
    await page.getByRole('button', { name: 'Switch to English' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    const work = await measureFrames(page)
    await page.getByRole('button', { name: '한국어로 바꾸기' }).click()
    // 재는 동안 계산이 돌고 있었다(시험이 끝나 멈춘 화면을 재지 않았다)
    const elapsed = await elapsedSeconds(page)
    expect(elapsed).toBeGreaterThan(30)
    expect(elapsed).toBeLessThan(300)
    expectSmooth(work, '언어를 바꾼 뒤 16배')
  })
})
