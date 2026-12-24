import { expect, test, type Locator, type Page } from '@playwright/test'
import { emptyFloorPoint, expectInView, innerAreaOf, openBlank, opened, paletteButton } from './docPage'

// SPEC-003 "놓으면서 잇는 ＋" 가운데 실제 배치·포커스가 있어야 확인되는 것: ＋ 의 자리(오른쪽 아래 모서리)와 붙는 자리가
// 겹치지 않는지, 누르면 판이 뜨고 잇기가 시작되지 않는지, 확대를 따라가는지, 탭 순서(블록 → ＋), 판의 키보드, 잇는 중 숨김.
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 단언을 다시 해 보는 toPass·expect.poll 류만 쓴다

const ELEMENT_COUNT = 8
const BLOCK_W = 116 // --block-w
const PLUS_SIZE = 24 // --plus-size
const RING_OFFSET = 3 // --select-ring-offset
const COLUMN = 200 // ＋ 로 놓는 오른쪽 한 칸
const ROW = 180 // 차 있으면 내려가는 한 줄

type Box = { x: number; y: number; width: number; height: number }
type Point = { x: number; y: number }

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

function plusOf(page: Page): Locator {
  return canvasOf(page).getByRole('button', { name: '이어 놓기' })
}

function pickerOf(page: Page): Locator {
  return page.getByRole('group', { name: '이어 놓을 종류' })
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

function xy(point: Point): [number, number] {
  return [point.x, point.y]
}

async function zoomOf(page: Page): Promise<number> {
  return (await boxOf(blockNamed(page, '사용자'))).width / BLOCK_W
}

// 처음 자리 놓기(요소를 잰 뒤 한 번)가 끝날 때까지: 블록이 다 보이고 자리가 더 바뀌지 않는다
async function settled(page: Page): Promise<void> {
  await expect(canvasOf(page).getByRole('group')).toHaveCount(ELEMENT_COUNT)
  await opened(page)
  let previous = await boxOf(blockNamed(page, 'DB'))
  await expect(async () => {
    const now = await boxOf(blockNamed(page, 'DB'))
    const same = now.x === previous.x && now.y === previous.y && now.width === previous.width
    previous = now
    expect(same).toBe(true)
  }).toPass()
}

// 그 점에서 맨 위에 있는 것이 ＋ 판 상자(plus-menu) 안인가. 겹쳐 잘못 눌리는지는 브라우저가 고르는 맨 위의 것으로 본다
async function plusMenuAt(page: Page, point: Point): Promise<boolean> {
  return page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.plus-menu') != null, point)
}

// 붙는 자리는 장식(aria-hidden)이라 역할이 없어 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
function connectPointsOf(page: Page, name: string): Locator {
  return blockNamed(page, name).locator('xpath=..').getByTestId('connect-point')
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await settled(page)
})

test.describe('SPEC-003 놓고 잇기 — 놓으면서 잇는 ＋', () => {
  test('AC-13 고른 블록의 ＋ 는 오른쪽 아래 모서리(고른 링의 모서리)에 있고, 붙는 자리와 겹쳐 잘못 눌리지 않는다', async ({ page }) => {
    await blockNamed(page, '캐시').click()
    await expect(plusOf(page)).toBeVisible()
    const zoom = await zoomOf(page)
    const block = await boxOf(blockNamed(page, '캐시'))
    const plus = centerOf(await boxOf(plusOf(page)))

    expect(plus.x).toBeCloseTo(block.x + block.width + RING_OFFSET * zoom, 0)
    expect(plus.y).toBeCloseTo(block.y + block.height + RING_OFFSET * zoom, 0)
    expect(await plusMenuAt(page, plus)).toBe(true)
    // 붙는 자리 네 곳의 가운데에서는 ＋ 가 잡히지 않는다
    for (const point of await connectPointsOf(page, '캐시').all()) {
      expect(await plusMenuAt(page, centerOf(await boxOf(point)))).toBe(false)
    }
  })

  test('AC-13 ＋ 를 누르면 잇기가 시작되지 않고 이을 수 있는 종류만 담은 판이 뜬다(API 서버: DB 가 있고 발생원은 없다)', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()

    await plusOf(page).click()

    await expect(pickerOf(page)).toBeVisible()
    await expect(pickerOf(page).getByRole('button')).toHaveText(['로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API'])
    await expect(canvasOf(page).getByTestId('connecting-line')).toHaveCount(0)
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/, 고름$/)
  })

  test('AC-13 종류를 고르면 오른쪽 한 칸에 새 요소가 연결과 함께 생겨 고른 상태가 된다. 자리가 차 있으면 아래 줄로 내려간다. 화면 밖이면 확대는 그대로 두고 화면이 따라간다', async ({
    page,
  }) => {
    // 컴퓨트끼리는 모두 클러스터 안이라 틀에 맞추느라 옮겨지지 않는다(SPEC-016)
    await openBlank(page)
    await paletteButton(page, '컴퓨트').click()
    const first = await boxOf(blockNamed(page, 'EKS'))
    for (const [index, name] of ['EKS 2', 'EKS 3', 'EKS 4'].entries()) {
      await blockNamed(page, 'EKS').click()
      await plusOf(page).click()
      await pickerOf(page).getByRole('button', { name: '컴퓨트' }).click()

      await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
      await expect(connectionNamed(page, `호출: EKS에서 ${name}까지`)).toHaveCount(1)
      await expect(pickerOf(page)).toHaveCount(0)
      await expectInView(page, [name])
      const [from, placed] = [await boxOf(blockNamed(page, 'EKS')), await boxOf(blockNamed(page, name))]
      expect(placed.x).toBeCloseTo(from.x + COLUMN, 0)
      expect(placed.y).toBeCloseTo(from.y + ROW * index, 0)
    }
    // 화면이 따라간 만큼 앞 요소가 위로 갔고, 확대는 그대로다
    const moved = await boxOf(blockNamed(page, 'EKS'))
    expect(moved.y).toBeLessThan(first.y)
    expect(moved.width).toBeCloseTo(first.width, 3)
  })

  test('AC-14 DB·외부 API 를 고르면 ＋ 가 없다', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    await expect(blockNamed(page, 'DB')).toHaveAccessibleName(/, 고름$/)
    await expect(plusOf(page)).toHaveCount(0)

    await blockNamed(page, '외부 AI API').click()
    await expect(blockNamed(page, '외부 AI API')).toHaveAccessibleName(/, 고름$/)
    await expect(plusOf(page)).toHaveCount(0)
  })

  test('키보드: 고른 블록에서 탭으로 ＋ 에 가고, Enter 로 판을 열어 화살표·Enter 로 고르면 포커스가 새 블록으로 간다', async ({ page }) => {
    await blockNamed(page, '사용자').focus()
    await page.keyboard.press('Enter')
    await expect(blockNamed(page, '사용자')).toHaveAccessibleName(/, 고름$/)

    await page.keyboard.press('Tab')
    await expect(plusOf(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(pickerOf(page).getByRole('button', { name: '로드 밸런서' })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(pickerOf(page).getByRole('button', { name: '컴퓨트' })).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(blockNamed(page, 'EKS')).toHaveAccessibleName(/, 고름$/)
    await expect(connectionNamed(page, '호출: 사용자에서 EKS까지')).toHaveCount(1)
    await expect(blockNamed(page, 'EKS')).toBeFocused()
    // 이은 다음 걸음부터 새 연결로 양이 흐른다(점)
    await expect.poll(() => connectionNamed(page, '호출: 사용자에서 EKS까지').locator('.connection-dots circle').count()).toBeGreaterThan(0)
    // 새 블록에서 다시 탭으로 ＋ 에 간다(이어 누르면 한 줄)
    await page.keyboard.press('Tab')
    await expect(plusOf(page)).toBeFocused()
  })

  test('키보드로 이어 고르다 새 요소가 화면 밖에 놓이면 화면이 따라간다', async ({ page }) => {
    await openBlank(page)
    await paletteButton(page, '컴퓨트').click()
    const before = await boxOf(blockNamed(page, 'EKS'))
    await blockNamed(page, 'EKS').focus()

    // 판의 첫 종류는 로드 밸런서, 둘째가 컴퓨트
    for (const name of ['EKS 2', 'EKS 3', 'EKS 4', 'EKS 5']) {
      await page.keyboard.press('Tab')
      await expect(plusOf(page)).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(pickerOf(page).getByRole('button', { name: '로드 밸런서' })).toBeFocused()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Enter')
      await expect(blockNamed(page, name)).toBeFocused()
      await expectInView(page, [name])
    }

    const after = await boxOf(blockNamed(page, 'EKS'))
    expect(after.x).toBeLessThan(before.x)
    expect(after.width).toBeCloseTo(before.width, 3)
  })

  test('판의 Esc 는 판만 닫고 고른 것은 그대로이며 포커스가 ＋ 로 돌아온다. 빈 곳을 누르면 판이 닫힌다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await plusOf(page).click()
    await expect(pickerOf(page)).toBeVisible()

    await page.keyboard.press('Escape')

    await expect(pickerOf(page)).toHaveCount(0)
    await expect(plusOf(page)).toBeFocused()
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/, 고름$/)

    await plusOf(page).click()
    await expect(pickerOf(page)).toBeVisible()
    const floor = await emptyFloorPoint(page)
    await page.mouse.click(floor.x, floor.y)
    await expect(pickerOf(page)).toHaveCount(0)
  })

  test('잇는 중에는 ＋ 가 숨고, 그만두면 다시 보인다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await expect(plusOf(page)).toBeVisible()
    const right = await boxOf(connectPointsOf(page, 'API 서버').nth(1))
    await page.mouse.move(...xy(centerOf(right)))
    await page.mouse.down()
    await page.mouse.move(right.x + 40, right.y + 40, { steps: 4 })

    await expect(canvasOf(page).getByTestId('connecting-line')).toHaveCount(1)
    await expect(plusOf(page)).toHaveCount(0)

    // Esc 는 잇기만 그만두고 고른 것은 그대로라 ＋ 가 다시 보인다
    await page.keyboard.press('Escape')
    await expect(plusOf(page)).toBeVisible()
    await page.mouse.up()
  })

  test('AC-13 보이는 곳(안쪽 영역)의 오른쪽·아래 끝 가까이에서는 판이 넘치는 축만 뒤집혀 그 안에 다 보이고 종류를 누를 수 있다(#64)', async ({
    page,
  }) => {
    // 작업 처리의 오른쪽 아래가 안쪽 영역(SPEC-014)의 오른쪽 아래에서 40px 안쪽에 오게 빈 바닥을 끌어 캔버스를 민다
    const canvas = innerAreaOf(page)
    const worker = await boxOf(blockNamed(page, '작업 처리'))
    const by = { x: canvas.x + canvas.width - 40 - (worker.x + worker.width), y: canvas.y + canvas.height - 40 - (worker.y + worker.height) }
    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y)
    await page.mouse.down()
    await page.mouse.move(floor.x + by.x, floor.y + by.y, { steps: 10 })
    await page.mouse.up()
    // 끌기는 정수 픽셀로 옮겨져 1px 안쪽에서 어긋날 수 있다
    await expect.poll(async () => Math.abs((await boxOf(blockNamed(page, '작업 처리'))).x - (worker.x + by.x))).toBeLessThan(2)
    await blockNamed(page, '작업 처리').click()

    await plusOf(page).click()

    const picker = await boxOf(pickerOf(page))
    const plus = await boxOf(plusOf(page))
    expect(picker.x).toBeGreaterThanOrEqual(canvas.x)
    expect(picker.y).toBeGreaterThanOrEqual(canvas.y)
    expect(picker.x + picker.width).toBeLessThanOrEqual(canvas.x + canvas.width)
    expect(picker.y + picker.height).toBeLessThanOrEqual(canvas.y + canvas.height)
    // 가로는 오른쪽 끝을 ＋ 의 오른쪽 끝에, 세로는 ＋ 위로
    expect(picker.x + picker.width).toBeCloseTo(plus.x + plus.width, 0)
    expect(picker.y + picker.height).toBeLessThan(plus.y)
    await pickerOf(page).getByRole('button', { name: '컴퓨트' }).click()
    await expect(blockNamed(page, 'EKS')).toHaveAccessibleName(/, 고름$/)
  })

  test('＋ 와 판은 캔버스 확대를 따라간다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    const before = await zoomOf(page)
    await plusOf(page).click()
    const kindBefore = await boxOf(pickerOf(page).getByRole('button').first())
    await page.keyboard.press('Escape')
    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y)
    await page.mouse.wheel(0, -400)
    await expect.poll(() => zoomOf(page)).toBeGreaterThan(1.1)

    const zoom = await zoomOf(page)
    expect((await boxOf(plusOf(page))).width).toBeCloseTo(PLUS_SIZE * zoom, 0)
    await plusOf(page).click()
    const kind = await boxOf(pickerOf(page).getByRole('button').first())
    // 판의 종류 단추도 같은 배율로 커지고, 판은 ＋ 에 붙어 있다(왼쪽 끝이 ＋ 의 왼쪽 끝. 아래 끝에 걸리면 ＋ 위로 뒤집힌다)
    expect(kind.width).toBeCloseTo((kindBefore.width * zoom) / before, 0)
    expect((await boxOf(pickerOf(page))).x).toBeCloseTo((await boxOf(plusOf(page))).x, 0)
  })

  test('＋ 와 판 위에서는 올리면 뜨는 정보가 뜨지 않는다', async ({ page }) => {
    await blockNamed(page, 'API 서버').click()
    await page.mouse.move(...xy(centerOf(await boxOf(blockNamed(page, 'API 서버')))))
    await expect(page.getByRole('tooltip')).toHaveCount(1)

    await page.mouse.move(...xy(centerOf(await boxOf(plusOf(page)))), { steps: 6 })
    await expect(page.getByRole('tooltip')).toHaveCount(0)

    await plusOf(page).click()
    await page.mouse.move(...xy(centerOf(await boxOf(pickerOf(page).getByRole('button', { name: 'DB' })))), { steps: 6 })
    await expect(page.getByRole('tooltip')).toHaveCount(0)
  })
})
