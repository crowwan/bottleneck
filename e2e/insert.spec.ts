import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, blocksOf, type Box, boxOf, canvasOf, cardOf, noticeOf, opened, openFromMenu, openGroup, paletteButton } from './docPage'

// SPEC-015 끼워 넣기 가운데 실제 배치와 끌기가 있어야 확인되는 것: 놓기 조각에서 끌어 연결 위에 놓기, 끄는 동안의 파란 연결과 안내,
// 캔버스의 블록을 끌어 끼우기, 겹칠 때의 자리. 명령의 규칙은 src/edit/commands.test.ts, 숫자 키는 src/AppDigitPlace.test.tsx.
// 선은 이름 있는 연결 안에서 식별자로 찾는다(PLAYBOOK "요소 찾기"의 예외)

type Point = { x: number; y: number }

const API_TO_DB = '호출: API 서버에서 DB까지'
const ALB_TO_API = '호출: ALB에서 API 서버까지'
const HINT = '놓으면 API 서버와 DB 사이에 끼워집니다'

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

function lineOf(page: Page, name: string): Locator {
  return connectionNamed(page, name).getByTestId('connection')
}

// 놓으면 끼워질 연결들(파란 길)
function insertableLines(page: Page): Locator {
  return canvasOf(page).locator('.connection-line[data-insertable="true"]')
}

// 끄는 동안의 안내 한 줄. 이 테스트들에서는 이을 수 없는 이유가 뜨지 않는다
function hintOf(page: Page): Locator {
  return canvasOf(page).getByRole('status').filter({ hasText: /./ })
}

function undoOf(page: Page): Locator {
  return page.getByRole('button', { name: '되돌리기' })
}

function centerOf(box: Box): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// 선의 가운데에서 선과 직각으로 away(캔버스의 px)만큼 떨어진 화면의 점
async function besideLine(page: Page, name: string, away = 0): Promise<Point> {
  return lineOf(page, name).evaluate((line, distance) => {
    if (!(line instanceof SVGPathElement)) throw new Error('선이 아니다')
    const matrix = line.getScreenCTM()
    if (matrix === null) throw new Error('화면에 그려지지 않았다')
    const length = line.getTotalLength()
    const [from, to, middle] = [0, length, length / 2].map((at) => line.getPointAtLength(at))
    const { x, y } = new DOMPoint(middle.x - ((to.y - from.y) / length) * distance, middle.y + ((to.x - from.x) / length) * distance).matrixTransform(matrix)
    return { x, y }
  }, away)
}

// 놓기 조각의 종류를 to 까지 끈다(아직 놓지 않는다)
async function dragKind(page: Page, kind: string, to: Point): Promise<void> {
  const from = centerOf(await boxOf(paletteButton(page, kind)))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
}

// 블록을 to 까지 끈다(아직 놓지 않는다)
async function dragBlock(page: Page, name: string, to: Point): Promise<void> {
  const from = centerOf(await boxOf(blockNamed(page, name)))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
}

async function expectSelected(page: Page, name: string): Promise<void> {
  await expect(blockNamed(page, name)).toHaveAccessibleName(/, 고름$/)
  await expect(cardOf(page)).toBeVisible()
}

// 캐시를 아래 빈 바닥에 따로 놓는다(이어진 것이 없는 블록)
async function placeLooseCache(page: Page): Promise<void> {
  const db = await boxOf(blockNamed(page, 'DB'))
  await dragKind(page, '캐시', { x: db.x - 40, y: db.y + 220 })
  await page.mouse.up()
  await expectSelected(page, 'ElastiCache')
}

function contains(box: Box, { x, y }: Point): boolean {
  return x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height
}

function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  await opened(page)
  await openFromMenu(page, 'API 서버 + DB')
  await expect(blocksOf(page)).toHaveCount(4)
})

test.describe('SPEC-015 끼워 넣기 — 놓기 조각에서', () => {
  test('AC-12 · AC-14 캐시를 끌어 API 서버 → DB 위로 가져가면 그 연결만 파랗고 안내가 뜨며, 놓으면 그 사이에 끼워진다', async ({ page }) => {
    await dragKind(page, '캐시', await besideLine(page, API_TO_DB))

    await expect(hintOf(page)).toHaveText(HINT)
    await expect(insertableLines(page)).toHaveCount(1)
    await expect(lineOf(page, API_TO_DB)).toHaveAttribute('data-insertable', 'true')
    await expect(lineOf(page, API_TO_DB)).toHaveCSS('stroke', 'rgb(29, 78, 216)')
    // 끌고 있는 요소는 길보다 넓어 덮으므로 옅어져 길이 비치고, 안내는 그 요소에 가려지지 않는다
    await expect(page.locator('.drag-ghost')).toHaveCSS('opacity', '0.4')
    expect(intersects(await boxOf(hintOf(page)), await boxOf(page.locator('.drag-ghost')))).toBe(false)

    await page.mouse.up()

    await expect(connectionNamed(page, '호출: API 서버에서 ElastiCache까지')).toHaveCount(1)
    await expect(connectionNamed(page, '호출: ElastiCache에서 DB까지')).toHaveCount(1)
    await expect(connectionNamed(page, API_TO_DB)).toHaveCount(0)
    await expectSelected(page, 'ElastiCache')
    await expect(insertableLines(page)).toHaveCount(0)
    await expect(hintOf(page)).toHaveCount(0)
  })

  test('AC-14 끼울 수 없는 연결 위에서는 파랗지도 안내가 뜨지도 않고, 놓으면 따로 놓인다', async ({ page }) => {
    const from = await besideLine(page, API_TO_DB)
    await dragKind(page, '캐시', from)
    await expect(insertableLines(page)).toHaveCount(1)
    // 같은 끌기로 끼울 수 없는 연결(ALB → API 서버)로 옮기면 꺼진다
    const other = await besideLine(page, ALB_TO_API)
    await page.mouse.move(other.x, other.y, { steps: 5 })
    await expect(insertableLines(page)).toHaveCount(0)
    await expect(hintOf(page)).toHaveCount(0)
    await expect(page.locator('.drag-ghost')).toHaveCSS('opacity', '1')

    await page.mouse.up()

    await expectSelected(page, 'ElastiCache')
    await expect(blocksOf(page)).toHaveCount(5)
    await expect(connectionNamed(page, ALB_TO_API)).toHaveCount(1)
    await expect(connectionNamed(page, '.*ElastiCache')).toHaveCount(0)
  })

  test('AC-14 "연결 위"는 누르는 자리와 같다: 길의 가장자리에서 8px 까지이고, 블록이 덮은 곳은 아니다', async ({ page }) => {
    // 예시의 초당 200 이 길의 굵기가 될 때까지(처음에는 가는 선이고 150ms 에 걸쳐 굵어진다)
    const width = 6.2
    await expect(lineOf(page, API_TO_DB)).toHaveCSS('stroke-width', `${width}px`)
    await dragKind(page, '캐시', await besideLine(page, API_TO_DB, width / 2 + 7))
    await expect(insertableLines(page)).toHaveCount(1)

    const outside = await besideLine(page, API_TO_DB, width / 2 + 10)
    await page.mouse.move(outside.x, outside.y)
    await expect(insertableLines(page)).toHaveCount(0)

    const back = await besideLine(page, API_TO_DB)
    await page.mouse.move(back.x, back.y)
    await expect(insertableLines(page)).toHaveCount(1)
    const db = centerOf(await boxOf(blockNamed(page, 'DB')))
    await page.mouse.move(db.x, db.y)
    await expect(insertableLines(page)).toHaveCount(0)
  })

  test('Esc 로 그만두거나 조각 위에 놓으면 표시가 꺼지고 아무것도 놓이지 않는다', async ({ page }) => {
    await dragKind(page, '캐시', await besideLine(page, API_TO_DB))
    await expect(insertableLines(page)).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(insertableLines(page)).toHaveCount(0)
    await page.mouse.up()

    await dragKind(page, '캐시', await besideLine(page, API_TO_DB))
    await expect(insertableLines(page)).toHaveCount(1)
    const piece = centerOf(await boxOf(paletteButton(page, '큐')))
    await page.mouse.move(piece.x, piece.y, { steps: 5 })
    await expect(insertableLines(page)).toHaveCount(0)
    await page.mouse.up()

    await expect(blocksOf(page)).toHaveCount(4)
    await expect(connectionNamed(page, API_TO_DB)).toHaveCount(1)
    await expect(undoOf(page)).toBeDisabled()
  })

  test('AC-13 · AC-15 앞쪽 연결이 타임아웃 · 재시도를 물려받고, 되돌리기 한 번에 연결의 설정까지 돌아온다', async ({ page }) => {
    const line = await besideLine(page, API_TO_DB)
    await page.mouse.click(line.x, line.y)
    await expect(cardOf(page)).toBeVisible()
    await openGroup(page, '호출')
    const timeout = cardOf(page).getByRole('textbox', { name: '타임아웃' })
    const original = await timeout.inputValue()
    await timeout.fill('7')
    await timeout.press('Enter')
    await expect(timeout).toHaveValue('7')

    await dragKind(page, '캐시', await besideLine(page, API_TO_DB))
    await expect(hintOf(page)).toHaveText(HINT)
    await page.mouse.up()
    await expectSelected(page, 'ElastiCache')

    const timeoutOf = async (name: string): Promise<string> => {
      const { x, y } = await besideLine(page, name)
      await page.mouse.click(x, y)
      await expect(connectionNamed(page, `${name}, 고름`)).toHaveCount(1)
      return timeout.inputValue()
    }
    expect(await timeoutOf('호출: API 서버에서 ElastiCache까지')).toBe('7')
    expect(await timeoutOf('호출: ElastiCache에서 DB까지')).toBe(original)

    await undoOf(page).click()
    await expect(blocksOf(page)).toHaveCount(4)
    expect(await timeoutOf(API_TO_DB)).toBe('7')
  })

  test('AC-18 끼운 요소는 앞뒤 블록의 아래, 제 틀 안에 겹치지 않게 놓이고(SPEC-016) 다른 블록은 움직이지 않는다', async ({ page }) => {
    const names = ['사용자', 'ALB', 'API 서버', 'DB']
    const boxes = () => Promise.all(names.map((name) => boxOf(blockNamed(page, name))))
    const before = await boxes()

    await dragKind(page, '캐시', await besideLine(page, API_TO_DB))
    await expect(hintOf(page)).toHaveText(HINT)
    await page.mouse.up()
    await expectSelected(page, 'ElastiCache')

    const after = await boxes()
    expect(after).toEqual(before)
    const cache = await boxOf(blockNamed(page, 'ElastiCache'))
    for (const box of after) expect(intersects(cache, box)).toBe(false)
    const [api, db] = after.slice(-2).map(centerOf)
    // 한가운데의 바로 아래는 프라이빗 서브넷과 겹쳐, 데이터 서브넷 안으로 온다
    expect(centerOf(cache).x).toBeGreaterThan((api.x + db.x) / 2)
    expect(centerOf(cache).x).toBeLessThanOrEqual(db.x)
    expect(centerOf(cache).y).toBeGreaterThan(db.y)
  })
})

test.describe('SPEC-015 끼워 넣기 — 캔버스의 블록', () => {
  test('AC-16 이어진 것이 없는 블록을 연결 위로 끌어 놓으면 끼워지고, 되돌리기 한 번에 끌기 전으로 돌아간다', async ({ page }) => {
    await placeLooseCache(page)
    const start = await boxOf(blockNamed(page, 'ElastiCache'))

    await dragBlock(page, 'ElastiCache', await besideLine(page, API_TO_DB))
    await expect(hintOf(page)).toHaveText(HINT)
    await expect(lineOf(page, API_TO_DB)).toHaveAttribute('data-insertable', 'true')
    const dragged = canvasOf(page).locator('.element-node').filter({ has: page.getByRole('group', { name: /^ElastiCache,/ }) })
    await expect(dragged).toHaveCSS('opacity', '0.4')
    expect(intersects(await boxOf(hintOf(page)), await boxOf(blockNamed(page, 'ElastiCache')))).toBe(false)
    await page.mouse.up()

    await expect(connectionNamed(page, '호출: API 서버에서 ElastiCache까지')).toHaveCount(1)
    await expect(connectionNamed(page, '호출: ElastiCache에서 DB까지')).toHaveCount(1)
    await expect(connectionNamed(page, API_TO_DB)).toHaveCount(0)
    await expect(blocksOf(page)).toHaveCount(5)
    await expect(insertableLines(page)).toHaveCount(0)

    await undoOf(page).click()
    await expect(connectionNamed(page, API_TO_DB)).toHaveCount(1)
    await expect(connectionNamed(page, '.*ElastiCache')).toHaveCount(0)
    await expect.poll(() => boxOf(blockNamed(page, 'ElastiCache'))).toEqual(start)
  })

  test('AC-16 이미 이어진 블록을 연결 위로 끌면 파랗게 되지 않고 옮겨지기만 한다', async ({ page }) => {
    // ALB 는 사용자 → ALB → API 서버 로 이어져 있다. API 서버 → DB 위로 끌어 놓는다
    const before = await boxOf(blockNamed(page, 'ALB'))
    const to = await besideLine(page, API_TO_DB)
    await dragBlock(page, 'ALB', to)
    await expect.poll(async () => (await boxOf(blockNamed(page, 'ALB'))).x).toBeGreaterThan(before.x + 100)
    await expect(insertableLines(page)).toHaveCount(0)
    await expect(hintOf(page)).toHaveCount(0)
    await page.mouse.up()

    await expect(connectionNamed(page, API_TO_DB)).toHaveCount(1)
    await expect(connectionNamed(page, ALB_TO_API)).toHaveCount(1)
    await expect(connectionNamed(page, '호출')).toHaveCount(3)
  })

  test('연결 위를 지나 조각 위에서 놓은 블록은 끼워지지 않는다', async ({ page }) => {
    await placeLooseCache(page)
    await dragBlock(page, 'ElastiCache', await besideLine(page, API_TO_DB))
    await expect(insertableLines(page)).toHaveCount(1)
    const piece = centerOf(await boxOf(paletteButton(page, '큐')))
    await page.mouse.move(piece.x, piece.y, { steps: 5 })
    await expect(insertableLines(page)).toHaveCount(0)
    await page.mouse.up()

    await expect(connectionNamed(page, API_TO_DB)).toHaveCount(1)
    await expect(connectionNamed(page, '.*ElastiCache')).toHaveCount(0)
  })
})

test('SPEC-015 AC-14 넘치는 길도 끼울 수 있으면 파래지고, 빨간 줄은 그 위에 그대로 있다', async ({ page }) => {
  const traffic = page.getByLabel('사용자 초당 요청 수')
  await traffic.fill('800')
  await traffic.press('Enter')
  const strip = canvasOf(page).locator('.overflow-strip')
  await expect(strip).toHaveCount(1)

  await dragKind(page, '캐시', await besideLine(page, API_TO_DB))

  await expect(lineOf(page, API_TO_DB)).toHaveCSS('stroke', 'rgb(29, 78, 216)')
  await expect(strip).toHaveCount(1)
  await expect(strip).toHaveCSS('stroke', 'rgb(200, 30, 30)')
  await page.mouse.up()
  await expect(connectionNamed(page, '호출: API 서버에서 ElastiCache까지')).toHaveCount(1)
})

test('SPEC-015 AC-12 구성도의 틀(서브넷)의 면 위를 지나는 연결에도 끼워진다', async ({ page }) => {
  await openFromMenu(page, '큐로 나눈 비동기 작업')
  await opened(page)
  // 틀은 역할이 없는 그림이라 이름표를 감싼 네모로 찾는다
  const subnet = canvasOf(page).getByText('프라이빗 서브넷', { exact: true }).locator('..')
  // 선 위의 점 가운데 서브넷 안에 드는 것
  const points = await lineOf(page, ALB_TO_API).evaluate((line) => {
    if (!(line instanceof SVGPathElement)) throw new Error('선이 아니다')
    const matrix = line.getScreenCTM()
    if (matrix === null) throw new Error('화면에 그려지지 않았다')
    return [0.5, 0.6, 0.7, 0.8].map((part) => {
      const at = line.getPointAtLength(line.getTotalLength() * part)
      const { x, y } = new DOMPoint(at.x, at.y).matrixTransform(matrix)
      return { x, y }
    })
  })
  const box = await boxOf(subnet)
  const inside = points.find((point) => contains(box, point))
  if (inside === undefined) throw new Error('서브넷 안을 지나지 않는다')

  await dragKind(page, '컴퓨트', inside)
  await expect(hintOf(page)).toHaveText('놓으면 ALB와 API 서버 사이에 끼워집니다')
  await expect(insertableLines(page)).toHaveCount(1)
  await page.mouse.up()

  await expect(connectionNamed(page, '호출: ALB에서 EKS까지')).toHaveCount(1)
  await expect(connectionNamed(page, '호출: EKS에서 API 서버까지')).toHaveCount(1)
  await expect(connectionNamed(page, ALB_TO_API)).toHaveCount(0)
})

test('SPEC-015 AC-17 연결을 고르고 숫자 키를 누르면 끼워지고, 끼울 수 없으면 알림만 뜬다', async ({ page }) => {
  const line = await besideLine(page, API_TO_DB)
  await page.mouse.click(line.x, line.y)
  await expect(connectionNamed(page, `${API_TO_DB}, 고름`)).toHaveCount(1)
  await expect(cardOf(page)).toBeVisible()

  await page.keyboard.press('4')
  await expect(noticeOf(page).filter({ hasText: /./ })).toHaveText('API 서버와 DB 사이에 큐는 끼울 수 없습니다')
  await expect(blocksOf(page)).toHaveCount(4)
  await expect(undoOf(page)).toBeDisabled()

  await page.keyboard.press('5')
  await expectSelected(page, 'ElastiCache')
  await expect(blockNamed(page, 'ElastiCache')).toBeFocused()
  await expect(connectionNamed(page, '호출: API 서버에서 ElastiCache까지')).toHaveCount(1)
  await expect(connectionNamed(page, '호출: ElastiCache에서 DB까지')).toHaveCount(1)
})
