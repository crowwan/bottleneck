import { expect, test, type Locator, type Page } from '@playwright/test'
import { inLanguage } from '../src/language/language'
import { ENTRY_BY_ID, type EntryId } from '../src/learn/entries'
import { RELEASE_NOTES } from '../src/release/notes'
import { boxOf } from './docPage'

// SPEC-021 알아보기와 "새로운 기능"의 영어 글(#391) 가운데 실제 브라우저가 있어야 확인되는 것: 열리는 길, 공식 문서 링크, 창 밖으로 넘치지 않는지.
// 다른 영역의 글자가 어느 언어이든 되게, 이 이슈의 글자와 두 언어가 같은 이름(ALB)으로만 찾는다

const HANGUL = /[가-힣]/
const EDGE = 16 // --dialog-edge
const SIZES = [[1280, 720], [390, 844]] as const

const english = (id: EntryId) => inLanguage('en', () => ENTRY_BY_ID[id])
const NOTES = inLanguage('en', () => [...RELEASE_NOTES])

const dialogOf = (page: Page, name: string): Locator => page.getByRole('dialog', { name })
const contentOf = (dialog: Locator): Locator => dialog.getByRole('group', { name: 'Content' })

async function loaded(page: Page): Promise<void> {
  await expect(page.getByRole('group', { name: /^ALB,/ })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

async function visit(page: Page, width = 1280, height = 720): Promise<void> {
  await page.setViewportSize({ width, height })
  await page.goto('/?lang=en')
  await loaded(page)
}

// 화면 안에 있고 가로로 넘치는 칸이 없으며, 그려진 글자의 줄이 모두 창의 폭 안에 있다
async function expectFits(page: Page, dialog: Locator, width: number, height: number): Promise<void> {
  const box = await boxOf(dialog)
  expect(box.x).toBeGreaterThanOrEqual(EDGE - 0.5)
  expect(box.x + box.width).toBeLessThanOrEqual(width - EDGE + 0.5)
  expect(box.y + box.height).toBeLessThanOrEqual(height - EDGE + 0.5)
  const outside = await dialog.evaluate((element) => {
    const { left, right } = element.getBoundingClientRect()
    const wide = [element, ...element.querySelectorAll('div, nav, section, ul, p')].filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline').length
    const range = document.createRange()
    range.selectNodeContents(element)
    return { wide, lines: [...range.getClientRects()].filter((rect) => rect.left < left - 0.5 || rect.right > right + 0.5).length }
  })
  expect(outside).toEqual({ wide: 0, lines: 0 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
}

test.describe('SPEC-021 알아보기의 영어 글', () => {
  for (const [width, height] of SIZES) {
    test(`AC-20 폭 ${width} 에서 요소 · 쿠버네티스 · 네트워크의 글과 공식 문서 링크가 영어이고 창 밖으로 넘치지 않는다`, async ({ page }) => {
      await visit(page, width, height)
      await page.getByRole('button', { name: 'Learn', exact: true }).click()
      const dialog = dialogOf(page, 'Learn')
      for (const id of ['queue', 'hpa', 'routingPolicy'] as const) {
        const { name, role, doc } = english(id)
        if (width < 760) await dialog.getByRole('combobox', { name: 'Articles' }).selectOption(name)
        else await dialog.getByRole('navigation', { name: 'Articles' }).getByRole('button', { name, exact: true }).click()

        await expect(contentOf(dialog).getByRole('heading', { level: 3 })).toHaveText(name)
        await expect(contentOf(dialog).getByText(role)).toBeVisible()
        const link = contentOf(dialog).getByRole('link', { name: `${doc.label}, new tab` })
        await expect(link).toHaveAttribute('href', doc.url)
        await expect(link).toHaveAttribute('target', '_blank')
        expect(await dialog.innerText()).not.toMatch(HANGUL)
        await expectFits(page, dialog, width, height)
      }
    })
  }

  test('AC-20 카드의 묶음 "Learn"을 펴면 영어 글이 보이고 "More"로 그 글이 열린다. 새로 고치거나 한국어로 바꿔도 펴져 있다', async ({ page }) => {
    await visit(page)
    const alb = page.getByRole('group', { name: /^ALB,/ })
    await alb.click()
    await page.getByRole('button', { name: 'Learn', exact: true, expanded: false }).click()
    const group = page.getByRole('group', { name: 'Learn', exact: true })
    await expect(group.getByText(english('loadBalancer').role)).toBeAttached()
    expect(await group.innerText()).not.toMatch(HANGUL)
    expect(await group.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)

    const more = group.getByRole('button', { name: 'More about Load balancer · ALB' })
    await more.click()
    await expect(contentOf(dialogOf(page, 'Learn')).getByRole('heading', { level: 3 })).toHaveText('Load balancer · ALB')
    await page.keyboard.press('Escape')
    await expect(more).toBeFocused()

    await page.reload()
    await loaded(page)
    await alb.click()
    await expect(page.getByRole('button', { name: 'Learn', exact: true, expanded: true })).toBeAttached()
    await page.getByRole('button', { name: '한국어로 바꾸기' }).click()
    await expect(page.getByRole('button', { name: '알아보기', exact: true, expanded: true })).toBeAttached()
  })
})

test.describe('SPEC-021 "새로운 기능"의 영어 글', () => {
  for (const [width, height] of SIZES) {
    test(`AC-21 폭 ${width} 에서 새 버전 알림의 "View"로 연 창에 v0.1 부터의 글이 영어로 있고 창 밖으로 넘치지 않는다`, async ({ page }) => {
      await visit(page, width, height)
      await page.evaluate(() => localStorage.setItem('bottleneck.seenVersion', '0.0'))
      await page.reload()
      await loaded(page)
      const notice = page.getByRole('status').filter({ hasText: /^v\d+\.\d+ has new features$/ })
      await expect(notice).toBeVisible()
      const line = await boxOf(notice)
      expect(line.x).toBeGreaterThanOrEqual(0)
      expect(line.x + line.width).toBeLessThanOrEqual(width)

      await page.getByRole('button', { name: 'View', exact: true }).click()

      const dialog = dialogOf(page, "What's new")
      await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(NOTES.map(({ version, name }) => `v${version} · ${name}`))
      await expect(dialog.getByRole('listitem')).toHaveCount(NOTES.reduce((sum, { features }) => sum + features.length, 0))
      await expect(dialog.getByText('New', { exact: true })).toHaveCount(NOTES.length)
      expect(await dialog.innerText()).not.toMatch(HANGUL)
      await expectFits(page, dialog, width, height)

      await page.keyboard.press('Escape')
      await expect(page.getByRole('button', { name: /^What's new, v\d+\.\d+$/ })).toBeFocused()
      await expect(notice).toHaveCount(0)
    })
  }
})
