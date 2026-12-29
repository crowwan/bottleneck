import { expect, test, type Page } from '@playwright/test'
import { exampleById, type ExampleId } from '../src/sim/examples'
import { serializeArchitecture } from '../src/sim/format'
import { blockNamed, boxOf, cardOf, enterButtonOf, importFile, insideOf, noticeOf, opened, openGroup } from './docPage'
import { openEnglishExample } from './englishPage'
import { overflowsIn } from './overflow'
import { ROLLOUT_START, rollingOut } from './rolloutPage'

// SPEC-024 보기(#415) 가운데 실제 배치와 브라우저가 있어야 확인되는 것: 배포 중인 화면의 글자가 넘치지 않는가, 안쪽 화면의 범례와 띠, 키보드만의 흐름.
// 무엇이 언제 보이는지는 src/AppRollout.test.tsx, 글자 세기는 e2e/type-count.spec.ts · language-type-count.spec.ts, 좁은 화면의 범례는 e2e/language-overflow.spec.ts

// CI 의 글꼴은 로컬보다 넓다
const FONTS = ['normal', '0.01em', '0.06em'] as const
const WORDS = {
  ko: { cluster: '클러스터', group: '배포', rolling: '배포 중', newVersion: '새 버전', restart: '처음부터', card: '고른 것' },
  en: { cluster: 'Cluster', group: 'Rollout', rolling: 'Rolling out', newVersion: 'New version', restart: 'Restart', card: 'Selection' },
} as const
type Lang = keyof typeof WORDS

// 배포 중인 예시를 연다. 시계는 손으로 넘긴다
async function openRolling(page: Page, id: ExampleId, language: Lang): Promise<void> {
  const example = rollingOut(exampleById(id, language))
  if (language === 'en') {
    await openEnglishExample(page, example)
  } else {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.clock.install({ time: '2026-01-01T00:00:00' })
    await page.goto('/')
    await opened(page)
    await page.clock.pauseAt('2026-01-01T00:10:00')
    await importFile(page, { name: 'rollout.json', text: serializeArchitecture(example.architecture, example.name) })
  }
  await page.getByRole('button', { name: WORDS[language].restart, exact: true }).click()
  await page.clock.runFor((ROLLOUT_START + 5) * 1000)
}

for (const language of ['ko', 'en'] as const) {
  const words = WORDS[language]
  const api = exampleById('autoscaleApi', language).architecture.elements.find(({ id }) => id === 'api')?.name ?? ''

  test(`SPEC-024 AC-20 배포 중의 카드(${language}): 배지 · 범례 · 묶음의 한 줄이 폭 1280 · 1024 · 760 과 넓은 글꼴에서 넘치지 않고, 그래프의 구간의 글자는 그래프 안에 있다`, async ({ page }) => {
    await openRolling(page, 'autoscaleApi', language)
    await expect(blockNamed(page, api).getByText(words.rolling)).toBeVisible()
    await blockNamed(page, api).press('Enter')
    const card = page.getByRole('region', { name: words.card })
    const head = card.getByRole('button', { name: words.group, exact: true })
    await expect(head).toHaveAccessibleDescription(new RegExp(`^${words.rolling} · ${words.newVersion} \\d+/\\d+$`))
    const graph = card.getByRole('img', { name: /시간에 따른|over time/ })
    const word = graph.getByText(words.group, { exact: true })
    for (const open of [false, true]) {
      if (open) {
        await head.click()
        await card.getByRole('button', { name: words.cluster, exact: true }).click()
        await expect(card.getByText(new RegExp(`^${words.newVersion} \\d+/\\d+ · Ready \\d+/\\d+$`))).toBeVisible()
        await expect(card.locator('.cluster-legend').getByText(words.newVersion)).toBeVisible()
      }
      for (const width of [1280, 1024, 760]) {
        await page.setViewportSize({ width, height: 720 })
        for (const spacing of FONTS) {
          await page.evaluate((value) => document.documentElement.style.setProperty('letter-spacing', value), spacing)
          await page.clock.runFor(50)
          expect(await overflowsIn(page), `폭 ${width}, 글자 사이 ${spacing}, 묶음 ${open ? '폄' : '접음'}`).toEqual([])
          const [area, at] = [await boxOf(graph), await boxOf(word)]
          expect(at.x).toBeGreaterThanOrEqual(area.x)
          expect(at.x + at.width).toBeLessThanOrEqual(area.x + area.width + 0.5)
          expect(at.y).toBeGreaterThanOrEqual(area.y)
          expect(at.y + at.height).toBeLessThanOrEqual(area.y + area.height)
        }
      }
    }
  })

  test(`SPEC-024 AC-14 배포 중의 안쪽 화면(${language}): 새 버전의 상자에만 띠가 있고, 범례의 여섯 말이 폭 1280 · 1024 · 760 에서 카드 · 조각 · 단추와 겹치지 않는다`, async ({ page }) => {
    await openRolling(page, 'autoscaleApi', language)
    await enterButtonOf(page).click()
    await page.clock.runFor(1000)
    // 그림은 하나로 읽혀 안의 것에는 역할이 없다
    const banded = insideOf(page).locator('.inside-pod[data-new]')
    expect(await banded.count()).toBeGreaterThan(0)
    expect(await banded.count()).toBeLessThan(await insideOf(page).locator('.inside-pod').count())
    await expect(insideOf(page).locator('.inside-new')).toHaveCount(await banded.count())
    const legend = page.locator('.pod-legend')
    await expect(legend.getByText(words.newVersion)).toBeVisible()
    for (const width of [1280, 1024, 760]) {
      await page.setViewportSize({ width, height: 720 })
      for (const spacing of FONTS) {
        await page.evaluate((value) => document.documentElement.style.setProperty('letter-spacing', value), spacing)
        await page.clock.runFor(50)
        const area = await boxOf(legend)
        for (const part of ['.card', '.piece[data-place="palette"]', '.piece[data-place="controls"]', '.bar-legend']) {
          const { x, y, width: wide, height } = await boxOf(page.locator(part))
          expect(x >= area.x + area.width || x + wide <= area.x || y >= area.y + area.height || y + height <= area.y, `폭 ${width}, 글자 사이 ${spacing}: ${part}`).toBe(true)
        }
        for (const one of await legend.locator('> span').all()) {
          const at = await boxOf(one)
          expect(at.x + at.width).toBeLessThanOrEqual(area.x + area.width + 0.5)
        }
      }
    }
  })
}

test('SPEC-024 AC-24 키보드만으로 배포를 켜고 시작을 정해 돌리면 그 시각에 배포가 시작하고, 끝난 뒤 "지금 배포"를 눌러 한 번 더 한다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await page.clock.runFor(5000)
  await expect(noticeOf(page)).toBeEmpty()

  // 포인터를 쓰지 않는다. 블록에서 카드까지, 카드 안은 Tab 으로만 간다
  const tabTo = async (name: string, role: 'button' | 'switch' | 'textbox') => {
    const target = cardOf(page).getByRole(role, { name, exact: true })
    for (let count = 0; count < 80 && !(await target.evaluate((element) => element === document.activeElement)); count += 1) await page.keyboard.press('Tab')
    await expect(target).toBeFocused()
  }
  await blockNamed(page, 'API 서버').focus()
  await page.keyboard.press('Enter')
  await tabTo('배포', 'button')
  await page.keyboard.press('Enter')
  await tabTo('배포', 'switch')
  await page.keyboard.press('Space')
  await expect(cardOf(page).getByRole('switch', { name: '배포' })).toBeChecked()
  await tabTo('시작', 'textbox')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('3')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('timer', { name: '지난 시간' })).toHaveText(/^0:00/) // 처음부터 다시 돈다

  await page.clock.runFor(2000)
  await expect(blockNamed(page, 'API 서버').getByText('배포 중')).toHaveCount(0)
  await page.clock.runFor(2000)
  await expect(blockNamed(page, 'API 서버').getByText('배포 중')).toBeVisible()
  await expect(cardOf(page).getByText(/^새 버전 \d+\/16 · Ready \d+\/16$/)).toBeVisible()

  await tabTo('배포 중', 'button')
  await page.clock.runFor(200_000)
  await expect(cardOf(page).getByText(/^배포에 /)).toBeVisible()
  await expect(cardOf(page).getByRole('button', { name: '지금 배포' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.clock.runFor(100)
  await expect(cardOf(page).getByRole('button', { name: '배포 중' })).toBeFocused()
  await expect(cardOf(page).getByText(/^새 버전 \d+\/16 · Ready \d+\/16$/)).toBeVisible()
})

test('SPEC-024 AC-16 묶음을 펴면 "지금 배포"를 누른 순간에도 단추가 제자리에 있다', async ({ page }) => {
  await openRolling(page, 'autoscaleApi', 'ko')
  await blockNamed(page, 'API 서버').press('Enter')
  await openGroup(page, '배포')
  await page.getByRole('button', { name: '처음부터', exact: true }).click()
  const button = cardOf(page).getByRole('button', { name: /^(지금 배포|배포 중)$/ })
  await button.scrollIntoViewIfNeeded()
  const before = await boxOf(button)
  await button.click()
  await page.clock.runFor(100)
  await expect(button).toHaveText('배포 중')
  expect((await boxOf(button)).y).toBe(before.y)
})
