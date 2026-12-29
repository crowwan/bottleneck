import { expect, test, type Locator, type Page } from '@playwright/test'
import { createConnection, type Architecture, type SimElement } from '../src/sim/architecture'
import { exampleById } from '../src/sim/examples'
import { serializeArchitecture } from '../src/sim/format'
import { largeCluster } from '../src/test/architectures'
import { blockNamed, blocksOf, boxOf, cardOf, elapsedSeconds, importFile, opened, openFromMenu, openGroup } from './docPage'
import { openEnglishExample } from './englishPage'
import { expectSmooth, measureFrames } from './frameMeter'
import { overflowsIn, sidewaysScroll } from './overflow'

// SPEC-023 카드의 Events(#411) 가운데 실제 배치와 브라우저가 있어야 확인되는 것: 말줄임과 넘침, 뜬 것의 자리, 키보드로 들어가 옮기기와 스크롤, 줄이 가득한 동안의 프레임.
// 어느 카드에 어느 줄이 있는가와 줄의 글자는 src/AppEvents.test.tsx, 고른 뒤의 글자 세기는 e2e/type-count.spec.ts

type Language = 'ko' | 'en'
const NAMES = { ko: { api: 'API 서버', fast: '16배', enter: '클러스터 안으로 들어가기', node: /^노드 2 /, nodes: '노드' }, en: { api: 'API server', fast: '16×', enter: 'Enter cluster', node: /^Node 2 /, nodes: 'Nodes' } } as const

const card = (page: Page): Locator => page.locator('.card')
const head = (page: Page): Locator => card(page).getByRole('button', { name: 'Events', exact: true })
const rows = (page: Page): Locator => card(page).getByRole('list', { name: 'Events' }).getByRole('listitem')
const tip = (page: Page): Locator => page.getByRole('tooltip')

// "자동 확장하는 API"를 노드가 둘 뜬 뒤(2:4x)까지. 시계는 손으로 넘긴다
async function openRun(page: Page, language: Language): Promise<void> {
  if (language === 'en') {
    await openEnglishExample(page, exampleById('autoscaleApi', 'en'))
  } else {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.clock.install({ time: '2026-01-01T00:00:00' })
    await page.goto('/')
    await opened(page)
    await page.clock.pauseAt('2026-01-01T00:10:00')
    await openFromMenu(page, '자동 확장하는 API')
  }
  await page.getByRole('radio', { name: NAMES[language].fast }).check()
  await page.clock.runFor(10_500)
}

const isInside = (inner: { x: number; y: number; width: number; height: number }, width: number, height: number): boolean => inner.x >= 0 && inner.y >= 0 && inner.x + inner.width <= width && inner.y + inner.height <= height

for (const language of ['ko', 'en'] as const) {
  test(`SPEC-023 AC-11 AC-13 AC-21 (${language}) 폭 1280 · 1024 · 760 과 넓은 글꼴에서 묶음의 이름과 접힌 한 줄은 다 보이고, 편 목록과 뜬 것이 넘치지 않는다`, async ({ page }) => {
    test.setTimeout(60_000)
    await openRun(page, language)
    await blockNamed(page, NAMES[language].api).click()
    await expect(head(page)).toHaveAccessibleDescription(/^\d+ · Warning \d+$/)
    for (const spacing of ['0', '0.01em', '0.06em']) {
      const style = await page.addStyleTag({ content: `:is(.card, .word-tip) { letter-spacing: ${spacing}; }` })
      for (const width of [1280, 1024, 760]) {
        const when = `폭 ${width}, 글자 사이 ${spacing}`
        await page.setViewportSize({ width, height: 720 })
        await head(page).scrollIntoViewIfNeeded()
        const summary = head(page).locator('.panel-fold-summary')
        expect(await summary.evaluate((line) => line.scrollWidth - line.clientWidth), when).toBe(0)
        await head(page).click()
        await page.mouse.move(700, 5)
        // 카드의 다른 묶음은 저마다의 테스트가 본다
        expect((await overflowsIn(page)).filter(({ inside, text }) => /event|tip/.test(inside) || text.includes('Events')), when).toEqual([])
        expect(await sidewaysScroll(page), when).toBe(0)
        for (const row of [rows(page).first(), rows(page).filter({ hasText: 'FailedScheduling' }).first(), rows(page).last()]) {
          // 시각 · 횟수는 줄지 않고, 말줄임된 것은 뜬 것에 전체가 있다
          await scrollTo(row)
          await row.hover()
          await expect(tip(page)).toHaveCount(1)
          await expect(tip(page)).toContainText((await row.locator('.event-message').textContent()) ?? '없음')
          await expect(tip(page)).toContainText((await row.locator('.event-reason').textContent()) ?? '없음')
          await expect(tip(page)).toContainText((await row.locator('.event-object').textContent()) ?? '없음')
          expect(isInside(await boxOf(tip(page)), width, 720), when).toBe(true)
          for (const whole of await row.locator('.event-time, .event-times').all()) expect(await whole.evaluate((part) => part.scrollWidth - part.clientWidth), when).toBeLessThanOrEqual(0)
        }
        await page.mouse.move(700, 5)
        await expect(tip(page)).toHaveCount(0)
        await head(page).click()
      }
      await style.evaluate((element) => element.parentNode?.removeChild(element))
    }
  })

  test(`SPEC-023 AC-14 AC-16 (${language}) 안쪽 화면의 노드의 카드에 이름 한 줄이 넘치지 않게 있고, 키보드로 Events 에 들어가 ↑ ↓ 로 옮기면 줄이 보이는 곳에 오며 풀이가 뜬다`, async ({ page }) => {
    await openRun(page, language)
    const names = NAMES[language]
    await page.locator('.cluster-frame').getByRole('button', { name: names.enter }).click()
    await page.clock.runFor(1000)
    await openGroupNamed(page, names.nodes)
    await card(page).getByRole('list', { name: names.nodes }).getByRole('button', { name: names.node }).click()
    const name = card(page).getByText('ip-10-0-2-12.ap-northeast-2.compute.internal', { exact: true })
    await expect(name).toBeVisible()
    expect((await boxOf(name)).height).toBeLessThan(24)
    expect((await overflowsIn(page)).filter(({ inside }) => /node-name/.test(inside))).toEqual([])

    await card(page).locator('.panel-button').first().click() // 클러스터의 카드로
    await expect(rows(page)).toHaveCount(0)
    await head(page).focus()
    await page.keyboard.press('Enter')
    const count = await rows(page).count()
    expect(count).toBeGreaterThan(10)
    await page.keyboard.press('Tab') // 머리의 알아보기 단추
    await page.keyboard.press('Tab')
    await expect(rows(page).first()).toBeFocused()
    for (let index = 1; index < count; index += 1) {
      await page.keyboard.press('ArrowDown')
      const row = rows(page).nth(index)
      await expect(row).toBeFocused()
      await expect(row).toBeInViewport({ ratio: 0.95 }) // 카드의 몸은 소수 픽셀까지 밀리지 않는다
      await expect(tip(page)).toContainText((await row.locator('.event-message').textContent()) ?? '없음')
      const [shown, beside] = [await boxOf(tip(page)), await boxOf(row)]
      expect(isInside(shown, 1280, 720)).toBe(true)
      expect(shown.x).toBeGreaterThanOrEqual(beside.x + beside.width) // 줄을 덮지 않고 카드의 밖에
    }
    // 다음 Tab 은 목록을 벗어난다
    await page.keyboard.press('Tab')
    await expect(rows(page).and(page.locator(':focus'))).toHaveCount(0)
    await expect(tip(page)).toHaveCount(0)
  })
}

// 카드를 그 줄까지 민다. 밀리면 포인터로 뜬 것이 닫히므로, 스크롤의 알림이 지나간 뒤에 올린다
function scrollTo(row: Locator): Promise<void> {
  return row.evaluate(
    (element) =>
      new Promise<void>((resolve) => {
        const body = element.closest('.card-body')
        const before = body?.scrollTop
        body?.addEventListener('scroll', () => resolve(), { once: true })
        element.scrollIntoView({ block: 'nearest' })
        if (body?.scrollTop === before) resolve()
      }),
  )
}

test('SPEC-023 AC-14 고른 Deployment 의 Events 에서 ↑ ↓ 로 옮기는 동안 캔버스의 그 블록은 움직이지 않는다', async ({ page }) => {
  await openRun(page, 'ko')
  await blockNamed(page, 'API 서버').click()
  await openGroupNamed(page, 'Events')
  await page.keyboard.press('Tab') // 머리의 알아보기 단추
  await page.keyboard.press('Tab')
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp']) await page.keyboard.press(key)
  await expect(rows(page).nth(1)).toBeFocused()
  await expect(page.getByRole('button', { name: '되돌리기' })).toBeDisabled() // 옮긴 것이 없다
})

async function openGroupNamed(page: Page, title: string): Promise<void> {
  const group = card(page).getByRole('button', { name: title, exact: true })
  if ((await group.getAttribute('aria-expanded')) === 'false') await group.click()
}

// 노드 서른에 Deployment 다섯. 트래픽이 계단으로 올라 파드가 거듭 늘어, 노드마다의 Scheduled 로 마지막 계단(3:00)까지 200줄이 찬다.
// 마지막 계단에서는 노드가 최대라 기다리는 파드 때문에 1초마다 NotTriggerScaleUp 이 되풀이된다: 재는 동안 네댓 프레임마다 목록이 바뀐다
function noisyCluster(): Architecture {
  const base = largeCluster()
  const [worker] = base.elements.filter(({ id }) => id === 'worker')
  const more = [1, 2, 3].map((index): SimElement => ({ ...worker, id: `more${index}`, name: `More ${index}`, y: 180 * (index + 1) }))
  const elements = [...base.elements, ...more].map(
    (element): SimElement =>
      element.kind === 'compute' && element.settings.autoscale !== null
        ? { ...element, settings: { ...element.settings, count: 1, autoscale: { ...element.settings.autoscale, enabled: true, min: 1, max: 100, interval: 2, startupTime: 1, readyTime: 0, scaleDownWait: 0, terminationTime: 1 } } }
        : element.kind === 'source'
          ? { ...element, settings: { ...element.settings, shape: 'step' } }
          : element,
  )
  const calls = base.connections.filter(({ to }) => to !== 'api' && to !== 'worker')
  const connections = [...calls, ...['api', 'worker', ...more.map(({ id }) => id)].map((id) => ({ ...createConnection(`c-${id}`, 'alb', id), share: 0.2 }))]
  const regions = base.regions.map((region) => ({ ...region, cluster: { nodes: { ...region.cluster.nodes, method: 'clusterAutoscaler' as const, min: 30, max: 30, callInterval: 1 } } }))
  return { ...base, regions, elements, connections }
}

test('SPEC-023 줄이 200 까지 쌓인 클러스터의 Events 를 다 편 채 16배로 도는 동안 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await importFile(page, { name: 'noisy.json', text: serializeArchitecture(noisyCluster(), '줄이 많은 클러스터') })
  await expect(blocksOf(page)).toHaveCount(7)
  await page.locator('.cluster-frame-head, .cluster-frame').getByRole('button', { name: /^EKS 클러스터/ }).click()
  await page.getByRole('radio', { name: '16배' }).check()
  await expect.poll(() => elapsedSeconds(page), { timeout: 60_000 }).toBeGreaterThanOrEqual(180)
  await expect(head(page)).toHaveAccessibleDescription(/^200 · /)
  await openGroup(page, 'Events')
  const older = cardOf(page).getByRole('button', { name: '앞의 것 더 보기' })
  while (await older.isVisible()) await older.click()
  await expect(rows(page)).toHaveCount(200)
  const before = await rows(page).first().textContent()
  const work = await measureFrames(page)
  expect(await rows(page).first().textContent()).not.toBe(before) // 재는 동안 줄이 바뀌었다
  await expect(rows(page)).toHaveCount(200)
  expectSmooth(work, 'Events 200줄')
})
