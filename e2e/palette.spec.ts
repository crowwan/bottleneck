import { expect, test, type Locator, type Page } from '@playwright/test'
import { emptyFloorPoint, expectInView, innerAreaOf, menuOf, nameButtonOf, openBlank, opened, openFromMenu, openTraffic, shownBlocksOf, trafficSheetOf } from './docPage'

// SPEC-003 놓기 줄에서 놓기 가운데 실제 배치가 있어야 확인되는 것: 끌어다 놓은 자리(20px 격자, 블록 가운데가 포인터에),
// 끄는 동안의 요소가 포인터를 따라다니는지, 캔버스 밖·Esc, 누르기·Enter 로 보이는 곳의 가운데(밀고 확대한 뒤에도).
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 단언을 다시 해 보는 toPass·toHaveCount 류만 쓴다

const ELEMENT_COUNT = 8
const BLOCK_W = 116 // 요소 블록의 설계 크기(--block-w). 화면 폭 ÷ 이것 = 지금 배율
const BLOCK_H = 96 // --block-h
const GRID = 20

type Box = { x: number; y: number; width: number; height: number }
type Point = { x: number; y: number }

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blocksOf(page: Page): Locator {
  return canvasOf(page).getByRole('group')
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

function paletteButton(page: Page, name: string): Locator {
  return page.getByRole('group', { name: '요소 놓기' }).getByRole('button', { name })
}

function panelOf(page: Page): Locator {
  return page.getByRole('region', { name: '고른 것' })
}

// 끄는 동안의 요소는 장식(aria-hidden)이라 역할이 없어 놓일 이름 글자로 찾는다
function ghostNamed(page: Page, name: string): Locator {
  return page.getByText(name, { exact: true }).and(page.locator('.drag-ghost span'))
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function zoomOf(page: Page): Promise<number> {
  return (await boxOf(blockNamed(page, '사용자'))).width / BLOCK_W
}

// 블록 왼쪽 위가 "가운데가 center 에 오는 자리"를 20px 격자에 맞춘 곳인가(격자 한 칸의 반 안쪽)
async function expectCenteredAt(page: Page, name: string, center: Point): Promise<void> {
  const zoom = await zoomOf(page)
  const box = await boxOf(blockNamed(page, name))
  expect(Math.abs(box.x - (center.x - (BLOCK_W / 2) * zoom))).toBeLessThanOrEqual((GRID / 2) * zoom + 1)
  expect(Math.abs(box.y - (center.y - (BLOCK_H / 2) * zoom))).toBeLessThanOrEqual((GRID / 2) * zoom + 1)
}

// 기준 예시의 자리는 20 의 배수다. 거기서 잰 캔버스 좌표의 거리가 20 의 배수인가
async function expectOnGrid(page: Page, name: string): Promise<void> {
  const zoom = await zoomOf(page)
  const [user, placed] = await Promise.all([boxOf(blockNamed(page, '사용자')), boxOf(blockNamed(page, name))])
  for (const distance of [(placed.x - user.x) / zoom, (placed.y - user.y) / zoom]) {
    const off = Math.abs(distance - Math.round(distance / GRID) * GRID)
    expect(off).toBeLessThan(1)
  }
}

// 놓기 줄의 종류를 눌러 끌기 시작해 to 까지 옮긴다(아직 놓지 않는다)
async function startDrag(page: Page, kind: string, to: Point): Promise<void> {
  const from = centerOf(await boxOf(paletteButton(page, kind)))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
}

// 블록이 없는 바닥의 한 점(왼쪽 아래, 조작 조각 위. 기준 예시의 아랫줄은 큐부터라 왼쪽이 비어 있다).
// 여기에 놓은 블록은 기준 예시의 어떤 블록과도 겹치지 않아(SPEC-003 #73) 비키지 않고 그 자리에 놓인다
async function floorPoint(page: Page): Promise<Point> {
  const canvas = await boxOf(canvasOf(page))
  return { x: canvas.x + canvas.width * 0.3, y: canvas.y + canvas.height - 230 }
}

// 블록과 그 아래 이름표를 함께 덮는 화면 상자(이름표는 장식이라 글자로 찾는다)
async function blockWithLabel(block: Locator, name: string): Promise<Box> {
  const [body, label] = await Promise.all([boxOf(block), boxOf(block.getByText(name, { exact: true }))])
  const x = Math.min(body.x, label.x)
  const y = Math.min(body.y, label.y)
  return {
    x,
    y,
    width: Math.max(body.x + body.width, label.x + label.width) - x,
    height: Math.max(body.y + body.height, label.y + label.height) - y,
  }
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

// 이름이 name 인 블록(이름표 포함)과 겹치는 다른 블록의 이름들
async function overlappingWith(page: Page, name: string): Promise<string[]> {
  const target = await blockWithLabel(blockNamed(page, name), name)
  const found: string[] = []
  for (const block of await (await shownBlocksOf(page)).all()) {
    const label = await block.getAttribute('aria-label')
    const other = label?.split(',')[0] ?? ''
    if (other === name) continue
    if (intersects(target, await blockWithLabel(block, other))) found.push(other)
  }
  return found
}

// 캔버스의 빈 곳을 끌어 (dx, dy) 만큼 민다
async function panBy(page: Page, dx: number, dy: number): Promise<void> {
  const floor = await emptyFloorPoint(page)
  await page.mouse.move(floor.x, floor.y)
  await page.mouse.down()
  await page.mouse.move(floor.x + dx, floor.y + dy, { steps: 8 })
  await page.mouse.up()
}

// 처음 자리 놓기(요소를 잰 뒤 한 번)가 끝날 때까지: 블록이 다 보이고 자리가 더 바뀌지 않는다
async function settled(page: Page): Promise<void> {
  await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)
  await opened(page)
  let previous = await boxOf(blockNamed(page, 'DB'))
  await expect(async () => {
    const now = await boxOf(blockNamed(page, 'DB'))
    const same = now.x === previous.x && now.y === previous.y && now.width === previous.width
    previous = now
    expect(same).toBe(true)
  }).toPass()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await settled(page)
})

test.describe('SPEC-003 놓기 줄에서 놓기 — 끌어다 놓기', () => {
  test('AC-4 끄는 동안 놓일 이름의 요소가 포인터를 가운데에 두고 따라다니고, 블록 위를 지나도 올리면 뜨는 정보가 뜨지 않는다', async ({
    page,
  }) => {
    const floor = await floorPoint(page)
    await startDrag(page, '컴퓨트', floor)

    const ghost = page.locator('.drag-ghost')
    await expect(ghostNamed(page, 'EKS')).toBeVisible()
    await expect(paletteButton(page, '컴퓨트')).toHaveAttribute('data-dragging', 'true')
    const at = centerOf(await boxOf(ghost))
    expect(at.x).toBeCloseTo(floor.x, 0)
    expect(at.y).toBeCloseTo(floor.y, 0)

    const db = centerOf(await boxOf(blockNamed(page, 'DB')))
    await page.mouse.move(db.x, db.y, { steps: 6 })
    await expect(ghost).toBeVisible()
    await expect(page.getByRole('tooltip')).toHaveCount(0)

    await page.keyboard.press('Escape')
    await expect(ghost).toHaveCount(0)
    await page.mouse.up()
  })

  test('AC-4 캔버스에 놓으면 그 자리(20px 격자, 블록 가운데가 포인터)에 첫 제품 EKS 가 하나 생기고 고른 상태가 된다', async ({
    page,
  }) => {
    // 발생원 하나를 먼저 놓아 배율과 격자의 기준으로 삼는다
    await openBlank(page)
    await paletteButton(page, '발생원').click()
    await page.keyboard.press('Escape')
    const floor = { x: 900, y: 490 } // 리전 틀이 발생원에 닿지 않는 오른쪽
    await startDrag(page, '컴퓨트', floor)
    await page.mouse.up()

    await expect(blocksOf(page)).toHaveCount(2)
    await expect(blockNamed(page, 'EKS')).toHaveAccessibleName(/, 고름$/)
    await expect(page.locator('.drag-ghost')).toHaveCount(0)
    await expectCenteredAt(page, 'EKS', floor)
    await expectOnGrid(page, 'EKS')
    await expect(panelOf(page).getByRole('textbox', { name: '이름' })).toHaveValue('EKS')
    await expect(panelOf(page)).toContainText('Deployment')

    // 놓은 뒤에는 올리면 뜨는 정보가 다시 뜬다
    await page.mouse.move(...xy(centerOf(await boxOf(blockNamed(page, '사용자')))), { steps: 4 })
    await expect(page.getByRole('tooltip')).toBeVisible()
  })

  test('캔버스 끝에 걸치게 끌어다 놓아도 화면이 움직이지 않는다', async ({ page }) => {
    const canvas = await boxOf(canvasOf(page))
    await openBlank(page)
    await paletteButton(page, '발생원').click()
    await page.keyboard.press('Escape')
    const before = await boxOf(blockNamed(page, '사용자'))
    await startDrag(page, '컴퓨트', { x: canvas.x + 170, y: canvas.y + canvas.height - 10 })
    await page.mouse.up()

    await expect(blockNamed(page, 'EKS')).toHaveAccessibleName(/, 고름$/)
    await expect(blockNamed(page, 'EKS')).toBeVisible()
    const placed = await boxOf(blockNamed(page, 'EKS'))
    expect(placed.y + placed.height).toBeGreaterThan(canvas.y + canvas.height)
    expect(await boxOf(blockNamed(page, '사용자'))).toEqual(before)
  })

  for (const piece of ['요약', '조작', '놓기']) {
    test(`캔버스 위에 뜬 조각(${piece})에 놓으면 아무것도 생기지 않는다(SPEC-014)`, async ({ page }) => {
      await startDrag(page, '큐', centerOf(await boxOf(page.getByRole('region', { name: piece, exact: true }))))
      await expect(ghostNamed(page, 'SQS')).toBeVisible()
      await page.mouse.up()

      await expect(page.locator('.drag-ghost')).toHaveCount(0)
      await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)
    })
  }

  test('캔버스 위에 뜬 카드에 놓으면 아무것도 생기지 않는다(SPEC-014)', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    await startDrag(page, '큐', centerOf(await boxOf(panelOf(page))))
    await expect(ghostNamed(page, 'SQS')).toBeVisible()
    await page.mouse.up()

    await expect(page.locator('.drag-ghost')).toHaveCount(0)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)
  })

  test('끄는 중 Esc 를 누르면 그만두고, 캔버스 위에서 놓아도 아무것도 생기지 않는다', async ({ page }) => {
    await startDrag(page, '큐', await floorPoint(page))
    await expect(ghostNamed(page, 'SQS')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.mouse.up()

    await expect(page.locator('.drag-ghost')).toHaveCount(0)
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT)
  })
})

// 캔버스가 지금 놓인 자리와 배율. 요소가 없는 캔버스에도 있는 값이라 놓기 전후를 견준다(역할이 없어 클래스로 찾는다)
function viewportOf(page: Page): Promise<string> {
  return page.locator('.react-flow__viewport').evaluate((element) => getComputedStyle(element).transform)
}

test.describe('빈 문서의 첫 요소(#357)', () => {
  test('SPEC-016 빈 문서의 구석에 첫 요소를 끌어 놓으면 놓은 자리에 그대로 보이고 화면이 움직이지 않는다', async ({ page }) => {
    await openBlank(page)
    const before = await viewportOf(page)
    const corner = { x: 1080, y: 180 } // 오른쪽 위. 놓으면 왼쪽에 뜨는 카드에 가려지지 않는다
    await startDrag(page, '컴퓨트', corner)
    await page.mouse.up()

    await expect(blockNamed(page, 'EKS')).toHaveAccessibleName(/, 고름$/)
    expect(await viewportOf(page)).toBe(before)
    const placed = await boxOf(blockNamed(page, 'EKS'))
    expect(Math.abs(centerOf(placed).x - corner.x)).toBeLessThanOrEqual(GRID / 2 + 1)
    expect(Math.abs(centerOf(placed).y - corner.y)).toBeLessThanOrEqual(GRID / 2 + 1)
  })

  test('SPEC-009 빈 문서에서 숫자 키로 놓은 첫 요소가 이미 다 보이면 화면이 움직이지 않는다', async ({ page }) => {
    await openBlank(page)
    const before = await viewportOf(page)

    await page.keyboard.press('3')

    await expect(blockNamed(page, 'EKS')).toBeFocused()
    expect(await viewportOf(page)).toBe(before)
  })

  test('SPEC-004 빈 문서에서 예시를 열거나 방금 것으로 되돌리면 처음 보이는 자리로 맞춰진다', async ({ page }) => {
    const first = await viewportOf(page)
    await openBlank(page)
    expect(await viewportOf(page)).not.toBe(first)
    await openFromMenu(page, '큐로 나눈 비동기 작업')
    await settled(page)
    expect(await viewportOf(page)).toBe(first)

    // 고친 문서에서 빈 캔버스를 열면 고친 것이 방금 것 칸에 남는다
    await blockNamed(page, 'DB').click()
    await page.keyboard.press('Delete')
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT - 1)
    await openBlank(page)
    const blank = await viewportOf(page)
    await nameButtonOf(page).click()
    await menuOf(page).getByRole('button', { name: /방금/ }).click()
    await expect(blocksOf(page)).toHaveCount(ELEMENT_COUNT - 1)
    expect(await viewportOf(page)).not.toBe(blank)
  })
})

test.describe('SPEC-003 놓기 줄에서 놓기 — 누르기·Enter', () => {
  test('AC-5 빈 캔버스에서 종류를 누르면 보이는 곳의 가운데에 요소가 생기고 고른 상태가 된다(요소가 있으면 제 틀의 곁이다, SPEC-016)', async ({ page }) => {
    await openBlank(page)

    await paletteButton(page, '발생원').click()

    await expect(blocksOf(page)).toHaveCount(1)
    await expect(blockNamed(page, '사용자')).toHaveAccessibleName(/, 고름$/)
    await expectCenteredAt(page, '사용자', centerOf(innerAreaOf(page)))
  })

  test('AC-5 캔버스를 밀고 확대한 뒤 Enter 를 눌러도 지금 보이는 곳의 가운데에 생긴다', async ({ page }) => {
    const canvas = await boxOf(canvasOf(page))
    await openBlank(page)
    // 요소가 없으므로 바닥의 점 격자로 배율을 본다
    const gapOf = () => page.locator('.react-flow__background pattern').getAttribute('width').then(Number)
    await panBy(page, 160, 380)
    const before = await gapOf()
    await page.mouse.move(canvas.x + canvas.width * 0.3, canvas.y + canvas.height * 0.6)
    await page.mouse.wheel(0, -300)
    await expect.poll(gapOf).toBeGreaterThan(before)

    await paletteButton(page, '발생원').focus()
    await page.keyboard.press('Enter')

    await expect(blockNamed(page, '사용자')).toHaveAccessibleName(/, 고름$/)
    expect(await zoomOf(page)).toBeGreaterThan(1)
    await expectCenteredAt(page, '사용자', centerOf(innerAreaOf(page)))
  })

  test('AC-6 기준 예시에서 종류를 누르면 새 블록은 어떤 블록과도(이름표 포함) 겹치지 않는다', async ({
    page,
  }) => {
    await paletteButton(page, '컴퓨트').click()

    await expect(blockNamed(page, 'EKS')).toHaveAccessibleName(/, 고름$/)
    expect(await overlappingWith(page, 'EKS')).toEqual([])
    await expectOnGrid(page, 'EKS')
  })

  test.describe('화면이 따라가지 않는 높은 화면', () => {
    test.use({ viewport: { width: 1280, height: 1100 } })

    test('AC-6 같은 종류를 두 번 누르면 "EKS", "EKS 2" 이고 두 번째는 첫 번째의 한 줄 아래에 놓인다(SPEC-016 으로 바뀜)', async ({
      page,
    }) => {
      await openBlank(page)
      await paletteButton(page, '컴퓨트').click()
      await paletteButton(page, '컴퓨트').click()

      await expect(blocksOf(page)).toHaveCount(2)
      await expect(blockNamed(page, 'EKS 2')).toHaveAccessibleName(/, 고름$/)
      expect(await overlappingWith(page, 'EKS 2')).toEqual([])
      const [first, second] = await Promise.all([boxOf(blockNamed(page, 'EKS')), boxOf(blockNamed(page, 'EKS 2'))])
      const zoom = first.width / BLOCK_W
      expect([Math.round((second.x - first.x) / zoom), Math.round((second.y - first.y) / zoom)]).toEqual([0, 180])
    })
  })

  test('종류를 거듭 눌러 비켜 간 요소가 화면 밖이면 확대는 그대로 두고 화면이 따라간다', async ({ page }) => {
    await openBlank(page)
    await paletteButton(page, '컴퓨트').click()
    const before = await boxOf(blockNamed(page, 'EKS'))
    for (const name of ['EKS 2', 'EKS 3']) {
      await paletteButton(page, '컴퓨트').click()
      await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
      await expectInView(page, [name])
    }
    const after = await boxOf(blockNamed(page, 'EKS'))
    expect(after.y).toBeLessThan(before.y)
    expect(after.width).toBeCloseTo(before.width, 3)
  })

  test('AC-7 발생원을 놓으면 트래픽 판에 그 발생원의 줄이 생겨 둘이 된다', async ({ page }) => {
    const controls = trafficSheetOf(page)
    await openTraffic(page)
    await expect(controls.getByRole('slider')).toHaveCount(1)

    await paletteButton(page, '발생원').click()
    await openTraffic(page) // 밖을 눌러 닫혔다

    await expect(controls.getByRole('slider')).toHaveCount(2)
    await expect(controls.getByRole('slider', { name: '사용자 2 트래픽' })).toBeVisible()
    await expect(controls.getByRole('textbox', { name: '사용자 2 초당 요청 수' })).toHaveValue('500')
  })
})

function xy(point: Point): [number, number] {
  return [point.x, point.y]
}
