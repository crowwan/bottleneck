import { expect, test, type Locator, type Page } from '@playwright/test'
import { importFile } from './docPage'

// 올리면 뜨는 정보를 실제 배치에서 본다: 포인터 옆 간격, 따라오기, 화면 끝에서 뒤집힘(화면 밖으로 나가지 않음),
// 키보드 포커스·Esc, 터치, 그리고 블록이 포인터를 받아도 캔버스 밀기·확대가 그대로인지.
// 기다림은 시간에 기대지 않는다: 화면이 바뀔 때까지 단언을 다시 해 보는 toPass·toBeVisible·toBeHidden 만 쓴다

// 포인터와 뜬 것 사이(--tip-gap), 화면 끝 여백(--tip-edge)
const GAP = 16
const EDGE = 8

type Box = { x: number; y: number; width: number; height: number }
type Point = { x: number; y: number }

function canvasOf(page: Page): Locator {
  return page.getByRole('region', { name: '캔버스' })
}

function blockNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('group', { name: new RegExp(`^${name},`) })
}

function tipOf(page: Page): Locator {
  return page.getByRole('tooltip')
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('화면에 그려지지 않았다')
  return box
}

// 뜬 것의 자리는 정수 px 로 반올림해 놓는다(흐릿하지 않게). 포인터·블록 자리는 소수일 수 있어 1px 까지 본다
function expectNear(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1)
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function viewportOf(page: Page): Promise<{ width: number; height: number }> {
  const size = page.viewportSize()
  if (size === null) throw new Error('화면 크기가 없다')
  return size
}

// 뜬 것이 화면 안에 다 들어오는가(끝 여백까지)
async function expectInsideViewport(page: Page): Promise<void> {
  const viewport = await viewportOf(page)
  const tip = await boxOf(tipOf(page))
  expect(tip.x).toBeGreaterThanOrEqual(EDGE - 0.5)
  expect(tip.y).toBeGreaterThanOrEqual(EDGE - 0.5)
  expect(tip.x + tip.width).toBeLessThanOrEqual(viewport.width - EDGE + 0.5)
  expect(tip.y + tip.height).toBeLessThanOrEqual(viewport.height - EDGE + 0.5)
}

// 요소가 없는 바닥의 한 점(캔버스 왼쪽 위 가까이)
async function emptyFloorPoint(page: Page): Promise<Point> {
  const canvas = await boxOf(canvasOf(page))
  return { x: canvas.x + 24, y: canvas.y + 24 }
}

async function drag(page: Page, from: Point, by: Point): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(canvasOf(page).getByRole('group')).toHaveCount(8)
})

test.describe('SPEC-002 흐름 보기 — 올리면 뜨는 정보', () => {
  test('AC-20 요소에 포인터를 올리면 포인터의 오른쪽 아래에 뜨고, 움직이면 따라오고, 벗어나면 사라진다', async ({ page }) => {
    const user = centerOf(await boxOf(blockNamed(page, '사용자')))

    await page.mouse.move(user.x, user.y)
    await expect(tipOf(page)).toBeVisible()
    await expect(tipOf(page)).toContainText('발생원 · 사용자')
    await expect(blockNamed(page, '사용자')).toHaveAttribute('aria-describedby', /.+/)
    let tip = await boxOf(tipOf(page))
    expectNear(tip.x, user.x + GAP)
    expectNear(tip.y, user.y + GAP)

    await page.mouse.move(user.x + 20, user.y - 10)
    await expect(async () => {
      tip = await boxOf(tipOf(page))
      expectNear(tip.x, user.x + 20 + GAP)
      expectNear(tip.y, user.y - 10 + GAP)
    }).toPass()

    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y)
    await expect(tipOf(page)).toBeHidden()
  })

  test('AC-21 화면 폭 390 에서도 뜬 것이 화면 밖으로 나가지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    // 좁은 화면은 왼쪽부터 보인다. 오른쪽 끝 요소(DB, 외부 AI API)까지 화면에 들이려고 전체를 맞춘다.
    // 요소를 재기 전(블록이 숨겨져 있음)에 누르면 맞출 것이 없으니 블록이 보인 뒤에 누른다
    await expect(blockNamed(page, '사용자')).toBeVisible()
    await page.getByRole('button', { name: '전체 보기' }).click()
    // 캔버스가 다 움직인 뒤에 올린다(캔버스가 움직이면 떠 있는 것이 닫힌다)
    await expect(async () => {
      const db = await boxOf(blockNamed(page, 'DB'))
      expect(db.x + db.width).toBeLessThanOrEqual(390)
    }).toPass()
    for (const name of ['사용자', 'DB', '외부 AI API']) {
      const block = centerOf(await boxOf(blockNamed(page, name)))
      await page.mouse.move(block.x, block.y)
      await expect(tipOf(page)).toContainText(name)
      await expectInsideViewport(page)
    }
  })

  test('AC-22 종류마다 "값 목록" 표의 줄이 보인다', async ({ page }) => {
    const expected: Record<string, string[]> = {
      사용자: ['보내는 양', '응답 시간', '오류율'],
      ALB: ['들어오는 양', '처리 한도', '사용률'],
      'API 서버': ['들어오는 양', '처리 한도', '사용률', '쌓임', '응답 시간', '파드', '노드'],
      큐: ['들어오는 양', '꺼내 가는 양', '쌓임', '대기 시간', '기다려도 되는 시간'],
      캐시: ['들어오는 양', '처리 한도', '사용률', '적중률'],
      DB: ['들어오는 양', '처리 한도', '사용률', '쌓임', '응답 시간'],
      '외부 AI API': ['들어오는 양', '한도', '사용률'],
    }
    for (const [name, rows] of Object.entries(expected)) {
      const block = centerOf(await boxOf(blockNamed(page, name)))
      await page.mouse.move(block.x, block.y)
      await expect(tipOf(page).getByRole('term')).toHaveText(rows)
    }
  })

  test('AC-22 떠 있는 동안 값이 바뀐다(포인터를 둔 채 숫자 칸으로 트래픽을 올린다)', async ({ page }) => {
    const queue = centerOf(await boxOf(blockNamed(page, '큐')))
    await page.mouse.move(queue.x, queue.y)
    const incoming = tipOf(page).getByRole('definition').first()
    await expect(incoming).toHaveText('초당 10')

    // 숫자 칸은 포인터를 옮기지 않고 키보드로 채운다(포인터는 큐 위에 그대로)
    await page.getByRole('textbox', { name: '사용자 초당 요청 수' }).fill('1000')
    await page.keyboard.press('Enter')

    await expect(incoming).toHaveText('초당 20')
    await expect(tipOf(page)).toContainText('큐 · SQS')
  })

  test('AC-23 따라 무너진 요소에는 "원인" 줄에 원인 요소의 이름이 보인다(초당 1,500 의 API 서버)', async ({ page }) => {
    await page.getByRole('textbox', { name: '사용자 초당 요청 수' }).fill('1500')
    await page.keyboard.press('Enter')
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/^API 서버, 따라 무너짐,/)

    const api = centerOf(await boxOf(blockNamed(page, 'API 서버')))
    await page.mouse.move(api.x, api.y)

    await expect(tipOf(page).getByRole('term').last()).toHaveText('원인')
    await expect(tipOf(page).getByRole('definition').last()).toHaveText('DB')
  })

  test('AC-24 키보드로 요소에 포커스를 주면 블록 옆에 뜨고, Esc 로 닫히고, 나갔다 돌아오면 다시 뜬다', async ({ page }) => {
    await blockNamed(page, '사용자').focus()
    await page.keyboard.press('Tab')
    await expect(blockNamed(page, 'ALB')).toBeFocused()

    await expect(tipOf(page)).toContainText('로드 밸런서 · ALB')
    const alb = await boxOf(blockNamed(page, 'ALB'))
    const tip = await boxOf(tipOf(page))
    expectNear(tip.x, alb.x + alb.width + GAP)
    expectNear(tip.y, alb.y + GAP)
    await expect(tipOf(page)).toHaveCount(1)

    await page.keyboard.press('Escape')
    await expect(tipOf(page)).toBeHidden()
    await expect(blockNamed(page, 'ALB')).toBeFocused()

    await page.keyboard.press('Tab')
    await expect(tipOf(page)).toContainText('Deployment · EKS')
    await page.keyboard.press('Shift+Tab')
    await expect(tipOf(page)).toContainText('로드 밸런서 · ALB')
  })

  test('키보드 포커스로 뜬 것은 캔버스를 확대하면(블록이 옮겨 가면) 사라진다', async ({ page }) => {
    await blockNamed(page, '사용자').focus()
    await page.keyboard.press('Tab')
    await expect(tipOf(page)).toContainText('로드 밸런서 · ALB')

    const floor = await emptyFloorPoint(page)
    await page.mouse.move(floor.x, floor.y)
    await page.mouse.wheel(0, -400)

    await expect(tipOf(page)).toBeHidden()
    await expect(blockNamed(page, 'ALB')).toBeFocused()
  })

  test('포인터로 뜬 것도 포인터를 움직이지 않고 휠로 확대하면 사라지고, 포인터를 움직이면 그 자리의 요소가 다시 뜬다', async ({
    page,
  }) => {
    const db = centerOf(await boxOf(blockNamed(page, 'DB')))
    await page.mouse.move(db.x, db.y)
    await expect(tipOf(page)).toContainText('DB · RDS 작게')

    await page.mouse.wheel(0, 400)
    await expect(tipOf(page)).toBeHidden()

    const after = centerOf(await boxOf(blockNamed(page, 'DB')))
    await page.mouse.move(after.x, after.y)
    await expect(tipOf(page)).toContainText('DB · RDS 작게')
  })

})

// 파드가 최대 30 까지 만들어진 뒤 그대로 있는 구성: 빈자리 둘을 채운 파드는 끝내 뜨는 중이고, 나머지 14 는 끝내 뜨지 않는 노드를 기다린다
const GROWING = {
  version: 3,
  name: '늘리는 중',
  duration: 300,
  elements: [
    { id: 'user', kind: 'source', product: 'user', name: '사용자', x: 0, y: 0, settings: { requestsPerSecond: 5000, shape: 'flat' } },
    {
      id: 'api',
      kind: 'compute',
      product: 'eks',
      name: 'API 서버',
      x: 200,
      y: 0,
      settings: {
        count: 14,
        concurrency: 8,
        workTime: 0.06,
        autoscale: { enabled: true, min: 2, max: 30, targetUtilization: 0.7, interval: 0.1, startupTime: 9999 },
        nodes: { podsPerNode: 4, min: 1, max: 10, startupTime: 9999 },
      },
    },
  ],
  connections: [{ id: 'c1', from: 'user', to: 'api', share: 1, timeout: 3, retries: 0 }],
}

test.describe('SPEC-006 클러스터 펼쳐 보기 — 올리면 뜨는 정보', () => {
  test('AC-16 배지가 블록과 같은 "늘리는 중"이고, 파드 줄이 가장 길어 값이 두 줄이 되어도 말과 수가 갈라지지 않고 다른 줄은 한 줄이다', async ({ page }) => {
    await importFile(page, { name: 'growing.json', text: JSON.stringify(GROWING) })
    await expect(blockNamed(page, 'API 서버')).toHaveAccessibleName(/^API 서버, 늘리는 중,/)
    const api = centerOf(await boxOf(blockNamed(page, 'API 서버')))
    await page.mouse.move(api.x, api.y)

    const tip = tipOf(page)
    await expect(tip.getByText('늘리는 중', { exact: true })).toBeVisible()
    await expect(tip.getByRole('definition').filter({ hasText: 'Pending' })).toHaveText('14 · ContainerCreating 2 · Pending 14')
    await expect(tip.getByRole('definition').last()).toHaveText('4 · 뜨는 중 4')
    // 값이 긴 줄이 다른 줄의 이름을 좁혀 두 줄로 만들지 않는다: 파드의 값 말고는 이름과 값의 높이가 모두 한 줄이다
    const pods = tip.getByRole('definition').filter({ hasText: 'Pending' })
    const heights = await tip.locator('dt, dd').evaluateAll((cells) => cells.filter((cell) => !cell.parentElement?.textContent?.includes('Pending')).map((cell) => Math.round(cell.getBoundingClientRect().height)))
    expect(new Set(heights).size).toBe(1)
    // 파드의 값은 두 줄까지이고, 말 하나와 그 수는 같은 줄에 있다(SPEC-010 AC-32)
    expect((await boxOf(pods)).height).toBeLessThanOrEqual(heights[0] * 2 + 1)
    const lines = await pods.evaluate((cell) => {
      const text = cell.firstChild
      if (!(text instanceof Text)) throw new Error('값에 글자가 없다')
      return ['ContainerCreating\u00a02', 'Pending\u00a014'].map((part) => {
        const range = document.createRange()
        range.setStart(text, text.data.indexOf(part))
        range.setEnd(text, text.data.indexOf(part) + part.length)
        return range.getClientRects().length
      })
    })
    expect(lines).toEqual([1, 1])
  })
})

test.describe('SPEC-002 흐름 보기 — 올리면 뜨는 정보(터치)', () => {
  test.use({ hasTouch: true })

  test('AC-24 터치로 요소를 누르면 뜨고, 다른 곳을 누르면 사라진다', async ({ page }) => {
    const db = centerOf(await boxOf(blockNamed(page, 'DB')))

    await page.touchscreen.tap(db.x, db.y)
    await expect(tipOf(page)).toContainText('DB · RDS 작게')
    await expectInsideViewport(page)

    const floor = await emptyFloorPoint(page)
    await page.touchscreen.tap(floor.x, floor.y)
    await expect(tipOf(page)).toBeHidden()
  })
})

// 좁은 화면(폭 759, SPEC-003 AC-3)은 SPEC-002 화면 그대로다: 블록을 끌면 캔버스가 밀리고, 캔버스가 화면 오른쪽 끝까지 닿는다.
// 넓은 화면에서는 블록을 끌면 블록이 옮겨지고(e2e/edit.spec.ts), 캔버스 오른쪽에 설정 패널이 있어 화면 끝에 블록을 둘 수 없다
test.describe('SPEC-002 흐름 보기 — 올리면 뜨는 정보(좁은 화면, 폭 759)', () => {
  test.use({ viewport: { width: 759, height: 720 } })

  test('AC-21 화면 오른쪽·아래 끝 가까이에서는 포인터의 왼쪽·위로 뒤집혀 화면 밖으로 나가지 않는다', async ({ page }) => {
    const viewport = await viewportOf(page)
    const canvas = await boxOf(canvasOf(page))
    // API 서버의 가운데를 캔버스 오른쪽 아래 구석 가까이로 민다. 캔버스 아래에 그래프 띠의 머리 줄과 조작 줄이 있어(SPEC-005)
    // 뜬 것이 짧은 요소는 뒤집지 않아도 화면에 든다. 줄이 가장 많은 컴퓨트로 본다. 구석 바로 위에는 React Flow 글자표시가 있어 그만큼 비켜 둔다
    const api = centerOf(await boxOf(blockNamed(page, 'API 서버')))
    const corner = { x: viewport.width - 80, y: canvas.y + canvas.height - 60 }
    await drag(page, await emptyFloorPoint(page), { x: corner.x - api.x, y: corner.y - api.y })
    await expect(async () => {
      expectNear(centerOf(await boxOf(blockNamed(page, 'API 서버'))).x, corner.x)
    }).toPass()

    await page.mouse.move(corner.x, corner.y)

    await expect(tipOf(page)).toContainText('API 서버Deployment')
    const tip = await boxOf(tipOf(page))
    expectNear(tip.x + tip.width, corner.x - GAP)
    expectNear(tip.y + tip.height, corner.y - GAP)
    await expectInsideViewport(page)
  })

  test('AC-3 블록이 포인터를 받아도 블록 위에서 끌면 캔버스가 밀리고(요소는 그대로), 휠로 확대된다', async ({ page }) => {
    // 좁은 화면은 0.88배에서 왼쪽부터 보여 오른쪽 끝(DB)은 밀면 화면 밖으로 나간다. 왼쪽의 ALB 로 본다
    const before = await boxOf(blockNamed(page, 'ALB'))
    const api = centerOf(await boxOf(blockNamed(page, 'API 서버')))

    await drag(page, api, { x: 80, y: 40 })
    await expect(async () => {
      const after = await boxOf(blockNamed(page, 'ALB'))
      expect(after.x - before.x).toBeCloseTo(80, 0)
      expect(after.y - before.y).toBeCloseTo(40, 0)
    }).toPass()

    const alb = centerOf(await boxOf(blockNamed(page, 'ALB')))
    await page.mouse.move(alb.x, alb.y)
    await page.mouse.wheel(0, -400)
    await expect(async () => {
      expect((await boxOf(blockNamed(page, 'ALB'))).width).toBeGreaterThan(before.width + 1)
    }).toPass()
  })
})
