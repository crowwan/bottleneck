import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Architecture, RoutingPolicy } from '../src/sim/architecture'
import { serializeArchitecture } from '../src/sim/format'
import { regionOutage, routedRegions } from '../src/test/architectures'
import { blockNamed, boxOf, canvasOf, cardBodyOf, cardOf, importFile, nameButtonOf, opened, openFromMenu, openGraph, overviewOf } from './docPage'
import { expectSmooth, measureFrames } from './frameMeter'
import { countText, FRAMES } from './typeCount'

// SPEC-020 리전 장애 보기(#370) 가운데 실제 색 · 굵기 · 배치가 있어야 확인되는 것: 틀과 블록과 나가는 선의 모양, 그래프의 자리와 뜨는 한 줄, 글자의 상한, 프레임.
// 장애를 걸고 고치는 칸과 글자는 src/AppOutage.test.tsx

const NAME = '장애'
const DOWN = 'rgb(200, 30, 30)' // --color-down

// 시계를 멈춰 두고 손으로 넘긴다: 늘 같은 시각에서 본다
async function open(page: Page, architecture: Architecture): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await importFile(page, { name: 'outage.json', text: serializeArchitecture(architecture, NAME) })
  await expect(nameButtonOf(page)).toHaveAccessibleName(NAME)
  await page.mouse.move(640, 650)
  await page.clock.runFor(10_000) // 알림 한 줄이 사라진 뒤
}

// 계산의 시각이 그 분:초를 지날 때까지 16배로 돌린다
async function runTo(page: Page, seconds: number): Promise<void> {
  await page.getByRole('radio', { name: '16배' }).check()
  await expect(async () => {
    const [, minutes, rest] = /(\d+):(\d+)/.exec((await page.getByRole('timer', { name: '지난 시간' }).textContent()) ?? '') ?? []
    const left = seconds - (Number(minutes) * 60 + Number(rest))
    if (left > 0) await page.clock.runFor(Math.max(50, Math.floor((left * 1000) / 16)))
    expect(left).toBeLessThanOrEqual(0)
  }).toPass({ timeout: 20_000, intervals: [0] })
}

// Route 53 에서 나가는 두 선의 이름이 같다. 아키텍처의 차례(서울, 버지니아)다
const outgoingAt = (page: Page, index: number): Locator => canvasOf(page).getByRole('img', { name: /^호출: Route 53에서 ALB까지/ }).nth(index).getByTestId('connection')
// 굵기의 전환은 손으로 넘기는 시계를 따르지 않아 끝나기를 기다린다
const lookOf = (line: Locator) => line.evaluate(async (path) => {
  await Promise.all(path.getAnimations().map(({ finished }) => finished))
  const { stroke, strokeWidth, strokeDasharray } = getComputedStyle(path)
  return { stroke, width: Number.parseFloat(strokeWidth), dashed: strokeDasharray !== 'none' }
})
// 틀의 선은 역할이 없는 그림이라 이름표를 감싼 네모에서 찾는다
const frameLineOf = (page: Page, name: RegExp): Locator => canvasOf(page).getByRole('button', { name }).locator('..').locator('.diagram-frame-line rect')
const strokeOf = (line: Locator): Promise<string> => line.evaluate((rect) => getComputedStyle(rect).stroke)
const apiAt = (page: Page, index: number): Locator => canvasOf(page).getByRole('group', { name: /^API 서버,/ }).nth(index)

async function countWithout(page: Page): Promise<{ pieces: number; bold: number; frames: string[] }> {
  const { pieces } = await countText(page)
  const counted = pieces.filter(({ region }) => region !== FRAMES)
  const [count, bold] = [counted.length, counted.filter((piece) => piece.bold).length]
  test.info().annotations.push({ type: '글자 조각 · 굵은 글씨', description: `${count} · ${bold}` })
  return { pieces: count, bold, frames: pieces.filter(({ region }) => region === FRAMES).map(({ text }) => text) }
}

test.describe('SPEC-020 리전 장애 — 보기', () => {
  test('AC-12 장애 동안 그 리전의 틀만 무너짐의 색이고 안의 블록이 흐려지며 막대가 빈다. 이름표는 그대로 읽힌다', async ({ page }) => {
    await open(page, regionOutage())
    await runTo(page, 50)
    expect(await strokeOf(frameLineOf(page, /^리전 ap-northeast-2/))).not.toBe(DOWN)
    await runTo(page, 70)
    await expect(canvasOf(page).getByRole('button', { name: '리전 ap-northeast-2 · 서울 · 장애', exact: true })).toBeVisible()
    expect(await strokeOf(frameLineOf(page, /^리전 ap-northeast-2/))).toBe(DOWN)
    expect(await strokeOf(frameLineOf(page, /^리전 us-east-1/))).not.toBe(DOWN)

    const opacities = (block: Locator) => block.evaluate((element) => [...element.children].map((part) => Number(getComputedStyle(part).opacity)))
    const [seoul, virginia] = [await opacities(apiAt(page, 0)), await opacities(apiAt(page, 1))]
    expect(seoul).toEqual([0.4, 0.4, 0.4, 1]) // 그림 · 막대 · 숫자 · 이름표
    expect(new Set(virginia)).toEqual(new Set([1]))
    await expect(apiAt(page, 0).locator('[data-testid="gauge-cell"][data-on="true"]')).toHaveCount(0)
  })

  test('AC-13 나가는 선이 판정 전에는 평소의 굵기로 빨갛고, 넘어가는 동안 가늘어지며, 넘어간 뒤에는 가는 점선이다. 남은 리전으로 가는 선은 굵어진다', async ({ page }) => {
    await open(page, regionOutage())
    await runTo(page, 50)
    const usual = await lookOf(outgoingAt(page, 0))
    expect(usual.stroke).not.toBe(DOWN)
    const others = await lookOf(outgoingAt(page, 1))

    await runTo(page, 70)
    expect(await lookOf(outgoingAt(page, 0))).toEqual({ ...usual, stroke: DOWN })
    await runTo(page, 180)
    const moving = await lookOf(outgoingAt(page, 0))
    expect(moving).toMatchObject({ stroke: DOWN, dashed: false })
    expect(moving.width).toBeLessThan(usual.width)
    await runTo(page, 220)
    expect(await lookOf(outgoingAt(page, 0))).toMatchObject({ width: 1.5, dashed: true })
    expect((await lookOf(outgoingAt(page, 1))).width).toBeGreaterThan(others.width)
  })

  test('AC-13 나가는 선에 올리면 어느 리전으로 가는지와 왜 실패하는지가 뜬다', async ({ page }) => {
    await open(page, regionOutage())
    await runTo(page, 70)
    const { x, y, width, height } = await boxOf(outgoingAt(page, 0))
    await page.mouse.move(x + width / 2, y + height / 2)
    const tip = page.getByRole('tooltip')
    for (const text of ['호출 · 서울', '리전 장애 — 가서 모두 실패한다', '한국 사용자 초당 300']) await expect(tip.getByText(text, { exact: true })).toBeVisible()
  })

  test('AC-14 그래프에 구간이 깔리고 세로선에 올리거나 Tab 으로 가면 이름과 시각이 뜬다. 장애가 없는 문서에는 Tab 이 머물 곳이 늘지 않는다', async ({ page }) => {
    await open(page, regionOutage())
    await openGraph(page)
    await runTo(page, 10)
    const graph = await boxOf(overviewOf(page))
    const judged = page.getByRole('button', { name: /^판정 2:30/ })
    const line = await boxOf(judged)
    expect(Math.abs(line.x + line.width / 2 - (graph.x + graph.width / 2))).toBeLessThan(1) // 5:00 의 가운데
    await page.mouse.move(line.x + line.width / 2, line.y + line.height / 2)
    await expect(page.getByRole('tooltip')).toHaveText('판정 2:30 — 상태 확인이 3번 실패')
    await page.mouse.move(640, 300)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await judged.focus()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('tooltip')).toHaveText('다 넘어감 3:30 — DNS 캐시가 모두 끝남')

    await importFile(page, { name: 'plain.json', text: serializeArchitecture(routedRegions(), '평소') })
    await expect(nameButtonOf(page)).toHaveAccessibleName('평소')
    await expect(overviewOf(page)).toBeVisible()
    await expect(page.getByRole('group', { name: '장애의 시각' })).toHaveCount(0)
  })

  for (const policy of ['latency', 'weighted', 'failover'] as const satisfies readonly RoutingPolicy[]) {
    test(`AC-15 Route 53 의 카드의 건강함이 줄 안에 들고, 고른 뒤의 상한(95 · 16)을 지킨다: ${policy}`, async ({ page }) => {
      await open(page, regionOutage(policy))
      await blockNamed(page, 'Route 53').click()
      await page.mouse.move(640, 650)
      for (const [seconds, text] of [[70, /확인 중 0\/3$/], [170, /건강하지 않음$/]] as const) {
        await runTo(page, seconds)
        const row = cardOf(page).getByRole('list', { name: '리전마다 가는 양' }).getByRole('listitem').first()
        await expect(row.getByText(text)).toBeVisible()
        expect(await row.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
        expect(await cardBodyOf(page).evaluate((body) => [body.scrollHeight - body.clientHeight, body.scrollWidth - body.clientWidth])).toEqual([0, 0])
        const { pieces, bold } = await countWithout(page)
        expect(pieces).toBeLessThanOrEqual(95)
        expect(bold).toBeLessThanOrEqual(16)
      }
    })
  }

  test('AC-1 AC-16 리전의 카드가 장애를 걸고 돌린 뒤에도 스크롤 없이 들고 고른 뒤의 상한을 지킨다. 틀의 글자는 늘지 않는다', async ({ page }) => {
    await open(page, regionOutage('latency', { start: 60, length: 120 }))
    const { frames } = await countWithout(page)
    await canvasOf(page).getByRole('button', { name: /^리전 ap-northeast-2/ }).click()
    await page.mouse.move(640, 650)
    await runTo(page, 120)
    await expect(cardOf(page).getByText(/^이 장애로 실패한 요청 약 \d+,\d00건$/)).toBeVisible()
    expect(await cardBodyOf(page).evaluate((body) => [body.scrollHeight - body.clientHeight, body.scrollWidth - body.clientWidth])).toEqual([0, 0])
    const count = await countWithout(page)
    expect(count.pieces).toBeLessThanOrEqual(95)
    expect(count.bold).toBeLessThanOrEqual(16)
    expect(count.frames).toHaveLength(frames.length)
  })

  test('장애를 건 두 리전의 문서를 그래프를 편 채 16배로 돌리는 동안 프레임이 16.7ms 를 지킨다', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await importFile(page, { name: 'outage.json', text: serializeArchitecture(regionOutage('latency', { start: 5, length: null }), NAME) })
    await expect(nameButtonOf(page)).toHaveAccessibleName(NAME)
    await openGraph(page)
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(canvasOf(page).getByRole('button', { name: /· 장애$/ })).toBeVisible()
    expectSmooth(await measureFrames(page), '장애 중 16배')
  })
})

test.describe('SPEC-020 리전 장애 — 예시 아홉째와 알아보기', () => {
  const EXAMPLE = '리전 하나가 죽는 서비스'

  async function openExample(page: Page): Promise<void> {
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await openFromMenu(page, EXAMPLE)
    await expect(nameButtonOf(page)).toHaveAccessibleName(EXAMPLE)
  }

  test('AC-18 Route 53 의 묶음 "상태 확인"과 리전의 스위치 "장애" 곁의 단추가 그 글을 열고, 고른 항목이 목록에 보이며, 닫으면 포커스가 누른 단추로 돌아온다', async ({ page }) => {
    await openExample(page)
    const expectOpens = async (entry: string): Promise<void> => {
      const button = cardOf(page).getByRole('button', { name: `${entry} 알아보기`, exact: true })
      await button.click()
      const dialog = page.getByRole('dialog', { name: '알아보기' })
      await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(entry)
      await expect(dialog.getByRole('button', { name: entry, exact: true }).and(dialog.locator('[aria-current]'))).toBeInViewport({ ratio: 0.99 }) // 스크롤된 자리가 1px 아래로 어긋난다
      await page.keyboard.press('Escape')
      await expect(page.locator('dialog')).toHaveCount(0)
      await expect(button).toBeFocused()
    }
    await blockNamed(page, 'Route 53').click()
    await expectOpens('상태 확인')
    await canvasOf(page).getByRole('button', { name: /^리전 ap-northeast-2/ }).click()
    await expectOpens('넘어가기')
  })

  test('AC-19 예시 아홉째를 16배로 돌리는 동안 프레임이 16.7ms 를 지킨다: 장애가 시작한 뒤와, 이어서 버지니아가 받는 동안', async ({ page }) => {
    await openExample(page)
    await page.getByRole('radio', { name: '16배' }).check()
    await expect(canvasOf(page).getByRole('button', { name: /· 장애$/ })).toBeVisible()
    expectSmooth(await measureFrames(page), '장애가 시작한 뒤')
    await expect(page.getByRole('timer', { name: '지난 시간' })).toHaveText(/^[23]:/) // 아직 끝나지 않았다
    expectSmooth(await measureFrames(page), '버지니아가 받는 동안')
  })
})
