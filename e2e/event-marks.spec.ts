import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Architecture } from '../src/sim/architecture'
import { serializeArchitecture } from '../src/sim/format'
import { largeCluster, twoRegions } from '../src/test/architectures'
import { blockNamed, blocksOf, boxOf, cardBodyOf, cardOf, clusterHeadOf, elapsedSeconds, importFile, opened, openFromMenu, openGraph, openGroup, overviewOf } from './docPage'
import { expectSmooth, measureFrames } from './frameMeter'
import { ringArea } from './focusRing'
import { sidewaysScroll } from './overflow'

// SPEC-023 그래프의 표식과 마무리(#412) 가운데 실제 배치와 브라우저가 있어야 확인되는 것: 표식의 자리와 색, 뜨는 한 줄의 자리, 키보드, 누른 뒤 카드에 보이는 것,
// "자동 확장하는 API"를 끝까지 돌린 뒤의 차례, 노드 30 · 파드 300 의 프레임.
// 무엇이 모이고 무엇이 뜨는가는 src/graph/eventMarkData.test.ts 와 src/AppEventMarks.test.tsx

const INK = 'rgb(28, 30, 33)' // --color-ink
const DOWN = 'rgb(200, 30, 30)' // --color-down

const layerOf = (page: Page): Locator => page.getByRole('group', { name: /^(Events 의 시각|Events timeline)$/ })
const marksOf = (page: Page): Locator => layerOf(page).getByRole('button')
const rowsOf = (page: Page): Locator => cardOf(page).getByRole('list', { name: 'Events' }).getByRole('listitem')
const tipOf = (page: Page): Locator => page.getByRole('tooltip')

// 시계는 손으로 넘긴다
async function openStill(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await openFromMenu(page, '자동 확장하는 API')
}

// 16배로 real 밀리초 동안
async function runFast(page: Page, real: number): Promise<void> {
  await page.getByRole('radio', { name: /^16(배|×)$/ }).check()
  await page.clock.runFor(real)
}

// 두 리전의 API 서버가 저마다 거듭 는다
function growingRegions(): Architecture {
  const base = twoRegions()
  return {
    ...base,
    elements: base.elements.map((element) => {
      if (element.kind === 'source') return { ...element, settings: { ...element.settings, requestsPerSecond: 1500, shape: 'ramp' as const } }
      if (element.kind !== 'compute' || element.settings.autoscale === null) return element
      return { ...element, settings: { ...element.settings, count: 2, autoscale: { ...element.settings.autoscale, enabled: true, min: 2, max: 40 } } }
    }),
  }
}

// 표식의 세모가 그려진 네모. 가상 요소라 단추의 자리와 CSS 의 크기에서 구한다
async function triangleOf(mark: Locator) {
  const { x, y, width } = await boxOf(mark)
  const look = await mark.evaluate((button) => {
    const { width: w, height: h, backgroundColor } = getComputedStyle(button, '::before')
    return { w: Number.parseFloat(w), h: Number.parseFloat(h), color: backgroundColor }
  })
  return { left: x + width / 2 - look.w / 2, right: x + width / 2 + look.w / 2, top: y, bottom: y + look.h, color: look.color }
}

// 눈금의 글자가 그려진 높이(줄의 높이가 아니라 글자의 위 끝). 글자의 위 끝은 줄의 위에서 (줄 높이 - 숫자의 높이) / 2 쯤 아래다
const digitTopOf = (page: Page): Promise<number> =>
  overviewOf(page).locator('.graph-tick').first().evaluate((tick) => {
    const range = document.createRange()
    range.selectNodeContents(tick)
    const { top, height } = range.getBoundingClientRect()
    return top + (height - Number.parseFloat(getComputedStyle(tick).fontSize) * 0.73) / 2
  })

test('SPEC-023 AC-18 표식의 꼭짓점이 아래 칸의 바닥에 닿고 시각의 자리에 서며, 눈금 글자를 덮지 않는다. Warning 이 든 것은 무너짐의 색이다', async ({ page }) => {
  await openStill(page)
  await openGraph(page)
  await runFast(page, 10_500)
  await page.mouse.move(640, 100)
  const [graph, lane] = [await boxOf(overviewOf(page)), await boxOf(overviewOf(page).locator('[data-lane="response"]'))]
  const digits = await digitTopOf(page)
  expect(await marksOf(page).count()).toBeGreaterThanOrEqual(6)
  const colors = new Set<string>()
  for (const mark of await marksOf(page).all()) {
    const [, minutes, seconds] = /^(\d+):(\d+) — /.exec((await mark.getAttribute('aria-label')) ?? '') ?? []
    const shape = await triangleOf(mark)
    expect(Math.abs((shape.left + shape.right) / 2 - (graph.x + (graph.width * (Number(minutes) * 60 + Number(seconds))) / 300))).toBeLessThan(1)
    expect(Math.abs(shape.top - (lane.y + lane.height))).toBeLessThan(1)
    expect(shape.bottom).toBeLessThanOrEqual(digits)
    expect(shape.color).toBe(((await mark.getAttribute('data-warning')) ?? null) === null ? INK : DOWN)
    colors.add(shape.color)
  }
  expect(colors.size).toBe(2)
})

test('SPEC-023 AC-18 리전이 둘이면 표식이 두 줄로 서로도 눈금 글자와도 겹치지 않고, 판의 높이는 그대로다. 줄마다 제 표식이 눌린다', async ({ page }) => {
  await openStill(page)
  await openGraph(page)
  const sheet = page.getByRole('region', { name: '그래프', exact: true })
  const { height } = await boxOf(sheet)
  await importFile(page, { name: 'two.json', text: serializeArchitecture(growingRegions(), '두 리전') })
  await expect(page.locator('.cluster-frame')).toHaveCount(2)
  await runFast(page, 9_000)
  expect((await boxOf(sheet)).height).toBe(height)
  const same = [marksOf(page).filter({ has: page.locator('xpath=self::*[starts-with(@aria-label, "서울 1:00 ")]') }), marksOf(page).filter({ has: page.locator('xpath=self::*[starts-with(@aria-label, "버지니아 1:00 ")]') })]
  const [upper, lower] = [await triangleOf(same[0]), await triangleOf(same[1])]
  expect(Math.abs(upper.left - lower.left)).toBeLessThan(0.5)
  expect(upper.bottom).toBeLessThanOrEqual(lower.top)
  expect(lower.bottom).toBeLessThanOrEqual(await digitTopOf(page))
  for (const [{ left, right, top, bottom }, name] of [[upper, '서울'], [lower, '버지니아']] as const) {
    await page.mouse.click((left + right) / 2, (top + bottom) / 2)
    await expect(cardOf(page).getByRole('heading', { level: 2 })).toHaveText(`${name} · EKS 클러스터`)
  }
})

for (const language of ['ko', 'en'] as const) {
  test(`SPEC-023 AC-19 AC-21 (${language}) 폭 1280 · 1024 · 760 과 넓은 글꼴에서 뜨는 한 줄이 화면 안에 다 든다. 폭 760 의 긴 것만 두 줄까지 감긴다`, async ({ page }) => {
    await openStill(page)
    await openGraph(page)
    await importFile(page, { name: 'two.json', text: serializeArchitecture(growingRegions(), 'Two') })
    await expect(page.locator('.cluster-frame')).toHaveCount(2)
    if (language === 'en') await page.getByRole('button', { name: 'Switch to English' }).click()
    await runFast(page, 12_000)
    await expect(marksOf(page).first()).toHaveAccessibleName(language === 'en' ? /^Seoul 0:\d\d — / : /^서울 0:\d\d — /)
    for (const spacing of ['0', '0.01em', '0.06em']) {
      const style = await page.addStyleTag({ content: `:is(.sheet, .word-tip) { letter-spacing: ${spacing}; }` })
      for (const width of [1280, 1024, 760]) {
        const when = `폭 ${width}, 글자 사이 ${spacing}`
        await page.setViewportSize({ width, height: 720 })
        // 글자가 가장 긴 것과 양 끝
        const names = await marksOf(page).evaluateAll((all) => all.map((mark) => mark.getAttribute('aria-label') ?? ''))
        const longest = names.reduce((best, name, index) => (name.length > names[best].length ? index : best), 0)
        for (const index of [0, longest, names.length - 1]) {
          await marksOf(page).nth(index).focus()
          await expect(tipOf(page)).toHaveText(names[index])
          const tip = await boxOf(tipOf(page))
          expect(tip.x, when).toBeGreaterThanOrEqual(0)
          expect(tip.x + tip.width, when).toBeLessThanOrEqual(width)
          expect(tip.y + tip.height, when).toBeLessThanOrEqual(720)
          expect(tip.height, when).toBeLessThan(width === 760 ? 54 : 36)
        }
        expect(await sidewaysScroll(page), when).toBe(0)
      }
      await style.evaluate((element) => element.parentNode?.removeChild(element))
    }
  })
}

test('SPEC-023 AC-19 표식은 Tab 한 번에 들어가고 다음 Tab 에 벗어난다. ← → 로 옮기는 동안 링이 보이고 고른 블록은 움직이지 않는다', async ({ page }) => {
  await openStill(page)
  await openGraph(page)
  await runFast(page, 10_500)
  await blockNamed(page, 'API 서버').click()
  await page.mouse.move(700, 100) // 블록에 올려 뜬 정보를 닫는다
  await marksOf(page).first().focus()
  await page.keyboard.press('Shift+Tab')
  await expect(layerOf(page).locator(':focus')).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(marksOf(page).first()).toBeFocused()
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) await page.keyboard.press(key)
  await expect(marksOf(page).nth(1)).toBeFocused()
  await expect(tipOf(page)).toHaveText(/^1:30 — /)
  const { x, y, width, height } = await boxOf(marksOf(page).nth(1))
  const png = await page.screenshot({ clip: { x: x - 8, y: y - 8, width: width + 16, height: height + 16 } })
  expect((await ringArea(page, png.toString('base64'))).pixels).toBeGreaterThan(20)
  await expect(page.getByRole('button', { name: '되돌리기' })).toBeDisabled() // 옮긴 것이 없다
  await page.keyboard.press('Tab')
  await expect(layerOf(page).locator(':focus')).toHaveCount(0)
})

for (const inside of [false, true]) {
  test(`SPEC-023 AC-19 표식을 누르면 클러스터의 카드에서 Events 의 줄이 보이는 곳에 온다: ${inside ? '안쪽 화면' : '바깥'}`, async ({ page }) => {
    await openStill(page)
    await openGraph(page)
    await runFast(page, 10_500)
    if (inside) {
      await page.locator('.cluster-frame').getByRole('button', { name: '클러스터 안으로 들어가기' }).click()
      await page.clock.runFor(1000)
    }
    await marksOf(page).nth(1).click()
    await expect(rowsOf(page).first()).toBeInViewport({ ratio: 1 })
    const [row, body] = [await boxOf(rowsOf(page).nth(2)), await boxOf(cardBodyOf(page))]
    expect(row.y).toBeGreaterThanOrEqual(body.y)
    expect(row.y + row.height).toBeLessThanOrEqual(body.y + body.height)
  })
}

test('SPEC-023 AC-20 묶음의 머리의 단추가 알아보기 "Events"를 열고, 고른 항목이 목록에 보이며, 닫으면 포커스가 단추로 돌아온다. 머리의 글자와 겹치지 않는다', async ({ page }) => {
  await openStill(page)
  await runFast(page, 10_500)
  await blockNamed(page, 'API 서버').click()
  const button = cardOf(page).getByRole('button', { name: 'Events 알아보기', exact: true })
  const summary = cardOf(page).getByRole('button', { name: 'Events', exact: true }).locator('.panel-fold-summary')
  await button.scrollIntoViewIfNeeded()
  const text = await summary.evaluate((line) => {
    const range = document.createRange()
    range.selectNodeContents(line)
    return range.getBoundingClientRect().right
  })
  expect(text).toBeLessThanOrEqual((await boxOf(button)).x)
  await button.click()
  const dialog = page.getByRole('dialog', { name: '알아보기' })
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveText('Events')
  await expect(dialog.getByRole('button', { name: 'Events', exact: true }).and(dialog.locator('[aria-current]'))).toBeInViewport({ ratio: 0.99 })
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(button).toBeFocused()
})

test('SPEC-023 목록이나 표식에 포커스가 있는 채로 처음부터(R)를 눌러도 포커스가 문서로 떨어지지 않는다', async ({ page }) => {
  await openStill(page)
  await openGraph(page)
  await runFast(page, 10_500)
  await clusterHeadOf(page).click()
  await openGroup(page, 'Events')
  await rowsOf(page).nth(1).focus()
  await page.keyboard.press('r')
  await expect(cardOf(page).getByText('No events')).toBeVisible()
  await expect(cardOf(page).getByRole('button', { name: 'Events', exact: true })).toBeFocused()
  await page.clock.runFor(10_500)
  await marksOf(page).nth(1).focus()
  await page.keyboard.press('r')
  await expect(marksOf(page)).toHaveCount(0)
  await expect(layerOf(page)).toBeFocused()
})

test('SPEC-023 AC-22 "자동 확장하는 API"를 끝까지 돌린 뒤 클러스터의 Events 를 아래에서 위로 읽으면 올림 → 못 놓음 → 노드를 부름 → 노드가 뜸 → 놓임 → 뜸의 차례다', async ({ page }) => {
  await openStill(page)
  await runFast(page, 25_000)
  expect(await elapsedSeconds(page)).toBe(300)
  await clusterHeadOf(page).click()
  await openGroup(page, 'Events')
  await expect(cardOf(page).getByRole('button', { name: '앞의 것 더 보기' })).toHaveCount(0) // 처음부터 다 보인다
  const read = (await rowsOf(page).evaluateAll((rows) => rows.map((row) => [row.querySelector('.event-reason')?.textContent ?? '', row.querySelector('.event-object')?.textContent ?? '']))).reverse()
  const chain = ['SuccessfulRescale', 'FailedScheduling', 'Nominated', 'NodeReady', 'Scheduled', 'Started']
  let from = 0
  for (const reason of chain) {
    const at = read.findIndex(([name], index) => index >= from && name === reason)
    expect(at, `${reason} 이 앞의 것 뒤에 있다: ${read.map(([name]) => name).join(' → ')}`).toBeGreaterThanOrEqual(from)
    from = at + 1
  }
  // 한 파드로도 이어진다: 노드를 부르게 한 파드가 나중에 놓이고 뜬다
  const [, pod] = read.find(([reason]) => reason === 'Nominated') ?? []
  const own = read.filter(([, object]) => object === pod).map(([reason]) => reason)
  expect(own).toEqual(['FailedScheduling', 'Nominated', 'Scheduled', 'Started'])
})

// 노드 서른에 파드 300 이 놓이고 하나가 끝내 못 놓인다. 노드가 최대라 1초마다 NotTriggerScaleUp 이 되풀이되어, 목록과 표식이 쉬지 않고 바뀐다
function fullCluster(): Architecture {
  const base = largeCluster()
  return {
    ...base,
    regions: base.regions.map((region) => ({ ...region, cluster: { nodes: { ...region.cluster.nodes, method: 'clusterAutoscaler' as const, min: 30, max: 30, callInterval: 1 } } })),
    elements: base.elements.map((element) =>
      element.kind === 'compute' && element.settings.autoscale !== null && element.id === 'api' ? { ...element, settings: { ...element.settings, count: 211, autoscale: { ...element.settings.autoscale, enabled: true, min: 211, max: 211 } } } : element,
    ),
  }
}

test('SPEC-023 AC-23 노드 30 · 파드 300 을 16배로 돌리며 클러스터의 Events 와 그래프 판을 펴 둔 동안 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await importFile(page, { name: 'full.json', text: serializeArchitecture(fullCluster(), '가득 찬 클러스터') })
  await expect(blocksOf(page)).toHaveCount(4)
  await openGraph(page)
  await clusterHeadOf(page).click()
  await openGroup(page, 'Events')
  await page.getByRole('radio', { name: '16배' }).check()
  await expect.poll(() => elapsedSeconds(page), { timeout: 60_000 }).toBeGreaterThanOrEqual(60)
  await expect(cardOf(page).getByText(/^Deployment 2개 · 파드 30[01]$/)).toBeVisible()
  const before = await rowsOf(page).first().textContent()
  const count = await marksOf(page).count()
  const work = await measureFrames(page)
  expect(await rowsOf(page).first().textContent()).not.toBe(before) // 재는 동안 줄과 표식이 바뀌었다
  expect(await marksOf(page).count()).toBeGreaterThan(count)
  expect(await elapsedSeconds(page)).toBeLessThan(300)
  expectSmooth(work, 'Events 와 표식, 노드 30 · 파드 300')
})
