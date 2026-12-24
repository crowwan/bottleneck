import { expect, test, type Locator, type Page } from '@playwright/test'
import { blockNamed, boxOf, canvasOf, importFile, opened, openFromMenu, type Box } from './docPage'

// 길의 굵기를 실제 브라우저(빌드 결과)에서 본다: 식의 값, 트래픽에 따라 바뀜, 화살촉, 고른 길의 테두리, 누르는 자리, 동작 줄이기.
// 선은 역할·글자가 없는 그림이라 이름 있는 연결 안에서 식별자로 찾고, 테두리는 클래스로 본다(PLAYBOOK "요소 찾기"의 예외)

const CALL = '호출: 사용자에서 ALB까지'
const ENQUEUE = '넣기: API 서버에서 큐까지'

// 사용자 둘이 저마다 초당 1,500 을 로드 밸런서 하나(초당 1,000 까지)로 보낸다: 넘치는 굵은 길 둘이 한 블록에서 만난다
const TWO_INTO_ONE = {
  name: '둘이 하나로.json',
  text: JSON.stringify({
    version: 3,
    name: '둘이 하나로',
    duration: 300,
    elements: [
      ...['a', 'b'].map((id, index) => ({ id, kind: 'source', product: 'user', name: `사용자 ${id}`, x: 0, y: index * 160, settings: { requestsPerSecond: 1500, shape: 'flat' } })),
      { id: 'alb', kind: 'loadBalancer', product: 'alb', name: '문', x: 240, y: 80, settings: { limit: 1000 } },
    ],
    connections: ['a', 'b'].map((from) => ({ id: `c-${from}`, from, to: 'alb', share: 1, timeout: 3, retries: 0 })),
  }),
}

function connectionNamed(page: Page, name: string): Locator {
  return canvasOf(page).getByRole('img', { name: new RegExp(`^${name}`) })
}

function lineOf(page: Page, name: string): Locator {
  return connectionNamed(page, name).getByTestId('connection')
}

// 그려진 굵기(캔버스의 px)
async function widthOf(page: Page, name: string): Promise<number> {
  return lineOf(page, name).evaluate((line) => Number.parseFloat(getComputedStyle(line).strokeWidth))
}

async function setTraffic(page: Page, perSecond: number): Promise<void> {
  const field = page.getByLabel('사용자 초당 요청 수')
  await field.fill(String(perSecond))
  await field.press('Enter')
}

// 선의 가운데에서 선과 직각으로 distance(캔버스의 px)만큼 떨어진 화면의 점
async function besideLine(page: Page, name: string, distance: number): Promise<{ x: number; y: number }> {
  return lineOf(page, name).evaluate((line, away) => {
    if (!(line instanceof SVGPathElement)) throw new Error('선이 아니다')
    const matrix = line.getScreenCTM()
    if (matrix === null) throw new Error('화면에 그려지지 않았다')
    const length = line.getTotalLength()
    const [from, to, middle] = [0, length, length / 2].map((at) => line.getPointAtLength(at))
    const [dx, dy] = [(to.x - from.x) / length, (to.y - from.y) / length]
    const { x, y } = new DOMPoint(middle.x - dy * away, middle.y + dx * away).matrixTransform(matrix)
    return { x, y }
  }, distance)
}

test.describe('SPEC-015 길의 굵기', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await opened(page)
  })

  test('AC-1 · AC-2 길의 굵기는 흐르는 양이고, 트래픽을 올리면 굵어지고 내리면 가늘어진다', async ({ page }) => {
    await expect.poll(() => widthOf(page, CALL)).toBe(8.7) // 초당 500

    await setTraffic(page, 2000)
    await expect.poll(() => widthOf(page, CALL)).toBe(15.4)

    await setTraffic(page, 100)
    await expect.poll(() => widthOf(page, CALL)).toBe(5)

    await setTraffic(page, 0)
    await expect.poll(() => widthOf(page, CALL)).toBe(1.5)
  })

  test('AC-3 호출은 이어진 길, 넣기는 끊긴 길이고, 화살촉은 굵기와 상관없이 같은 크기다', async ({ page }) => {
    await expect.poll(() => widthOf(page, CALL)).toBe(8.7)
    const dash = (name: string) => lineOf(page, name).evaluate((line) => getComputedStyle(line).strokeDasharray)
    expect(await dash(CALL)).toBe('none')
    expect(await dash(ENQUEUE)).not.toBe('none')

    // 굵기가 다른 두 길의 화살촉이 같은 모양이고, 그 모양은 선의 굵기를 따르지 않는다
    expect(await widthOf(page, ENQUEUE)).not.toBe(await widthOf(page, CALL))
    const arrow = (name: string) => lineOf(page, name).getAttribute('marker-end')
    expect(await arrow(ENQUEUE)).toBe(await arrow(CALL))
    const units = await page.locator('marker').evaluateAll((markers) => markers.map((marker) => [marker.getAttribute('markerUnits'), marker.getAttribute('markerWidth')]))
    expect(new Set(units.map(String)).size).toBe(1)
    expect(units[0][0]).toBe('userSpaceOnUse')
  })

  test('AC-4 고른 연결은 길 둘레에 먹색 테두리가 생기고 굵기는 그대로다', async ({ page }) => {
    await expect.poll(() => widthOf(page, CALL)).toBe(8.7)
    await expect(connectionNamed(page, CALL).locator('.connection-outline')).toHaveCount(0)

    const { x, y } = await besideLine(page, CALL, 0)
    await page.mouse.click(x, y)

    await expect(connectionNamed(page, `${CALL}, 고름`)).toBeVisible()
    const outline = connectionNamed(page, CALL).locator('.connection-outline')
    expect(await outline.evaluate((path) => Number.parseFloat(getComputedStyle(path).strokeWidth))).toBeCloseTo(8.7 + 4)
    expect(await widthOf(page, CALL)).toBe(8.7)
  })

  test('AC-5 흐르지 않는 가는 선도 8px 떨어진 곳을 눌러 고르고, 굵은 길은 가장자리에서 8px 까지 눌린다', async ({ page }) => {
    await setTraffic(page, 0)
    await expect.poll(() => widthOf(page, CALL)).toBe(1.5)
    for (const away of [8, -8]) {
      const { x, y } = await besideLine(page, CALL, away)
      await page.mouse.click(x, y)
      // 흐르지 않는 가로 선은 상자의 높이가 0 이라 보이는지(toBeVisible) 대신 있는지로 본다
      await expect(connectionNamed(page, `${CALL}, 고름`)).toHaveCount(1)
      await page.keyboard.press('Escape')
      await expect(connectionNamed(page, `${CALL}, 고름`)).toHaveCount(0)
    }

    await setTraffic(page, 2000)
    await expect.poll(() => widthOf(page, CALL)).toBe(15.4)
    const { x, y } = await besideLine(page, CALL, 15)
    await page.mouse.click(x, y)
    await expect(connectionNamed(page, `${CALL}, 고름`)).toBeVisible()
  })

  test('AC-6 굵기는 150ms 에 걸쳐 바뀌고, 동작 줄이기를 켜면 바로 바뀐다', async ({ page }) => {
    const duration = () => lineOf(page, CALL).evaluate((line) => getComputedStyle(line).transitionDuration)
    expect(await duration()).toBe('0.15s')

    await page.emulateMedia({ reducedMotion: 'reduce' })

    await expect.poll(duration).toBe('0s')
    await setTraffic(page, 2000)
    await expect.poll(() => widthOf(page, CALL)).toBe(15.4)
  })

  test('굵기는 캔버스의 길이라 확대하면 같이 커지고, 다른 예시를 열면 그 구성의 양을 따른다', async ({ page }) => {
    await expect.poll(() => widthOf(page, CALL)).toBe(8.7)
    const scale = () => lineOf(page, CALL).evaluate((line) => (line instanceof SVGPathElement ? (line.getScreenCTM()?.a ?? 0) : 0))
    const before = await scale()
    const { x, y } = await besideLine(page, CALL, 60)
    await page.mouse.move(x, y)
    await page.mouse.wheel(0, -200)
    await expect.poll(scale).toBeGreaterThan(before)
    expect(await widthOf(page, CALL)).toBe(8.7)

    await openFromMenu(page, 'API 서버 + DB')
    await expect.poll(() => widthOf(page, '호출: 사용자에서')).toBeGreaterThan(2)
  })
})

// 넘침(#321). 빨간 줄은 선 위의 층에 있어 연결의 id 로 찾는다(역할도 글자도 없는 그림)
const TO_DB = '호출: API 서버에서 DB까지'
const TO_API = '호출: ALB에서 API 서버까지'

function stripsOf(page: Page): Locator {
  return canvasOf(page).locator('.overflow-strip')
}

function overflowLabelsOf(page: Page): Locator {
  return canvasOf(page).getByRole('img', { name: / · 한도 [\d.,]+$/ })
}

async function openApiDb(page: Page, perSecond: number): Promise<void> {
  await openFromMenu(page, 'API 서버 + DB')
  await expect(connectionNamed(page, TO_DB)).toHaveCount(1)
  await setTraffic(page, perSecond)
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

test.describe('SPEC-015 넘침', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await opened(page)
  })

  test('AC-7 · AC-8 · AC-9 트래픽을 DB 의 한도 위로 올리면 DB 로 가는 길에만 빨간 줄과 이름표가 생기고, 내리면 사라진다', async ({ page }) => {
    await openApiDb(page, 200)
    await expect.poll(() => widthOf(page, TO_DB)).toBe(6.2)
    await expect(stripsOf(page)).toHaveCount(0)
    await expect(overflowLabelsOf(page)).toHaveCount(0)

    await setTraffic(page, 800)
    // 오려던 양 800 → 10.5, 못 받는 몫 400/800 → 절반. 흐르는 것은 400 이다
    await expect.poll(() => widthOf(page, TO_DB)).toBe(10.5)
    await expect(stripsOf(page)).toHaveCount(1)
    const strip = () => stripsOf(page).evaluate((path) => Number.parseFloat(getComputedStyle(path).strokeWidth))
    await expect.poll(strip).toBeCloseTo(10.5 / 2, 0)
    await expect(overflowLabelsOf(page)).toHaveAccessibleName('초당 800 · 한도 400')

    // 빨간 줄은 DB 로 가는 길 안에 있고, API 서버로 가는 길은 굵기만 보인다
    const lineOnScreen = await boxOf(lineOf(page, TO_DB))
    const stripOnScreen = await boxOf(stripsOf(page))
    expect(stripOnScreen.x).toBeGreaterThanOrEqual(lineOnScreen.x - 1)
    expect(stripOnScreen.x + stripOnScreen.width).toBeLessThan(lineOnScreen.x + lineOnScreen.width)
    expect(await widthOf(page, TO_API)).toBe(10.5)

    await setTraffic(page, 100)
    await expect(stripsOf(page)).toHaveCount(0)
    await expect(overflowLabelsOf(page)).toHaveCount(0)
  })

  test('빨간 줄은 길의 한쪽 가장자리를 따라가고 길 밖으로 나가지 않는다', async ({ page }) => {
    await openApiDb(page, 800)
    await expect(stripsOf(page)).toHaveCount(1)
    await expect(async () => {
      const [road, strip] = await Promise.all([lineOf(page, TO_DB), stripsOf(page)].map((path) =>
        path.evaluate((element) => {
          if (!(element instanceof SVGPathElement)) throw new Error('선이 아니다')
          const matrix = element.getScreenCTM()
          if (matrix === null) throw new Error('화면에 그려지지 않았다')
          const { y } = element.getPointAtLength(0).matrixTransform(matrix)
          return { y, half: (Number.parseFloat(getComputedStyle(element).strokeWidth) * matrix.a) / 2 }
        }),
      ))
      expect(Math.abs(strip.y + strip.half - (road.y + road.half))).toBeLessThan(0.5)
      expect(strip.y - strip.half).toBeGreaterThan(road.y - road.half + 1)
    }).toPass({ timeout: 5000 })
  })

  test('캐시를 사이에 둔 DB 도 원인이면 DB 로 가는 길에만 빨간 줄이 생긴다', async ({ page }) => {
    await openFromMenu(page, '캐시를 둔 API')
    await setTraffic(page, 2000)
    await expect(stripsOf(page)).toHaveCount(1)
    await expect(overflowLabelsOf(page)).toHaveAccessibleName('초당 600 · 한도 400')
    const { x, y } = await besideLine(page, '호출: 캐시에서 DB까지', 0)
    await page.mouse.move(x, y)
    await expect(page.getByRole('tooltip')).toContainText('초당 600 · 200 은 못 받음')
  })

  test('이름표는 블록과 Service 이름표를 덮지 않는다', async ({ page }) => {
    await openApiDb(page, 800)
    await expect(overflowLabelsOf(page)).toHaveCount(1)
    const label = await boxOf(overflowLabelsOf(page))
    for (const name of ['API 서버', 'DB']) {
      expect(overlaps(label, await boxOf(blockNamed(page, name)))).toBe(false)
      expect(overlaps(label, await boxOf(blockNamed(page, name).getByText(name, { exact: true })))).toBe(false)
    }

    // 원인이 Deployment 라 같은 길에 Service 이름표도 있는 때
    await openFromMenu(page, '자동 확장하는 API')
    await setTraffic(page, 3000)
    await expect(overflowLabelsOf(page)).toHaveCount(1, { timeout: 20_000 })
    const both = await boxOf(overflowLabelsOf(page))
    expect(overlaps(both, await boxOf(canvasOf(page).getByText(/^Service \d/)))).toBe(false)
    for (const name of ['ALB', 'API 서버']) expect(overlaps(both, await boxOf(blockNamed(page, name)))).toBe(false)
  })

  test('굵은 길 둘이 한 블록으로 들어와도 빨간 줄은 모든 길과 점 위에 있다', async ({ page }) => {
    await importFile(page, TWO_INTO_ONE)
    await expect(stripsOf(page)).toHaveCount(2)
    // 이름표는 하나이고 합친 양이다. 길마다의 값은 올리면 뜬다
    await expect(overflowLabelsOf(page)).toHaveCount(1)
    await expect(overflowLabelsOf(page)).toHaveAccessibleName('합쳐 초당 3,000 · 한도 1,000')
    for (const name of ['사용자 a', '사용자 b']) {
      const { x, y } = await besideLine(page, `호출: ${name}에서`, 0)
      await page.mouse.move(x, y)
      await expect(page.getByRole('tooltip')).toContainText(name)
      await expect(page.getByRole('tooltip')).toContainText('초당 1,500 · 1,000 은 못 받음')
    }
    // 빨간 줄의 층이 길의 층보다 뒤에 그려진다(문서의 차례)
    const above = await canvasOf(page).evaluate((canvas) => {
      const lines = [...canvas.querySelectorAll('.connection-line')]
      return [...canvas.querySelectorAll('.overflow-strip')].every((strip) => lines.every((line) => (line.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0))
    })
    expect(above).toBe(true)
  })

  test('AC-10 길에 올리면 흐르는 양이 뜨고 넘치면 못 받는 양도 뜬다. 길에서 8px 떨어진 곳도 올리는 자리다', async ({ page }) => {
    await openApiDb(page, 500)
    await expect(overflowLabelsOf(page)).toHaveAccessibleName('초당 500 · 한도 400')
    const near = await besideLine(page, TO_DB, -10)
    await page.mouse.move(near.x, near.y)
    await expect(page.getByRole('tooltip')).toContainText('초당 500 · 100 은 못 받음')

    const other = await besideLine(page, '호출: 사용자에서', 0)
    await page.mouse.move(other.x, other.y)
    await expect(page.getByRole('tooltip')).toContainText('사용자 → ALB')
    await expect(page.getByRole('tooltip')).toContainText('초당 500')
    await expect(page.getByRole('tooltip')).not.toContainText('못 받음')
  })

  test('동작 줄이기를 켜면 빨간 줄의 굵기도 바로 바뀐다', async ({ page }) => {
    await openApiDb(page, 800)
    await expect(stripsOf(page)).toHaveCount(1)
    const durations = () => stripsOf(page).evaluate((path) => getComputedStyle(path).transitionDuration)
    expect(await durations()).toBe('0.15s, 0.15s')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(durations).toBe('0s, 0s')
  })
})

test('SPEC-015 좁은 화면에서도 길의 굵기는 같다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await opened(page)
  await expect.poll(() => widthOf(page, CALL)).toBe(8.7)
})
