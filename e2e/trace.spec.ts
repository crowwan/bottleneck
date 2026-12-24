import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, cardOf, elapsedSeconds, importFile, opened, openFromMenu, paletteButton, type Box } from './docPage'
import { FRAME_MS, measureFrames } from './frameMeter'
import { countText } from './typeCount'

// SPEC-015 바꾼 흔적의 실제 자리와 6초, 길의 전체 흐름(AC-27), 큰 구성의 프레임(AC-28).
// 흔적은 6초 뒤에 사라지므로 시계를 멈춰 두고 손으로 넘긴다. 무엇이 흔적을 남기는지는 src/AppTrace.test.tsx
// 점선 테두리와 빨간 줄은 역할도 글자도 없는 그림이라 클래스로 찾는다(PLAYBOOK "요소 찾기"의 예외)

const TO_DB = '호출: API 서버에서 DB까지'
const CACHE_TO_DB = '호출: ElastiCache에서 DB까지'

const connectionNamed = (page: Page, name: string): Locator => canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
const outlinesOf = (page: Page): Locator => canvasOf(page).locator('.connection-trace')
const labelsOf = (page: Page): Locator => canvasOf(page).getByRole('img', { name: /^초당 [\d.,]+ → [\d.,]+$/ })
const ticksOf = (page: Page): Locator => canvasOf(page).getByRole('img', { name: /^바꾸기 전 / })
const stripsOf = (page: Page): Locator => canvasOf(page).locator('.overflow-strip')

// 시계를 멈추고 "API 서버 + DB"를 초당 perSecond 로 seconds 초 돌린다
async function openApiDb(page: Page, perSecond: number, seconds: number, size = { width: 1280, height: 720 }): Promise<void> {
  await page.setViewportSize(size)
  await page.clock.install({ time: '2026-01-01T00:00:00' })
  await page.goto('/')
  await opened(page)
  await page.clock.pauseAt('2026-01-01T00:10:00')
  await openFromMenu(page, 'API 서버 + DB')
  await expect(blocksOf(page)).toHaveCount(4)
  await setTraffic(page, perSecond)
  await page.clock.runFor(seconds * 1000)
}

async function setTraffic(page: Page, perSecond: number): Promise<void> {
  const field = page.getByLabel('사용자 초당 요청 수')
  await field.fill(String(perSecond))
  await field.press('Enter')
}

async function pointOnLine(page: Page, name: string): Promise<{ x: number; y: number }> {
  return connectionNamed(page, name).getByTestId('connection').evaluate((line) => {
    if (!(line instanceof SVGPathElement)) throw new Error('선이 아니다')
    const matrix = line.getScreenCTM()
    if (matrix === null) throw new Error('화면에 그려지지 않았다')
    const { x, y } = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(matrix)
    return { x, y }
  })
}

// 놓기 조각에서 캐시를 끌어 API 서버 → DB 에 끼운다
async function dragCacheIn(page: Page): Promise<void> {
  const to = await pointOnLine(page, TO_DB)
  const { x, y, width, height } = await boxOf(paletteButton(page, '캐시'))
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await page.mouse.up()
  await expect(connectionNamed(page, CACHE_TO_DB)).toHaveCount(1)
  await expect(cardOf(page)).toBeVisible()
}

async function pickConnection(page: Page, name: string): Promise<void> {
  const { x, y } = await pointOnLine(page, name)
  await page.mouse.click(x, y)
  await expect(cardOf(page)).toBeVisible()
}

// 그림이 지나는 네모(선의 굵기와 화살촉은 뺀다), 화면의 px
async function edgesOf(path: Locator): Promise<Box> {
  return path.evaluate((shape) => {
    if (!(shape instanceof SVGGraphicsElement)) throw new Error('그림이 아니다')
    const { x, y, width, height } = shape.getBBox()
    const matrix = shape.getScreenCTM()
    if (matrix === null) throw new Error('화면에 그려지지 않았다')
    const corner = new DOMPoint(x, y).matrixTransform(matrix)
    return { x: corner.x, y: corner.y, width: width * matrix.a, height: height * matrix.d }
  })
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

test.describe('SPEC-015 바꾼 흔적', () => {
  test('AC-19 · AC-21 · AC-22 끼워 넣으면 DB 로 가는 길에 전의 굵기와 "초당 500 → 150", 막대에 전의 자리가 남고 6초 뒤에 사라진다', async ({ page }) => {
    await openApiDb(page, 500, 4)

    await dragCacheIn(page)

    await expect(labelsOf(page)).toHaveAccessibleName('초당 500 → 150')
    await expect(outlinesOf(page)).toHaveCount(1)
    await expect(blockNamed(page, 'DB').getByRole('img', { name: '바꾸기 전 100%' })).toHaveCount(1)
    // 이름표는 어느 블록에도 가리지 않고, 막대의 눈금은 막대보다 위아래로 길다
    const label = await boxOf(labelsOf(page))
    for (const name of ['API 서버', 'ElastiCache', 'DB']) expect(overlaps(label, await boxOf(blockNamed(page, name))), name).toBe(false)
    const [tick, gauge] = [await boxOf(ticksOf(page).last()), await boxOf(blockNamed(page, 'DB').locator('.gauge'))]
    expect(tick.y).toBeLessThan(gauge.y)
    expect(tick.y + tick.height).toBeGreaterThan(gauge.y + gauge.height)
    // 글자가 읽히는 만큼만 는다: 이름표 하나에 글자 덩어리 하나
    const during = (await countText(page)).pieces.length

    await page.clock.runFor(5900)
    await expect(outlinesOf(page)).toHaveCount(1)
    await page.clock.runFor(200)
    await expect(outlinesOf(page)).toHaveCount(0)
    await expect(labelsOf(page)).toHaveCount(0)
    await expect(ticksOf(page)).toHaveCount(0)
    test.info().annotations.push({ type: '글자 조각(흔적이 떠 있는 동안)', description: String(during) })
  })

  test('AC-20 연결을 지우면 테두리가 있던 길의 몸통 자리에 남는다', async ({ page }) => {
    await openApiDb(page, 200, 2)
    const line = await edgesOf(connectionNamed(page, TO_DB).getByTestId('connection'))
    await pickConnection(page, TO_DB)

    await page.keyboard.press('Delete')

    await expect(connectionNamed(page, TO_DB)).toHaveCount(0)
    await expect(outlinesOf(page)).toHaveCount(1)
    const outline = await edgesOf(outlinesOf(page))
    expect(outline.x).toBeCloseTo(line.x, 0)
    expect(outline.x + outline.width).toBeLessThan(line.x + line.width)
    expect(outline.y + outline.height / 2).toBeCloseTo(line.y + line.height / 2, 0)
    await expect(labelsOf(page)).toHaveCount(0)
    await expect(outlinesOf(page)).toHaveCSS('stroke-dasharray', '4px, 3px')
    await expect(outlinesOf(page)).toHaveCSS('fill', 'none')
  })

  test('넘침의 빨간 줄은 흔적 위에 그려지고, 두 이름표는 겹치지 않는다', async ({ page }) => {
    await openApiDb(page, 500, 4)
    await dragCacheIn(page)
    await page.getByRole('button', { name: '되돌리기' }).click()
    await page.clock.runFor(3000)

    await expect(labelsOf(page)).toHaveAccessibleName('초당 150 → 500')
    const overflow = canvasOf(page).getByRole('img', { name: '초당 500 · 한도 400' })
    await expect(overflow).toHaveCount(1)
    expect(overlaps(await boxOf(labelsOf(page)), await boxOf(overflow))).toBe(false)
    const above = await canvasOf(page).evaluate((canvas) => {
      const [trace, strip] = [canvas.querySelector('.connection-trace'), canvas.querySelector('.overflow-strip')]
      return trace !== null && strip !== null && (trace.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    })
    expect(above).toBe(true)
  })

  test('폭 760 미만으로 좁혀도 떠 있던 흔적은 그대로 있다', async ({ page }) => {
    await openApiDb(page, 200, 2)
    await dragCacheIn(page)
    await page.setViewportSize({ width: 390, height: 844 })

    await expect(page.getByRole('group', { name: '요소 놓기' })).toHaveCount(0)
    await expect(labelsOf(page)).toHaveAccessibleName('초당 200 → 60')
    await expect(outlinesOf(page)).toHaveCount(1)
  })
})

test.describe('SPEC-015 길 — 전체', () => {
  test('AC-27 넘침을 보고 캐시를 끼우면 DB 로 가는 길이 가늘어지고 넘침이 사라진 것이 흔적과 함께 보이고, 되돌리면 처음과 같다', async ({ page }) => {
    const widthOf = (name: string) => connectionNamed(page, name).getByTestId('connection').evaluate((line) => Number.parseFloat(getComputedStyle(line).strokeWidth))
    const names = () => canvasOf(page).getByRole('img', { name: /^호출: / }).evaluateAll((lines) => lines.map((line) => line.getAttribute('aria-label')))
    await openApiDb(page, 200, 2)
    await expect(stripsOf(page)).toHaveCount(0)
    const before = await names()

    await setTraffic(page, 800)
    await page.clock.runFor(4000)
    await expect(stripsOf(page)).toHaveCount(1)
    await expect(canvasOf(page).getByRole('img', { name: '초당 800 · 한도 400' })).toHaveCount(1)
    await expect.poll(() => widthOf(TO_DB)).toBe(10.5)
    const blocksBefore = await Promise.all(['API 서버', 'DB'].map((name) => boxOf(blockNamed(page, name))))

    await dragCacheIn(page)
    await page.clock.runFor(4000)

    await expect(labelsOf(page)).toHaveAccessibleName('초당 800 → 240')
    await expect(outlinesOf(page)).toHaveCount(1)
    await expect(stripsOf(page)).toHaveCount(0)
    await expect.poll(() => widthOf(CACHE_TO_DB)).toBe(6.6)

    await page.getByRole('button', { name: '되돌리기' }).click()
    await expect(labelsOf(page)).toHaveAccessibleName('초당 240 → 800')
    await page.clock.runFor(6100)

    await expect(labelsOf(page)).toHaveCount(0)
    await expect(outlinesOf(page)).toHaveCount(0)
    expect(await names()).toEqual(before)
    await expect(stripsOf(page)).toHaveCount(1)
    await expect.poll(() => widthOf(TO_DB)).toBe(10.5)
    expect(await Promise.all(['API 서버', 'DB'].map((name) => boxOf(blockNamed(page, name))))).toEqual(blocksBefore)
  })

  test('AC-28 요소 30개의 구성을 16배로 돌리며 길의 굵기와 흔적이 떠 있는 동안 한 프레임의 일이 16.7ms 안이다', async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto('/')
    await opened(page)
    await importFile(page, { name: 'thirty-elements.json', text: await readFile('docs/qa/thirty-elements.json', 'utf8') })
    await expect(blocksOf(page)).toHaveCount(30)
    await page.getByRole('radio', { name: '16배' }).check()
    // 맨 앞의 연결을 지웠다 되돌리면 모든 길에 흔적이 뜬다
    await pickConnection(page, '호출: 사용자에서 ALB까지')
    await page.keyboard.press('Delete')
    await page.getByRole('button', { name: '되돌리기' }).click()
    await expect(labelsOf(page)).toHaveCount(3)
    test.info().annotations.push({ type: '흔적이 뜬 길', description: String(await outlinesOf(page).count()) })

    const work = await measureFrames(page)
    test.info().annotations.push({ type: '프레임', description: JSON.stringify(work) })
    const elapsed = await elapsedSeconds(page)
    expect(elapsed).toBeGreaterThan(30)
    expect(elapsed).toBeLessThan(300)
    expect(work.cpu, JSON.stringify(work)).toBeLessThan(FRAME_MS)
  })
})
