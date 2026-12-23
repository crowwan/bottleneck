import { expect, test, type Locator, type Page } from '@playwright/test'

// SPEC-003 놓고 잇기 가운데 실제 배치가 있어야 확인되는 것: 화면 틀의 폭(놓기 줄 64 · 캔버스 · 설정 패널 232),
// 고르거나 풀어도 캔버스 폭이 그대로인지, 블록 끌기(20px 격자, 선이 따라옴)·화살표 키, 빈 곳을 눌러 풀기, 좁은 화면,
// 붙는 자리에서 끌어 잇기(이을 수 없는 블록은 흐려지고 이유가 보임).
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 단언을 다시 해 보는 toPass·toHaveCount 류만 쓴다

const ELEMENT_COUNT = 8
const BLOCK_W = 116 // 요소 블록의 설계 크기(--block-w). 화면 폭 ÷ 이것 = 지금 배율
const GRID = 20
const RAIL_W = 64 // --rail-w
const PANEL_W = 232 // --panel-w
const HINT = '요소나 연결 선을 고르면 설정이 여기에 나옵니다'

type Box = { x: number; y: number; width: number; height: number }
type Point = { x: number; y: number }

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

// 이을 수 없는 이유 문장(알림 영역). 캔버스에는 알림 한 줄의 알림 영역(SPEC-004)도 늘 비운 채 있어 글자가 있는 것만 본다.
// 이 테스트들에서는 알림이 뜨지 않는다
function connectReasonOf(page: Page): Locator {
  return canvasOf(page).getByRole('status').filter({ hasText: /./ })
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

function paletteOf(page: Page): Locator {
  return page.getByRole('group', { name: '요소 놓기' })
}

function panelOf(page: Page): Locator {
  return page.getByRole('complementary', { name: '설정' })
}

// 고른 블록·연결 선(이름 끝이 ", 고름")
function selectedOf(page: Page): Locator {
  return canvasOf(page).getByRole('group', { name: /, 고름$/ }).or(canvasOf(page).getByRole('img', { name: /, 고름$/ }))
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// 두 블록의 왼쪽 위 사이의 거리. 두 자리를 한 번에(같은 프레임에서) 읽는다: 따로 읽으면 그 사이에 캔버스가 움직일 때 거리가 달라진다.
// 화면 밖의 블록을 누르면 브라우저가 캔버스를 스크롤하고 React Flow 가 다음 프레임에 되돌려 놓아 실제로 그렇게 어긋났다(#194)
async function distanceOf(page: Page, from: string, to: string): Promise<Point> {
  const target = await blockNamed(page, to).elementHandle()
  return blockNamed(page, from).evaluate((element, other) => {
    if (other === null) throw new Error('화면에 그려지지 않았다')
    const [a, b] = [element.getBoundingClientRect(), other.getBoundingClientRect()]
    return { x: Math.round(b.x - a.x), y: Math.round(b.y - a.y) }
  }, target)
}

// 연결 선의 그어진 선(경로)의 상자. 선은 그림이라 역할이 없어 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
async function lineBoxOf(page: Page, name: string): Promise<Box> {
  return boxOf(connectionNamed(page, name).getByTestId('connection'))
}

// 요소가 없는 바닥의 한 점(캔버스 왼쪽 위 가까이)
async function emptyFloorPoint(page: Page): Promise<Point> {
  const canvas = await boxOf(canvasOf(page))
  return { x: canvas.x + 24, y: canvas.y + 24 }
}

// 지금 배율(블록의 화면 폭 ÷ 설계 폭)
async function zoomOf(page: Page): Promise<number> {
  return (await boxOf(blockNamed(page, '사용자'))).width / BLOCK_W
}

async function drag(page: Page, from: Point, by: Point): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  // 여러 걸음으로 옮겨야 끌기로 알아본다
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 })
  await page.mouse.up()
}

// 처음 자리 놓기(요소를 잰 뒤 한 번)가 끝날 때까지: 블록이 다 보이고 자리가 더 바뀌지 않는다
async function settled(page: Page): Promise<void> {
  await expect(canvasOf(page).getByRole('group')).toHaveCount(ELEMENT_COUNT)
  await expect(blockNamed(page, '외부 AI API')).toBeVisible()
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

test.describe('SPEC-003 놓고 잇기 — 화면 틀(넓은 화면)', () => {
  test('AC-1 왼쪽에 종류 일곱 개의 놓기 줄(폭 64), 오른쪽에 설정 패널(폭 232)이 보이고, 고른 것이 없으면 패널에 안내 한 줄이 보인다', async ({
    page,
  }) => {
    await expect(paletteOf(page).getByRole('button')).toHaveCount(7)
    for (const name of ['발생원', '로드 밸런서', '컴퓨트', '큐', '캐시', 'DB', '외부 API']) {
      await expect(paletteOf(page).getByRole('button', { name })).toBeVisible()
    }
    await expect(panelOf(page)).toContainText(HINT)

    const [canvas, panel] = await Promise.all([boxOf(canvasOf(page)), boxOf(panelOf(page))])
    // 놓기 줄의 바깥 틀(종류 묶음을 감싼 줄)은 종류 묶음의 부모다
    const rail = await boxOf(paletteOf(page).locator('xpath=..'))
    expect(rail.width).toBeCloseTo(RAIL_W, 0)
    expect(panel.width).toBeCloseTo(PANEL_W, 0)
    expect(rail.x).toBeCloseTo(0, 0)
    expect(rail.x + rail.width).toBeCloseTo(canvas.x, 0)
    expect(canvas.x + canvas.width).toBeCloseTo(panel.x, 0)
    expect(panel.x + panel.width).toBeCloseTo(page.viewportSize()?.width ?? 0, 0)
  })

  test('AC-2 블록·연결 선을 고르거나 풀어도 캔버스의 폭이 바뀌지 않는다', async ({ page }) => {
    const before = await boxOf(canvasOf(page))

    await blockNamed(page, 'API 서버').click()
    await expect(selectedOf(page)).toHaveCount(1)
    expect(await boxOf(canvasOf(page))).toEqual(before)

    await page.mouse.click(...xy(centerOf(await lineBoxOf(page, '호출: 사용자에서 ALB까지'))))
    await expect(connectionNamed(page, '호출: 사용자에서 ALB까지, 고름')).toHaveCount(1)
    expect(await boxOf(canvasOf(page))).toEqual(before)

    await page.keyboard.press('Escape')
    await expect(selectedOf(page)).toHaveCount(0)
    expect(await boxOf(canvasOf(page))).toEqual(before)
  })
})

test.describe('SPEC-003 놓고 잇기 — 화면 틀(좁은 화면, 폭 759)', () => {
  test.use({ viewport: { width: 759, height: 720 } })

  test('AC-3 놓기 줄과 설정 패널이 없고 캔버스가 화면 폭 전체다', async ({ page }) => {
    await expect(paletteOf(page)).toHaveCount(0)
    await expect(panelOf(page)).toHaveCount(0)
    const canvas = await boxOf(canvasOf(page))
    expect(canvas.x).toBeCloseTo(0, 0)
    expect(canvas.width).toBeCloseTo(759, 0)
  })

  test('AC-3 요소를 끌어도 자리가 바뀌지 않는다(요소끼리의 거리가 그대로다), 누르거나 Esc 로도 고른 상태가 되지 않는다', async ({
    page,
  }) => {
    const before = await distanceOf(page, 'API 서버', 'DB')

    await drag(page, centerOf(await boxOf(blockNamed(page, 'API 서버'))), { x: 80, y: 140 })
    expect(await distanceOf(page, 'API 서버', 'DB')).toEqual(before)

    await blockNamed(page, 'DB').click()
    await page.keyboard.press('ArrowRight')
    await expect(selectedOf(page)).toHaveCount(0)
    expect(await distanceOf(page, 'API 서버', 'DB')).toEqual(before)
  })
})

test.describe('SPEC-003 놓고 잇기 — 옮기기', () => {
  test('AC-8 블록을 끌면 자리가 20px 격자로 바뀌고 이어진 선이 따라온다', async ({ page }) => {
    const zoom = await zoomOf(page)
    const [api, alb] = await Promise.all([boxOf(blockNamed(page, 'API 서버')), boxOf(blockNamed(page, 'ALB'))])
    const lineBefore = await lineBoxOf(page, '호출: ALB에서 API 서버까지')

    // 격자에 맞지 않는 거리(캔버스 좌표로 43, 61 쯤)만큼 끈다
    await drag(page, centerOf(api), { x: 43 * zoom, y: 61 * zoom })

    await expect(async () => {
      const after = await boxOf(blockNamed(page, 'API 서버'))
      const moved = { x: (after.x - api.x) / zoom, y: (after.y - api.y) / zoom }
      // 캔버스 좌표로 20 의 배수만큼 옮겨졌다(기준 예시의 자리도 20 의 배수다)
      expect(moved.x).toBeCloseTo(40, 0)
      expect(moved.y).toBeCloseTo(60, 0)
    }).toPass()
    // 끌지 않은 ALB 는 그대로
    expect(await boxOf(blockNamed(page, 'ALB'))).toEqual(alb)

    // 선이 따라온다: 선의 끝(오른쪽 아래)이 옮겨진 블록의 왼쪽 가장자리에 닿아 있다
    const after = await boxOf(blockNamed(page, 'API 서버'))
    const line = await lineBoxOf(page, '호출: ALB에서 API 서버까지')
    expect(line).not.toEqual(lineBefore)
    expect(Math.abs(line.x + line.width - after.x)).toBeLessThan(GRID * zoom)
    expect(line.y + line.height).toBeGreaterThan(after.y)
    expect(line.y + line.height).toBeLessThan(after.y + after.height)
  })

  test('AC-8 끄는 동안에는 올리면 뜨는 정보가 뜨지 않고, 끈 블록이 고른 상태가 된다', async ({ page }) => {
    const db = centerOf(await boxOf(blockNamed(page, 'DB')))
    await page.mouse.move(db.x, db.y)
    await expect(page.getByRole('tooltip')).toBeVisible()

    await page.mouse.down()
    await page.mouse.move(db.x + 30, db.y + 50, { steps: 8 })
    await expect(page.getByRole('tooltip')).toBeHidden()
    await page.mouse.up()

    await expect(blockNamed(page, 'DB')).toHaveAccessibleName(/, 고름$/)
  })

  test('AC-8 고른 블록은 화살표 키로 20px 씩 옮겨진다', async ({ page }) => {
    const zoom = await zoomOf(page)
    await blockNamed(page, 'DB').click()
    const before = await boxOf(blockNamed(page, 'DB'))

    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowDown')

    await expect(async () => {
      const after = await boxOf(blockNamed(page, 'DB'))
      expect((after.x - before.x) / zoom).toBeCloseTo(40, 0)
      expect((after.y - before.y) / zoom).toBeCloseTo(20, 0)
    }).toPass()
  })
})

test.describe('SPEC-003 놓고 잇기 — 고르기', () => {
  test('AC-9 블록을 누르면 그것 하나만 고른 상태가 되고 패널에 이름·종류가 보인다. 다른 블록을 누르면 옮겨 간다', async ({
    page,
  }) => {
    await blockNamed(page, 'API 서버').click()
    await expect(selectedOf(page)).toHaveCount(1)
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/, 고름$/)
    await expect(panelOf(page).getByRole('textbox', { name: '이름' })).toHaveValue('API 서버')
    await expect(panelOf(page)).toContainText('Deployment')

    await blockNamed(page, '캐시').click()
    await expect(selectedOf(page)).toHaveCount(1)
    await expect(blockNamed(page, '캐시')).toHaveAccessibleName(/, 고름$/)
    await expect(panelOf(page).getByRole('textbox', { name: '이름' })).toHaveValue('캐시')
  })

  test('AC-9 연결 선을 누르면 그 선 하나만 고른 상태(굵은 먹색 선)가 되고 패널에 "앞 → 뒤"와 방식이 보인다', async ({
    page,
  }) => {
    await blockNamed(page, 'DB').click()
    const before = await connectionNamed(page, '넣기: API 서버에서 큐까지').getByTestId('connection').evaluate((line) => getComputedStyle(line).strokeWidth)

    await page.mouse.click(...xy(centerOf(await lineBoxOf(page, '넣기: API 서버에서 큐까지'))))

    await expect(selectedOf(page)).toHaveCount(1)
    const line = connectionNamed(page, '넣기: API 서버에서 큐까지, 고름').getByTestId('connection')
    await expect(line).toHaveAttribute('data-selected', 'true')
    const width = await line.evaluate((path) => getComputedStyle(path).strokeWidth)
    expect(Number.parseFloat(width)).toBeGreaterThan(Number.parseFloat(before))
    await expect(panelOf(page).getByRole('heading', { name: 'API 서버에서 큐까지' })).toHaveText('API 서버 → 큐')
    await expect(panelOf(page)).toContainText('넣기')
  })

  test('AC-9 빈 곳을 누르면 고른 상태가 풀린다', async ({ page }) => {
    await blockNamed(page, 'DB').click()
    await expect(selectedOf(page)).toHaveCount(1)

    const floor = await emptyFloorPoint(page)
    await page.mouse.click(floor.x, floor.y)

    await expect(selectedOf(page)).toHaveCount(0)
    await expect(panelOf(page)).toContainText(HINT)
  })

  test('AC-9 Esc 를 누르면 고른 상태가 풀린다', async ({ page }) => {
    await page.mouse.click(...xy(centerOf(await lineBoxOf(page, '호출: 캐시에서 DB까지'))))
    await expect(selectedOf(page)).toHaveCount(1)

    await page.keyboard.press('Escape')

    await expect(selectedOf(page)).toHaveCount(0)
    await expect(panelOf(page)).toContainText(HINT)
  })
})

// 블록의 오른쪽 붙는 자리(오른쪽 면 가운데). 붙는 자리는 장식이라 역할이 없어 블록 상자로 자리를 구한다
async function rightPointOf(page: Page, name: string): Promise<Point> {
  const box = await boxOf(blockNamed(page, name))
  return { x: box.x + box.width, y: box.y + box.height / 2 }
}

// 블록에 올려 붙는 자리를 보이게 한 뒤, 오른쪽 붙는 자리를 눌러 끌기 시작한다(아직 놓지 않음)
async function startConnecting(page: Page, from: string): Promise<void> {
  await page.mouse.move(...xy(centerOf(await boxOf(blockNamed(page, from)))))
  const point = await rightPointOf(page, from)
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  await page.mouse.move(point.x + 30, point.y + 30, { steps: 4 })
}

async function moveOver(page: Page, name: string): Promise<void> {
  await page.mouse.move(...xy(centerOf(await boxOf(blockNamed(page, name)))), { steps: 8 })
}

// from 의 붙는 자리에서 끌어 to 블록 가운데에 놓는다
async function connectBlocks(page: Page, from: string, to: string): Promise<void> {
  await startConnecting(page, from)
  await moveOver(page, to)
  await page.mouse.up()
}

// 캔버스의 연결 선 이름들(이름이 있는 그림만. 화살촉 같은 이름 없는 그림은 뺀다)
async function connectionNames(page: Page): Promise<string[]> {
  const names = await canvasOf(page)
    .getByRole('img')
    .evaluateAll((lines) => lines.map((line) => line.getAttribute('aria-label') ?? ''))
  return names.filter((name) => name !== '')
}

// 잇는 동안 흐려진 블록의 이름(이름표 글자). 흐림은 글자·역할로 드러나지 않는 모양이라 블록의 상태 속성으로 읽는다
async function dimmedNames(page: Page): Promise<string[]> {
  return canvasOf(page)
    .locator('.element-block[data-dimmed="true"]')
    .evaluateAll((blocks) => blocks.map((block) => (block.getAttribute('aria-label') ?? '').split(',')[0]))
}

test.describe('SPEC-003 놓고 잇기 — 잇기', () => {
  // 붙는 자리는 장식(aria-hidden)이라 역할이 없어 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)
  function connectPointsOf(page: Page, name: string): Locator {
    return blockNamed(page, name).locator('xpath=..').getByTestId('connect-point')
  }

  test('AC-10 블록에 올리면 그 블록의 네 면에만 붙는 자리(먹 테두리의 흰 점)가 보이고, 벗어나면 숨는다', async ({ page }) => {
    await expect(connectPointsOf(page, 'API 서버')).toHaveCount(4)
    for (const point of await connectPointsOf(page, 'API 서버').all()) await expect(point).toBeHidden()

    await page.mouse.move(...xy(centerOf(await boxOf(blockNamed(page, 'API 서버')))))

    for (const point of await connectPointsOf(page, 'API 서버').all()) await expect(point).toBeVisible()
    for (const point of await connectPointsOf(page, 'DB').all()) await expect(point).toBeHidden()
    const right = await boxOf(connectPointsOf(page, 'API 서버').nth(1))
    const block = await boxOf(blockNamed(page, 'API 서버'))
    // 오른쪽 점의 가운데가 블록 오른쪽 테두리 위에 있다
    expect(right.x + right.width / 2).toBeCloseTo(block.x + block.width, 0)

    await page.mouse.move(...xy(await emptyFloorPoint(page)))
    for (const point of await connectPointsOf(page, 'API 서버').all()) await expect(point).toBeHidden()
  })

  test('AC-10 붙는 자리에서 끌어 다른 블록에 놓으면 끈 블록에서 놓은 블록으로 가는 연결(방식은 끝의 종류로)이 생기고 고른 상태가 된다. 끈 블록은 옮겨지지 않는다', async ({
    page,
  }) => {
    const api = await boxOf(blockNamed(page, 'API 서버'))

    await connectBlocks(page, 'API 서버', 'DB')

    await expect(connectionNamed(page, '호출: API 서버에서 DB까지, 고름')).toHaveCount(1)
    await expect(panelOf(page).getByRole('heading', { name: 'API 서버에서 DB까지' })).toHaveText('API 서버 → DB')
    expect(await connectionNames(page)).toHaveLength(8)
    expect(await boxOf(blockNamed(page, 'API 서버'))).toEqual(api)
    // 이은 다음 걸음부터 새 연결로 양이 흐른다(점)
    await expect.poll(() => connectionNamed(page, '호출: API 서버에서 DB까지').locator('.connection-dots circle').count()).toBeGreaterThan(0)
  })

  test('AC-10 어느 면에서 끌어도 방향은 끈 블록 → 놓은 블록이다(왼쪽 붙는 자리에서 오른쪽 블록으로)', async ({ page }) => {
    const box = await boxOf(blockNamed(page, '작업 처리'))
    await page.mouse.move(...xy(centerOf(box)))
    await page.mouse.move(box.x, box.y + box.height / 2)
    await page.mouse.down()
    await moveOver(page, 'DB')
    await page.mouse.up()

    await expect(connectionNamed(page, '호출: 작업 처리에서 DB까지, 고름')).toHaveCount(1)
  })

  test('AC-11 짝이 안 되는 종류, 이미 이어진 짝, 순환이 생기는 짝, 자기 자신, 빈 곳에는 연결이 생기지 않는다', async ({ page }) => {
    const before = await connectionNames(page)

    // 놓은 뒤 고른 것이 바뀌면 React Flow 가 블록을 다시 재는 동안 잠깐 그리지 않으므로, 다 그려질 때까지 다시 본다
    for (const to of ['사용자', '캐시', 'ALB', 'API 서버']) {
      await connectBlocks(page, 'API 서버', to)
      await expect.poll(() => connectionNames(page)).toEqual(before)
    }
    await startConnecting(page, 'API 서버')
    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y, { steps: 8 })
    await page.mouse.up()

    await expect.poll(() => connectionNames(page)).toEqual(before)
    await expect(canvasOf(page).getByTestId('connecting-line')).toHaveCount(0)
    // 같은 손동작으로 이을 수 있는 블록(DB)에 놓으면 이어진다(위의 "안 생김"이 잇기가 꺼져서가 아니다)
    await connectBlocks(page, 'API 서버', 'DB')
    await expect(connectionNamed(page, '호출: API 서버에서 DB까지, 고름')).toHaveCount(1)
  })

  test('AC-12 끄는 동안 이을 수 없는 블록은 흐려지고, 그 위에서 이유 문장이 보인다. 끈 블록·이을 수 있는 블록 위에는 이유가 없다', async ({
    page,
  }) => {
    await startConnecting(page, 'API 서버')

    await expect(canvasOf(page).getByTestId('connecting-line')).toHaveCount(1)
    await expect.poll(async () => (await dimmedNames(page)).sort()).toEqual(['ALB', '사용자', '캐시', '큐'].sort())

    const reason = connectReasonOf(page)
    await moveOver(page, '사용자')
    await expect(reason).toHaveText('이 종류로는 이을 수 없습니다')
    await moveOver(page, '캐시')
    await expect(reason).toHaveText('이미 이어져 있습니다')
    await moveOver(page, 'ALB')
    await expect(reason).toHaveText('되돌아오는 길이 생깁니다')
    await moveOver(page, 'DB')
    await expect(reason).toHaveCount(0)
    await moveOver(page, 'API 서버')
    await expect(reason).toHaveCount(0)
    // 끄는 동안에는 올리면 뜨는 정보가 뜨지 않는다
    await expect(page.getByRole('tooltip')).toHaveCount(0)

    await page.mouse.up()
    await expect.poll(() => dimmedNames(page)).toEqual([])
  })

  test('AC-12 캔버스 오른쪽·아래 끝 가까이에서는 이유 문장이 넘치는 축만 포인터 반대쪽으로 뒤집혀 캔버스 안에 다 보인다(#64)', async ({
    page,
  }) => {
    // 외부 AI API 의 오른쪽 아래가 캔버스 오른쪽 아래에서 40px 안쪽에 오게 캔버스를 민다
    // (캔버스 오른쪽 아래 구석에는 React Flow 의 출처 글자가 있어 그 위로는 포인터를 두지 않는다)
    const canvas = await boxOf(canvasOf(page))
    const ai = await boxOf(blockNamed(page, '외부 AI API'))
    const by = { x: canvas.x + canvas.width - 40 - (ai.x + ai.width), y: canvas.y + canvas.height - 40 - (ai.y + ai.height) }
    await drag(page, await emptyFloorPoint(page), by)
    // 끌기는 정수 픽셀로 옮겨져 1px 안쪽에서 어긋날 수 있다
    await expect.poll(async () => Math.abs((await boxOf(blockNamed(page, '외부 AI API'))).x - (ai.x + by.x))).toBeLessThan(2)
    const moved = await boxOf(blockNamed(page, '외부 AI API'))
    const pointer = { x: moved.x + moved.width - 6, y: moved.y + moved.height - 6 }

    await startConnecting(page, '작업 처리')
    await page.mouse.move(pointer.x, pointer.y, { steps: 8 })

    const reason = connectReasonOf(page)
    await expect(reason).toHaveText('이미 이어져 있습니다')
    const box = await boxOf(reason)
    expect(box.x).toBeGreaterThanOrEqual(canvas.x)
    expect(box.y).toBeGreaterThanOrEqual(canvas.y)
    expect(box.x + box.width).toBeLessThanOrEqual(canvas.x + canvas.width)
    expect(box.y + box.height).toBeLessThanOrEqual(canvas.y + canvas.height)
    // 두 축 모두 넘쳐 포인터의 왼쪽 위에 놓였다
    expect(box.x + box.width).toBeLessThanOrEqual(pointer.x)
    expect(box.y + box.height).toBeLessThanOrEqual(pointer.y)
    await page.mouse.up()
  })

  test('AC-12 캔버스 가운데에서는 이유 문장이 포인터 오른쪽 아래(간격 16)에 보인다', async ({ page }) => {
    await startConnecting(page, 'API 서버')
    const cache = await boxOf(blockNamed(page, '캐시'))
    const pointer = { x: cache.x + 10, y: cache.y + 10 }
    await page.mouse.move(pointer.x, pointer.y, { steps: 8 })

    const box = await boxOf(connectReasonOf(page))
    // 포인터 자리는 React Flow 가 캔버스 기준으로 다시 구해 1px 안쪽에서 어긋날 수 있다
    expect(Math.abs(box.x - (pointer.x + 16))).toBeLessThan(2)
    expect(Math.abs(box.y - (pointer.y + 16))).toBeLessThan(2)
    await page.mouse.up()
  })

  test('AC-12 잇는 중 Esc 를 누르면 잇기만 그만두고(고른 것은 그대로), 그 뒤에 블록 위에서 놓아도 잇지 않는다', async ({ page }) => {
    const before = await connectionNames(page)
    await blockNamed(page, '외부 AI API').click()
    await startConnecting(page, 'API 서버')
    await moveOver(page, 'DB')

    await page.keyboard.press('Escape')

    await expect(canvasOf(page).getByTestId('connecting-line')).toHaveCount(0)
    await expect.poll(() => dimmedNames(page)).toEqual([])
    await expect(blockNamed(page, '외부 AI API')).toHaveAccessibleName(/, 고름$/)
    await page.mouse.up()
    await expect.poll(() => connectionNames(page)).toEqual(before)
    // 그만둔 뒤 다시 끌면 잇는다
    await connectBlocks(page, 'API 서버', 'DB')
    await expect(connectionNamed(page, '호출: API 서버에서 DB까지, 고름')).toHaveCount(1)
  })
})

function xy(point: Point): [number, number] {
  return [point.x, point.y]
}
