import { expect, test, type Page } from '@playwright/test'
import { BLANK_ARCHITECTURE } from '../src/sim/examples'
import { serializeArchitecture } from '../src/sim/format'
import { createElement } from '../src/sim/products'
import { blockNamed, blocksOf, boxOf, canvasOf, expectInView, exportFile, importFile, openBlank, opened, paletteButton, shownBlocksOf, type Box } from './docPage'

// SPEC-009 여럿을 골랐을 때(#187) 가운데 실제 배치·포인터·포커스가 있어야 확인되는 것: 같이 끌기와 서로의 자리 차이,
// 복제한 블록이 겹치지 않는지와 화면이 따라가는지, 네모로 고른 뒤의 화살표, 이어지는 키의 흐름. 지우기·복제의 규칙과 되돌리기는 src/AppMultiActions.test.tsx

type Point = { x: number; y: number }
type Spots = Record<string, Point>

const GRID = 20
const BLOCK_W = 116 // --block-w

function undoButton(page: Page) {
  return page.getByRole('button', { name: '되돌리기' })
}

// 블록마다의 자리(캔버스 좌표, 화면이 밀린 만큼은 그대로 들어 있다). 한 번에 읽어 그리는 사이에 어긋나지 않게 한다
async function spotsOf(page: Page): Promise<Spots> {
  const blocks = await (await shownBlocksOf(page)).evaluateAll(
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

// 카드(왼쪽 304)에 가려지지 않는 블록들로 고른다. 하나를 고르면 카드가 떠서 그 밑의 블록은 이어서 누를 수 없다
async function pick(page: Page, ...names: string[]): Promise<void> {
  for (const [index, name] of names.entries()) await blockNamed(page, name).click({ modifiers: index === 0 ? [] : ['Shift'] })
  await expect(page.getByRole('heading', { name: `요소 ${names.length}개` })).toBeVisible()
}

async function zoomOf(page: Page): Promise<number> {
  return (await boxOf((await shownBlocksOf(page)).first())).width / BLOCK_W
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
    await pick(page, 'API 서버', '작업 처리', 'DB')
    const before = await spotsOf(page)

    await grab(page, '작업 처리', { x: 43, y: -61 }) // 틀이 어긋나지 않는 위쪽으로(SPEC-016)
    const by = { x: 40, y: -60 }
    // 끄는 동안에도 같이 움직인다
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': by, '작업 처리': by, DB: by })
    await page.mouse.up()

    await expect(page.getByRole('heading', { name: '요소 3개' })).toBeVisible()
    expect(shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': by, '작업 처리': by, DB: by })
    // 이어서 한 번 더 끈 것은 다른 단계다
    await grab(page, '작업 처리', { x: 0, y: 41 })
    await page.mouse.up()
    const twice = { x: 40, y: -20 }
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': twice, '작업 처리': twice, DB: twice })
    await undoButton(page).click()
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': by, '작업 처리': by, DB: by })
    await undoButton(page).click()
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({})
    await expect(undoButton(page)).toBeDisabled()
  })

  test('AC-15 격자에 맞지 않는 요소가 섞여 있으면 끄는 블록이 격자에 맞고 서로의 자리 차이는 그대로다', async ({ page }) => {
    // 틀에 맞추느라 옮겨지는 일이 끼지 않게 Deployment 둘만 둔다
    const elements = [createElement('eks', { id: 'api', name: 'API 서버', x: 7, y: 5 }), createElement('eks', { id: 'worker', name: '작업 처리', x: 200, y: 180 })]
    await importFile(page, { name: '격자 밖.json', text: serializeArchitecture({ ...BLANK_ARCHITECTURE, elements }, '격자 밖') })
    await expect(blocksOf(page)).toHaveCount(2)
    // 목록에서 앞에 있는 API 서버가 아니라 끄는 작업 처리가 기준이다
    await pick(page, 'API 서버', '작업 처리')
    const before = await spotsOf(page)
    expect(before['API 서버'].x - before['작업 처리'].x).toBe(7 - 200)

    await grab(page, '작업 처리', { x: 0, y: 41 })
    await page.mouse.up()

    await expect.poll(async () => Object.keys(shiftsBetween(before, await spotsOf(page))).sort()).toEqual(['API 서버', '작업 처리'])
    const { 'API 서버': api, '작업 처리': lead } = shiftsBetween(before, await spotsOf(page))
    expect(api).toEqual(lead)
    expect([Math.abs(lead.x % GRID), Math.abs(lead.y % GRID)]).toEqual([0, 0])
  })

  test('여럿을 고른 채 고르지 않은 블록을 끌면 그 하나만 골라지고 그것만 움직인다', async ({ page }) => {
    await pick(page, 'API 서버', '작업 처리')
    const before = await spotsOf(page)

    await grab(page, 'DB', { x: 0, y: -61 })
    await page.mouse.up()

    await expect(page.getByRole('textbox', { name: '이름' })).toHaveValue('DB')
    expect(shiftsBetween(before, await spotsOf(page))).toEqual({ DB: { x: 0, y: -60 } })
  })

  test('끄는 중에 Esc 로 고른 것을 풀어도 끝까지 같이 움직이고 한 단계다', async ({ page }) => {
    await pick(page, 'API 서버', '작업 처리')
    const before = await spotsOf(page)
    // 위로 끈다: 아래로 끌면 아랫줄의 블록이 캔버스 끝에 가까워 화면이 저절로 밀린다(처음 자리가 클러스터 틀까지 맞춘다, SPEC-010)
    await grab(page, '작업 처리', { x: 0, y: -41 })
    const half = { x: 0, y: -40 }
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': half, '작업 처리': half })
    await page.keyboard.press('Escape')
    const now = await boxOf(blockNamed(page, '작업 처리'))
    await page.mouse.move(now.x + now.width / 2, now.y + now.height / 2 - 41 * (await zoomOf(page)), { steps: 4 })
    await page.mouse.up()
    const by = { x: 0, y: -80 }
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버': by, '작업 처리': by })

    await undoButton(page).click()

    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({})
    await expect(undoButton(page)).toBeDisabled()
  })

  test('캔버스 밖에서 놓아도 한 단계로 끝난다', async ({ page }) => {
    await pick(page, '캐시', 'DB')
    const palette = await boxOf(page.getByRole('group', { name: '요소 놓기' }))
    const file = await exportFile(page)
    await grab(page, 'DB', { x: 0, y: 40 })
    await page.mouse.move(palette.x + 10, palette.y + 100, { steps: 4 })
    await page.mouse.up()

    await undoButton(page).click()

    await expect(undoButton(page)).toBeDisabled()
    expect((await exportFile(page)).text).toBe(file.text)
  })
})

test.describe('SPEC-009 여럿을 골랐을 때 — 누르기·네모와 이어지는 옮기기', () => {
  test('Shift 를 누른 채 고르지 않은 블록을 끌면 그 블록만 움직이고 고른 것은 그대로다', async ({ page }) => {
    await pick(page, 'API 서버', '작업 처리')
    const before = await spotsOf(page)

    await page.keyboard.down('Shift')
    await grab(page, 'DB', { x: 0, y: -61 })
    await page.mouse.up()
    await page.keyboard.up('Shift')

    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ DB: { x: 0, y: -60 } })
    await expect(page.getByRole('heading', { name: '요소 2개' })).toBeVisible()
    await expect(blockNamed(page, 'DB')).not.toHaveAccessibleName(/, 고름$/)
  })

  test('AC-37 네모로 고른 직후(포커스는 캔버스)와 블록 밖에서 모두 고른 뒤에 화살표가 고른 것을 옮긴다. 되돌리기는 하나씩이다', async ({ page }) => {
    const user = await boxOf(blockNamed(page, '사용자'))
    const alb = await boxOf(blockNamed(page, 'ALB'))
    const before = await spotsOf(page)
    await page.keyboard.down('Shift')
    await page.mouse.move(user.x - 10, user.y - 40)
    await page.mouse.down()
    await page.mouse.move(alb.x + alb.width / 2, alb.y + alb.height / 2, { steps: 6 })
    await page.mouse.up()
    // Shift 를 아직 누른 채로도 된다
    await expect(page.getByRole('heading', { name: '요소 2개' })).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.up('Shift')
    await page.keyboard.press('ArrowDown')
    const by = { x: 0, y: 40 }
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 사용자: by, ALB: by })

    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('ArrowDown')
    await expect.poll(async () => Object.keys(shiftsBetween(before, await spotsOf(page))).length).toBe(8)
    await undoButton(page).click()
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 사용자: by, ALB: by })
    await undoButton(page).click()
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({})
    await expect(undoButton(page)).toBeDisabled()
  })
})

test.describe('SPEC-009 여럿을 골랐을 때 — 복제한 것을 화면이 따라간다', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  const DUPLICATES: ReadonlyArray<[string, (page: Page) => Promise<void>]> = [
    ['⌘D', (page) => page.keyboard.press('ControlOrMeta+d')],
    ['패널의 "복제"', (page) => page.getByRole('button', { name: '복제', exact: true }).click()],
  ]
  for (const [how, duplicate] of DUPLICATES) {
    test(`AC-39 ${how} 로 복제한 것이 화면 밖이면 확대는 그대로 두고 보이게 밀린다`, async ({ page }) => {
      // 화면 가운데와 그 아래에 놓은 둘. 복제한 것은 겹치지 않을 때까지 오른쪽 아래로 가 화면 밖이다
      await openBlank(page)
      for (const name of ['EKS', 'EKS 2']) {
        await paletteButton(page, '컴퓨트').click()
        await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
      }
      await page.keyboard.press('ControlOrMeta+a')
      const before = await boxOf(blockNamed(page, 'EKS'))

      await duplicate(page)

      await expect.poll(() => blocksOf(page).count()).toBe(4)
      await expectInView(page, ['EKS 3', 'EKS 4'])
      const after = await boxOf(blockNamed(page, 'EKS'))
      expect(after.width).toBeCloseTo(before.width, 3)
      // 밀리지 않았다면 복제한 것은 캔버스 아래로 나가 있다
      expect(after.y).toBeLessThan(before.y)
    })
  }

  test('AC-39 복제한 것이 이미 다 보이면 화면이 움직이지 않는다', async ({ page }) => {
    // 멀리서 본다
    const canvas = await boxOf(canvasOf(page))
    await page.mouse.move(canvas.x + canvas.width / 2, 100)
    await page.mouse.wheel(0, 600)
    await expect.poll(() => zoomOf(page)).toBeLessThan(0.6)
    await pick(page, 'API 서버', '작업 처리')
    const before = await boxOf(blockNamed(page, 'API 서버'))

    await page.keyboard.press('ControlOrMeta+d')

    await expect(blockNamed(page, 'API 서버 2')).toBeFocused()
    await expectInView(page, ['API 서버 2', '작업 처리 2'])
    expect(await boxOf(blockNamed(page, 'API 서버'))).toEqual(before)
  })

  test('AC-39 복제한 묶음이 보이는 곳보다 크면 묶음이 다 들어오게 맞춘다', async ({ page }) => {
    const canvas = await boxOf(canvasOf(page))
    await page.mouse.move(canvas.x + canvas.width / 2, 100)
    await page.mouse.wheel(0, -300)
    await expect.poll(() => zoomOf(page)).toBeGreaterThan(1.1)
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('ControlOrMeta+d')

    await expect.poll(() => blocksOf(page).count()).toBe(16)
    await expectInView(page, ['사용자 2', 'ALB 2', 'API 서버 2', '캐시 2', 'DB 2', '큐 2', '작업 처리 2', '외부 AI API 2'])
    expect(await zoomOf(page)).toBeLessThanOrEqual(1)
  })
})

test.describe('SPEC-009 여럿을 골랐을 때 — 복제', () => {
  test('AC-18·AC-19 복제한 블록이 어떤 블록과도 겹치지 않고, 포커스가 옮겨 와 화살표로 이어서 옮긴다', async ({ page }) => {
    await pick(page, 'API 서버', '캐시')
    await page.keyboard.press('ControlOrMeta+d')

    await expect(blockNamed(page, 'API 서버 2')).toBeFocused()
    await expect.poll(() => blocksOf(page).count()).toBe(10)
    const boxes = await Promise.all((await (await shownBlocksOf(page)).all()).map(boxOf))
    for (const [index, box] of boxes.entries()) for (const other of boxes.slice(index + 1)) expect(overlap(box, other)).toBe(false)
    await expect(canvasOf(page).getByRole('img', { name: '호출: API 서버 2에서 캐시 2까지' })).toHaveCount(1)

    const before = await spotsOf(page)
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    const by = { x: 0, y: -40 }
    await expect.poll(async () => shiftsBetween(before, await spotsOf(page))).toEqual({ 'API 서버 2': by, '캐시 2': by })
  })

  test('AC-14·AC-17 패널의 "복제"로 생긴 것을 Delete 로 지우고 되돌린다', async ({ page }) => {
    await pick(page, 'API 서버', '작업 처리')
    await page.getByRole('button', { name: '복제', exact: true }).click()
    await expect.poll(() => blocksOf(page).count()).toBe(10)

    await page.keyboard.press('Delete')
    await expect.poll(() => blocksOf(page).count()).toBe(8)
    await expect(blockNamed(page, 'API 서버 2')).toHaveCount(0)
    await undoButton(page).click()
    await expect.poll(() => blocksOf(page).count()).toBe(10)
  })
})
