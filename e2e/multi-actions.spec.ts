import { expect, test, type Page } from '@playwright/test'
import { blockNamed, blocksOf, boxOf, canvasOf, exportFile, importFile, opened, type Box } from './docPage'

// SPEC-009 여럿을 골랐을 때(#187) 가운데 실제 배치·포인터·포커스가 있어야 확인되는 것: 같이 끌기와 서로의 자리 차이,
// 복제한 블록이 겹치지 않는지, 이어지는 키의 흐름. 지우기·복제의 규칙과 되돌리기는 src/AppMultiActions.test.tsx

type Point = { x: number; y: number }
type Spots = Record<string, Point>

const GRID = 20
const BLOCK_W = 116 // --block-w

function undoButton(page: Page) {
  return page.getByRole('button', { name: '되돌리기' })
}

// 블록마다의 자리(캔버스 좌표, 화면이 밀린 만큼은 그대로 들어 있다). 한 번에 읽어 그리는 사이에 어긋나지 않게 한다
async function spotsOf(page: Page): Promise<Spots> {
  const blocks = await blocksOf(page).evaluateAll(
    (elements, width) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect()
        const zoom = box.width / width
        return { name: (element.getAttribute('aria-label') ?? '').split(',')[0], x: Math.round(box.x / zoom), y: Math.round(box.y / zoom) }
      }),
    BLOCK_W,
  )
  return Object.fromEntries(blocks.map(({ name, x, y }) => [name, { x, y }]))
}

// before 에서 움직인 블록과 그 만큼
function shiftsBetween(before: Spots, after: Spots): Spots {
  const shifts = Object.entries(after).map(([name, { x, y }]): [string, Point] => [name, { x: x - before[name].x, y: y - before[name].y }])
  return Object.fromEntries(shifts.filter(([, { x, y }]) => Math.abs(x) > 1 || Math.abs(y) > 1))
}

async function pick(page: Page, ...names: string[]): Promise<void> {
  for (const [index, name] of names.entries()) await blockNamed(page, name).click({ modifiers: index === 0 ? [] : ['Shift'] })
  await expect(page.getByRole('heading', { name: `요소 ${names.length}개` })).toBeVisible()
}

async function zoomOf(page: Page): Promise<number> {
  return (await boxOf(blockNamed(page, '사용자'))).width / BLOCK_W
}

// 블록을 캔버스 좌표로 by 만큼 끈다(놓지는 않는다)
async function grab(page: Page, name: string, by: Point): Promise<void> {
  const [box, zoom] = [await boxOf(blockNamed(page, name)), await zoomOf(page)]
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + by.x * zoom, at.y + by.y * zoom, { steps: 8 })
}

function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await opened(page)
})

test.describe('SPEC-009 여럿을 골랐을 때 — 같이 끌기', () => {
  test('AC-15 고른 블록 하나를 끌면 고른 것이 모두 같은 만큼 움직이고, 끌기마다 되돌리기 한 번에 모두 돌아온다', async ({ page }) => {
    await pick(page, 'API 서버', '큐', 'DB')
    const before = await spotsOf(page)

    await grab(page, '큐', { x: 43, y: 61 })
    const by = { x: 40, y: 60 }
    // 끄는 동안에도 같이 움직인다
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': by, 큐: by, DB: by })
    await page.mouse.up()

    await expect(page.getByRole('heading', { name: '요소 3개' })).toBeVisible()
    expect(shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': by, 큐: by, DB: by })
    // 이어서 한 번 더 끈 것은 다른 단계다
    await grab(page, '큐', { x: 0, y: -41 })
    await page.mouse.up()
    const twice = { x: 40, y: 20 }
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': twice, 큐: twice, DB: twice })
    await undoButton(page).click()
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': by, 큐: by, DB: by })
    await undoButton(page).click()
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({})
    await expect(undoButton(page)).toBeDisabled()
  })

  test('AC-15 격자에 맞지 않는 요소가 섞여 있으면 끄는 블록이 격자에 맞고 서로의 자리 차이는 그대로다', async ({ page }) => {
    const file = await exportFile(page)
    const saved: { elements: Array<{ name: string; x: number; y: number }> } = JSON.parse(file.text)
    const elements = saved.elements.map((element) => (element.name === 'API 서버' ? { ...element, x: element.x + 7, y: element.y + 5 } : element))
    await importFile(page, { name: '어긋난 자리.json', text: JSON.stringify({ ...saved, elements }) })
    await expect(page.getByRole('banner').getByRole('button', { name: '큐로 나눈 비동기 작업' })).toBeVisible()
    await opened(page)
    // 목록에서 앞에 있는 API 서버가 아니라 끄는 큐가 기준이다
    await pick(page, 'API 서버', '큐')
    const before = await spotsOf(page)
    expect(before['API 서버'].x - before['큐'].x).toBe(7)

    await grab(page, '큐', { x: 41, y: 41 })
    await page.mouse.up()

    await expect.poll(async () => Object.keys(shiftsBetween(before, await spotsOf(page))).sort()).toEqual(['API 서버', '큐'])
    const { 'API 서버': api, 큐: queue } = shiftsBetween(before, await spotsOf(page))
    expect(api).toEqual(queue)
    expect([Math.abs(queue.x % GRID), Math.abs(queue.y % GRID)]).toEqual([0, 0])
  })

  test('여럿을 고른 채 고르지 않은 블록을 끌면 그 하나만 골라지고 그것만 움직인다', async ({ page }) => {
    await pick(page, 'API 서버', '큐')
    const before = await spotsOf(page)

    await grab(page, 'DB', { x: 0, y: 61 })
    await page.mouse.up()

    await expect(page.getByRole('textbox', { name: '이름' })).toHaveValue('DB')
    expect(shiftsBetween(before, await spotsOf(page))).toEqual({ DB: { x: 0, y: 60 } })
  })

  test('캔버스 밖에서 놓아도 한 단계로 끝난다', async ({ page }) => {
    await pick(page, 'API 서버', '큐')
    const palette = await boxOf(page.getByRole('group', { name: '요소 놓기' }))
    const file = await exportFile(page)
    await grab(page, '큐', { x: 0, y: 40 })
    await page.mouse.move(palette.x + 10, palette.y + 100, { steps: 4 })
    await page.mouse.up()

    await undoButton(page).click()

    await expect(undoButton(page)).toBeDisabled()
    expect((await exportFile(page)).text).toBe(file.text)
  })
})

test.describe('SPEC-009 여럿을 골랐을 때 — 복제', () => {
  test('AC-18·AC-19 복제한 블록이 어떤 블록과도 겹치지 않고, 포커스가 옮겨 와 화살표로 이어서 옮긴다', async ({ page }) => {
    await pick(page, 'API 서버', '큐')
    await page.keyboard.press('ControlOrMeta+d')

    await expect(blockNamed(page, 'API 서버 2')).toBeFocused()
    await expect.poll(() => blocksOf(page).count()).toBe(10)
    const boxes = await Promise.all((await blocksOf(page).all()).map(boxOf))
    for (const [index, box] of boxes.entries()) for (const other of boxes.slice(index + 1)) expect(overlap(box, other)).toBe(false)
    await expect(canvasOf(page).getByRole('img', { name: '넣기: API 서버 2에서 큐 2까지' })).toHaveCount(1)

    const before = await spotsOf(page)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    const by = { x: 40, y: 0 }
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버 2': by, '큐 2': by })
  })

  test('AC-14·AC-17 패널의 "복제"로 생긴 것을 Delete 로 지우고 되돌린다', async ({ page }) => {
    await pick(page, 'API 서버', '큐')
    await page.getByRole('button', { name: '복제' }).click()
    await expect.poll(() => blocksOf(page).count()).toBe(10)

    await page.keyboard.press('Delete')
    await expect.poll(() => blocksOf(page).count()).toBe(8)
    await expect(blockNamed(page, 'API 서버 2')).toHaveCount(0)
    await undoButton(page).click()
    await expect.poll(() => blocksOf(page).count()).toBe(10)
  })
})
