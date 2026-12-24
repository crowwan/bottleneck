import { expect, test, type Locator, type Page } from '@playwright/test'
import { canvasOf, opened, openFromMenu } from './docPage'

// 길의 굵기를 실제 브라우저(빌드 결과)에서 본다: 식의 값, 트래픽에 따라 바뀜, 화살촉, 고른 길의 테두리, 누르는 자리, 동작 줄이기.
// 선은 역할·글자가 없는 그림이라 이름 있는 연결 안에서 식별자로 찾고, 테두리는 클래스로 본다(PLAYBOOK "요소 찾기"의 예외)

const CALL = '호출: 사용자에서 ALB까지'
const ENQUEUE = '넣기: API 서버에서 큐까지'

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

test('SPEC-015 좁은 화면에서도 길의 굵기는 같다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await opened(page)
  await expect.poll(() => widthOf(page, CALL)).toBe(8.7)
})
