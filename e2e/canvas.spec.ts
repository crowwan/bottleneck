import { expect, test, type Locator, type Page } from '@playwright/test'

// 캔버스는 실제 배치가 있어야 확인되는 것(밀기·확대·전체 보기·끌어도 안 움직임·선 모양)을 여기서 본다.
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 단언을 다시 해 보는 toPass·toHaveCount 만 쓴다

const ELEMENT_NAMES = ['사용자', 'ALB', 'API 서버', '캐시', 'DB', '큐', '작업 처리', '외부 AI API']
// 요소 블록의 설계 크기(--block-w)와 확대의 끝(src/canvas/Canvas.tsx 의 MIN_ZOOM·MAX_ZOOM)
const BLOCK_W = 116
const MIN_ZOOM = 0.25
const MAX_ZOOM = 2

type Box = { x: number; y: number; width: number; height: number }

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blocksOf(page: Page): Locator {
  return canvasOf(page).getByRole('group')
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

async function allBlockBoxes(page: Page): Promise<Box[]> {
  return Promise.all((await blocksOf(page).all()).map(boxOf))
}

// 요소 블록이 모두 캔버스 안에 들어와 있는가
async function allInside(page: Page): Promise<boolean> {
  const canvas = await boxOf(canvasOf(page))
  return (await allBlockBoxes(page)).every(
    (block) =>
      block.x >= canvas.x &&
      block.y >= canvas.y &&
      block.x + block.width <= canvas.x + canvas.width &&
      block.y + block.height <= canvas.y + canvas.height,
  )
}

// 요소가 없는 바닥의 한 점(캔버스 왼쪽 위 가까이)
async function emptyFloorPoint(page: Page): Promise<{ x: number; y: number }> {
  const canvas = await boxOf(canvasOf(page))
  return { x: canvas.x + 24, y: canvas.y + 24 }
}

async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  // 여러 걸음으로 옮겨야 끌기로 알아본다
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(blocksOf(page)).toHaveCount(ELEMENT_NAMES.length)
})

test.describe('SPEC-002 흐름 보기 — 캔버스', () => {
  test('AC-1 앱을 열면 기준 예시의 요소 여덟 개가 이름표와 함께 보이고, 모두 캔버스 안에 들어온다', async ({ page }) => {
    for (const name of ELEMENT_NAMES) {
      await expect(blockNamed(page, name)).toBeVisible()
      await expect(blockNamed(page, name).getByText(name, { exact: true })).toBeVisible()
    }
    await expect(async () => expect(await allInside(page)).toBe(true)).toPass()
  })

  test('AC-2 연결 일곱 개가 그려지고, 호출은 실선·넣기와 꺼내기는 점선이다', async ({ page }) => {
    const connections = canvasOf(page).getByRole('img', { name: /^(호출|넣기|꺼내기):/ })
    await expect(connections).toHaveCount(7)

    const dashes = await canvasOf(page)
      .getByTestId('connection')
      .evaluateAll((lines) =>
        lines.map((line) => [line.getAttribute('data-mode'), getComputedStyle(line).strokeDasharray]),
      )
    expect(dashes).toHaveLength(7)
    for (const [mode, dash] of dashes) {
      if (mode === 'call') expect(dash).toBe('none')
      else expect(dash).not.toBe('none')
    }
    expect(dashes.filter(([mode]) => mode !== 'call').map(([mode]) => mode)).toEqual(['enqueue', 'dequeue'])
  })

  test('AC-3 바닥을 끌면 캔버스가 밀린다', async ({ page }) => {
    const before = await boxOf(blockNamed(page, 'DB'))

    await drag(page, await emptyFloorPoint(page), { x: 120, y: 60 })

    await expect(async () => {
      const after = await boxOf(blockNamed(page, 'DB'))
      expect(after.x - before.x).toBeCloseTo(120, 0)
      expect(after.y - before.y).toBeCloseTo(60, 0)
    }).toPass()
  })

  test('AC-3 휠로 확대·축소하고, 확대의 끝(0.25배~2배)에서 멈춘다', async ({ page }) => {
    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y)

    for (let i = 0; i < 20; i += 1) await page.mouse.wheel(0, -400)
    await expect(async () => {
      expect((await boxOf(blockNamed(page, '사용자'))).width).toBeCloseTo(BLOCK_W * MAX_ZOOM, 0)
    }).toPass()

    for (let i = 0; i < 40; i += 1) await page.mouse.wheel(0, 400)
    await expect(async () => {
      expect((await boxOf(blockNamed(page, '사용자'))).width).toBeCloseTo(BLOCK_W * MIN_ZOOM, 0)
    }).toPass()
  })

  test('AC-3 밀고 확대해서 요소가 화면 밖으로 나가도 "전체 보기"를 누르면 모든 요소가 캔버스 안에 들어온다', async ({
    page,
  }) => {
    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y)
    for (let i = 0; i < 10; i += 1) await page.mouse.wheel(0, -400)
    await drag(page, floor, { x: 600, y: 300 })
    await expect(async () => expect(await allInside(page)).toBe(false)).toPass()

    await page.getByRole('button', { name: '전체 보기' }).click()

    await expect(async () => expect(await allInside(page)).toBe(true)).toPass()
  })

  test('AC-4 요소를 끌어도 자리가 바뀌지 않는다(요소끼리의 거리가 그대로다)', async ({ page }) => {
    const distance = async () => {
      const [api, db] = await Promise.all([boxOf(blockNamed(page, 'API 서버')), boxOf(blockNamed(page, 'DB'))])
      return { x: db.x - api.x, y: db.y - api.y }
    }
    const before = await distance()
    const api = await boxOf(blockNamed(page, 'API 서버'))

    await drag(page, { x: api.x + api.width / 2, y: api.y + api.height / 2 }, { x: 80, y: 140 })

    expect(await distance()).toEqual(before)
  })

  test('AC-4 연결 선이 붙는 자리에서 다른 요소로 끌어도 연결이 새로 생기지 않는다', async ({ page }) => {
    // 붙는 자리는 보이지 않는 점이라 역할·글자가 없다. React Flow 가 다는 속성으로 찾는다(PLAYBOOK "요소 찾기"의 예외)
    const port = await canvasOf(page)
      .locator('[data-nodeid="alb"][data-handleid="out-right"]')
      .evaluate((handle) => {
        const rect = handle.getBoundingClientRect()
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      })
    const queue = await boxOf(blockNamed(page, '큐'))

    await page.mouse.move(port.x, port.y)
    await page.mouse.down()
    await page.mouse.move(queue.x + queue.width / 2, queue.y + queue.height / 2, { steps: 8 })
    // 이을 수 있다면 끄는 동안 React Flow 가 잇는 중인 선을 그린다(역할이 없는 그림이라 React Flow 의 이름으로 찾는다)
    await expect(canvasOf(page).locator('.react-flow__connectionline')).toHaveCount(0)
    await page.mouse.up()

    await expect(canvasOf(page).getByRole('img', { name: /^(호출|넣기|꺼내기):/ })).toHaveCount(7)
  })

  test('AC-4 요소를 골라 지울 수 없다(누른 뒤 Delete·Backspace 를 눌러도 그대로)', async ({ page }) => {
    // 요소를 고를 수 없어 React Flow 가 요소의 포인터 이벤트를 끈다. 그 자리를 눌러 본다(고를 수 있었다면 골라진다)
    const db = await boxOf(blockNamed(page, 'DB'))
    await page.mouse.click(db.x + db.width / 2, db.y + db.height / 2)
    await page.keyboard.press('Delete')
    await page.keyboard.press('Backspace')

    await expect(blocksOf(page)).toHaveCount(ELEMENT_NAMES.length)
    await expect(canvasOf(page).getByRole('img', { name: /^(호출|넣기|꺼내기):/ })).toHaveCount(7)
  })

  test('Tab 은 요소 블록마다 한 번씩 멈춘다(React Flow 가 블록을 감싸며 한 번 더 멈추지 않는다)', async ({
    page,
  }) => {
    await blockNamed(page, '사용자').focus()

    for (const name of ELEMENT_NAMES.slice(1)) {
      await page.keyboard.press('Tab')
      await expect(blockNamed(page, name)).toBeFocused()
    }
  })

  test('화면 폭 390 에서 가로로 넘치지 않고 모든 요소가 캔버스 안에 들어온다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(blocksOf(page)).toHaveCount(ELEMENT_NAMES.length)

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await expect(async () => expect(await allInside(page)).toBe(true)).toPass()
  })
})
